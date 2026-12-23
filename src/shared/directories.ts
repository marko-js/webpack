import { createHash } from "crypto";
import fs from "fs";

import type * as webpack from "webpack";

const NAME = "MarkoDirectories";

// Discovering tags reads the names in a directory, not every file under it. So
// each compiler keeps a hash of those names, which its modules (including those
// restored from disk) compare with the one they were built from.
type Listings = Map<string, string>;
const listings = new WeakMap<webpack.Compiler, Listings>();

/** Rebuilds modules when names they read change. `current` is a compilation already started. */
export function trackDirectories(
  compiler: webpack.Compiler,
  current?: webpack.Compilation,
) {
  if (listings.has(compiler)) return;
  const tracked: Listings = new Map();
  listings.set(compiler, tracked);

  // Only as a build starts, and along with the Marko compiler: a module built
  // during a change keeps the hash of the names it saw, so the next build redoes it.
  const refresh = async () => {
    const changed: string[] = [];
    for (const [dir, before] of tracked) {
      const hash = hashNames(dir);
      if (hash !== before) {
        tracked.set(dir, hash);
        changed.push(dir);
      }
    }
    if (changed.length) {
      await compiler.markoPluginOptions?.compiler?.project.invalidate(changed);
    }
  };
  compiler.hooks.run.tapPromise(NAME, refresh);
  compiler.hooks.watchRun.tapPromise(NAME, refresh);
  watchNames(compiler, tracked);

  const checkModules = (compilation: webpack.Compilation) => {
    const { needBuild } =
      compiler.webpack.NormalModule.getCompilationHooks(compilation);
    compilation.valueCacheVersions.set(NAME, settings(compiler));
    needBuild.tap(NAME, (mod) => {
      const previous: Listings | undefined = mod.buildInfo?.markoDirectories;
      if (previous) {
        for (const [dir, hash] of previous) {
          if (listing(compiler, dir) !== hash) return true;
        }
      }
    });
  };
  compiler.hooks.compilation.tap(NAME, checkModules);
  if (current) checkModules(current);
}

/**
 * Has webpack rebuild a module it restores from disk before anything tracks
 * its directories, as without a plugin only the loader running starts that, or
 * one built with other settings.
 */
export function requireTracking(
  compiler: webpack.Compiler,
  buildInfo: NonNullable<webpack.Module["buildInfo"]>,
) {
  (buildInfo.valueDependencies ||= new Map()).set(NAME, settings(compiler));
}

// Those that change what is compiled, and which webpack does not know of. The
// browser compiler can be created before the server's output.uniqueName
// supplies their runtime ID. Both know it by the time a compilation starts.
function settings(compiler: webpack.Compiler) {
  return JSON.stringify([
    compiler.markoPluginOptions?.runtimeId || "",
    process.env.MARKO_DEBUG || "",
  ]);
}

/** The hash of a directory's names, as the Marko compiler saw them if it did. */
export function listing(compiler: webpack.Compiler, dir: string) {
  const tracked = listings.get(compiler)!;
  let hash = tracked.get(dir);
  if (hash === undefined) {
    const names = compiler.markoPluginOptions?.directories.get(dir);
    tracked.set(dir, (hash = hashNames(dir, names)));
  }
  return hash;
}

function hashNames(dir: string, names?: string[]) {
  try {
    return createHash("sha1")
      .update([...(names || fs.readdirSync(dir))].sort().join("\0"))
      .digest("hex");
  } catch {
    return "";
  }
}

// webpack can only watch a directory with everything under it. For one that
// holds the build's own output that never settles, so watch the names alone.
function watchNames(compiler: webpack.Compiler, tracked: Listings) {
  const watchers = new Map<string, fs.FSWatcher>();
  let timer: NodeJS.Timeout;
  const schedule = (delay?: number) => {
    clearTimeout(timer);
    timer = setTimeout(check, delay);
  };
  const close = (dir: string) => {
    watchers.get(dir)?.close();
    watchers.delete(dir);
  };
  const check = () => {
    const { watching } = compiler;
    if (!watching) return;
    const { aggregateTimeout, poll } = watching.watchOptions;
    let changed = false;
    for (const [dir, hash] of tracked) {
      if (watchers.has(dir)) continue;
      if (!poll) {
        // Opened again after an event, as the directory may have been replaced.
        const onEvent = () => {
          close(dir);
          schedule(aggregateTimeout);
        };
        try {
          watchers.set(dir, fs.watch(dir, onEvent).on("error", onEvent));
        } catch {
          // Removed: the names of the directory above it change when it is back.
        }
      }
      changed ||= hashNames(dir) !== hash;
    }
    if (changed) watching.invalidate();
    else if (poll) schedule(poll === true ? 5007 : poll);
  };

  compiler.hooks.done.tap(NAME, () => {
    if (compiler.watching) {
      schedule(compiler.watching.watchOptions.aggregateTimeout);
    }
  });
  compiler.hooks.watchClose.tap(NAME, () => {
    clearTimeout(timer);
    for (const dir of watchers.keys()) close(dir);
  });
}
