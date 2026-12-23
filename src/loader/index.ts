import fs from "fs";
import path from "path";

import {
  CompileError,
  Compiler as MarkoCompiler,
  forEachDependency,
  isVirtualFile,
  type CompileOptions,
  type CompileResult,
  type VirtualFile,
  type Dependencies,
} from "@marko/compiler/core";
import { getInstallStatePaths } from "@marko/compiler/project";
import type * as webpack from "webpack";

import {
  listing,
  requireTracking,
  trackDirectories,
} from "../shared/directories.ts";
import { createState, type MarkoState } from "../shared/state.ts";
import {
  getVirtualFileRequest,
  preserveSideEffects,
} from "../shared/virtual-files.ts";
import getManifestCode from "./get-manifest-code.ts";

type LoaderOptions = {
  target?: string;
  sourceMaps?: boolean;
};

// webpack sets these for every loader, though its types leave them optional.
type LoaderContext = webpack.LoaderContext<LoaderOptions> & {
  _compiler: webpack.Compiler;
  _compilation: webpack.Compilation;
  _module: { buildInfo: NonNullable<webpack.NormalModule["buildInfo"]> };
};

// Register hooks once per root webpack compiler, including a loader used alone.
const watching = new WeakSet<webpack.Compiler>();

export default async function (this: LoaderContext, source: string) {
  const { resource, resourceQuery } = this;
  const compiler = this._compiler.root;
  const state = (compiler.markoPluginOptions ||= createState());

  requireTracking(compiler, this._module.buildInfo);

  if (resourceQuery === "?manifest") {
    return getManifestCode();
  }

  const done = this.async();

  try {
    const loaderOptions = this.getOptions();
    checkLoaderOptions(loaderOptions);
    // The compiler makes maps for every build; this one keeps them if it wants them.
    const toMap = (map: CompileResult["map"]) =>
      (loaderOptions.sourceMaps ?? this.sourceMap)
        ? (map as string)
        : undefined;
    const compile = async (options: CompileOptions) => {
      let result: CompileResult;
      try {
        // Each build's own hot reloading, from one analysis.
        const markoCompiler = getMarkoCompiler(this, compiler, state);
        result = await markoCompiler.compile(this.resourcePath, {
          ...options,
          hot: !!this.hot,
        });
      } catch (err) {
        // What a failed compile read, so that its fix (eg a missing tag added) rebuilds it.
        const { dependencies } = err as Partial<CompileError>;
        if (dependencies) addDependencies(this, dependencies);
        throw err;
      }

      addDependencies(this, result.dependencies);

      // webpack persists buildInfo with the compiled module, including when
      // only one of its imports has to be rebuilt from the filesystem cache.
      if (result.sideEffectImports.length) {
        preserveSideEffects(this._compilation);
        this._module.buildInfo.markoEffects = new Set(result.sideEffectImports);
      }
      if (result.files.length) {
        this._module.buildInfo.markoFiles = result.files.map((file) =>
          file.map && typeof file.map !== "string"
            ? { ...file, map: JSON.stringify(file.map) }
            : file,
        );
        indexFiles(getFiles(this._compilation), this._module);
      }

      if (result.entries.length) {
        // The browser entries the plugin's server build reports to its browser builds.
        this._module.buildInfo.markoEntries = result.entries;
      }

      return result;
    };

    if (isVirtualFile(resourceQuery)) {
      if (
        !this._module.rawRequest.includes("!") &&
        !/\.[cm]?js$/.test(resourceQuery)
      ) {
        // Imported without the plugin, which names it after its own type, so
        // only the template's rule applied: import it again by that name.
        return done(
          null,
          `module.exports = require(${JSON.stringify(
            getVirtualFileRequest(
              `./${path.basename(this.resourcePath)}${resourceQuery}`,
            ),
          )});`,
        );
      }

      const file = getVirtualFile(this, resource);
      if (!file) {
        throw new Error(`@marko/webpack: ${resource} was not extracted.`);
      }

      if (file.sideEffectImports) {
        preserveSideEffects(this._compilation);
        this._module.buildInfo.markoEffects = new Set(file.sideEffectImports);
      }
      return done(null, file.code, toMap(file.map));
    }

    switch (resourceQuery) {
      case "?server-entry":
        return done(null, (await compile({ source, entry: "server" })).code);
      case "?browser-entry":
        return done(null, (await compile({ source, entry: "client" })).code);
      case "?load-entry":
        return done(null, (await compile({ source, entry: "load" })).code);
      default: {
        const { code, map, api, diagnostics } = await compile({
          source,
          output: getOutput(loaderOptions.target || this.target),
        });
        // Here alone, as a page's entries are compiled from the same template.
        for (const { type, label, file, loc } of diagnostics) {
          if (type === "warning") {
            const at = loc ? `:${loc.start.line}:${loc.start.column + 1}` : "";
            this.emitWarning(
              new Error(
                `${label} (${path.relative(this.rootContext, file)}${at})`,
              ),
            );
          }
        }
        return done(
          null,
          // Only the Class API can update a template in place.
          this.hot && api === "class"
            ? `${code}\nif (import.meta.webpackHot) import.meta.webpackHot.accept()`
            : code,
          toMap(map),
        );
      }
    }
  } catch (err) {
    done(toWebpackError(err));
  }
}

// CSS extraction can run in a child compilation with no issuer. Keep an
// index per compilation and let children consult their parents.
type Files = Map<string, { file: VirtualFile; producer: webpack.Module }>;
const filesByCompilation = new WeakMap<webpack.Compilation, Files>();

function indexFiles(files: Files, producer: webpack.Module) {
  const batch: VirtualFile[] | undefined = producer.buildInfo?.markoFiles;
  if (batch) {
    for (const file of batch) files.set(file.id, { file, producer });
  }
}

function getFiles(compilation: webpack.Compilation) {
  const indexed = filesByCompilation.get(compilation);
  if (indexed) return indexed;
  const files: Files = new Map();
  filesByCompilation.set(compilation, files);
  // A cached producer can predate the first loader invocation.
  for (const mod of compilation.modules) indexFiles(files, mod);
  compilation.hooks.stillValidModule.tap("MarkoWebpackLoader", (mod) =>
    indexFiles(files, mod),
  );
  return files;
}

function getVirtualFile(ctx: LoaderContext, resource: string) {
  for (
    let compilation: webpack.Compilation | undefined = ctx._compilation;
    compilation;
    compilation = compilation.compiler.parentCompilation
  ) {
    const found = getFiles(compilation).get(resource);
    if (found) {
      // A generated script can depend on descendants of its declaring template.
      const { markoDirectories, snapshot } = found.producer.buildInfo!;
      ctx._module.buildInfo.markoDirectories = markoDirectories;
      if (snapshot) {
        for (const path of snapshot.getFileIterable()) ctx.addDependency(path);
        for (const path of snapshot.getContextIterable())
          ctx.addContextDependency(path);
        for (const path of snapshot.getMissingIterable())
          ctx.addMissingDependency(path);
      } else {
        ctx.cacheable(false);
      }
      return found.file;
    }
  }
}

function addDependencies(ctx: LoaderContext, dependencies: Dependencies) {
  forEachDependency(dependencies, (dep, kind) => {
    switch (kind) {
      case "directory": {
        (ctx._module.buildInfo.markoDirectories ||= new Map()).set(
          dep,
          listing(ctx._compiler.root, dep),
        );
        break;
      }
      case "missing":
        ctx.addMissingDependency(dep);
        break;
      default:
        ctx.addDependency(dep);
        break;
    }
  });
}

function checkLoaderOptions(loaderOptions: LoaderOptions) {
  if (
    (loaderOptions as { hydrateIncludeImports?: unknown }).hydrateIncludeImports
  ) {
    throw new Error(
      `@marko/webpack: the "hydrateIncludeImports" option is no longer supported.`,
    );
  }

  if ((loaderOptions as { babelConfig?: unknown }).babelConfig) {
    throw new Error(
      `@marko/webpack: the "babelConfig" option is no longer supported; to transform compiled templates, add babel-loader to the rule after "@marko/webpack/loader".`,
    );
  }
}

function getMarkoCompiler(
  ctx: LoaderContext,
  compiler: webpack.Compiler,
  state: MarkoState,
) {
  const markoCompiler = (state.compiler ??= new MarkoCompiler({
    root: ctx.rootContext,
    fileSystem: {
      ...fs,
      readdirSync(dir) {
        const names = fs.readdirSync(dir);
        state.directories.set(dir, names);
        return names;
      },
    },
    optimize: shouldOptimize(ctx.mode),
    runtimeId: state.runtimeId,
    sourceMaps: true,
    linkAssets: state.linkAssets
      ? "!!@marko/webpack/loader!?manifest"
      : undefined,
  }));

  if (!watching.has(compiler)) {
    watching.add(compiler);
    trackDirectories(compiler, ctx._compilation);
    compiler.hooks.run.tapPromise("MarkoWebpackLoader:run", async () => {
      await markoCompiler.project.revalidate();
    });
    compiler.hooks.watchRun.tapPromise("MarkoWebpackLoader:watchRun", () =>
      invalidate(compiler, markoCompiler),
    );
  }

  trackInstall(ctx);
  return markoCompiler;
}

// `MARKO_DEBUG` wins over webpack's mode, as it does in Marko's other plugins.
function shouldOptimize(mode: string) {
  const { MARKO_DEBUG } = process.env;
  return MARKO_DEBUG
    ? MARKO_DEBUG === "false" || MARKO_DEBUG === "0"
    : mode === "production";
}

// Webpack rebuilds a cached module, and reports a change while watching, only
// for files the module names: these are what an install writes. Which exist is
// found once a build, as 12 to 36 stats for each template adds up.
const installs = new WeakMap<
  webpack.Compilation,
  { files: string[]; missing: string[] }
>();

function trackInstall(ctx: LoaderContext) {
  let install = installs.get(ctx._compilation);
  if (!install) {
    install = { files: [], missing: [] };
    for (const file of getInstallStatePaths(ctx.rootContext)) {
      let stat: fs.Stats;
      try {
        stat = fs.statSync(file);
      } catch {
        install.missing.push(file);
        continue;
      }
      if (stat.isFile()) install.files.push(file);
    }
    installs.set(ctx._compilation, install);
  }
  for (const file of install.files) ctx.addDependency(file);
  for (const file of install.missing) ctx.addMissingDependency(file);
}

async function invalidate(
  compiler: webpack.Compiler,
  markoCompiler: MarkoCompiler,
) {
  // Before 5.112, webpack keeps what it read of a file it stops watching: one
  // that only a broken module imports, or that nothing imports for now.
  compiler.inputFileSystem?.purge?.();

  const { modifiedFiles, removedFiles } = compiler;
  const changed = [...(modifiedFiles || []), ...(removedFiles || [])];
  if (changed.length) await markoCompiler.project.invalidate(changed);
}

// webpack prints a compile error's `stack`, its message (ending with where the
// error is) alone: add the code frame.
function toWebpackError(err: unknown) {
  if (err instanceof CompileError && err.frame) {
    err.stack += `\n\n${err.frame}`;
  }
  return err as Error;
}

// The loader's `target` option, else webpack's (`node`, `web`, `electron-main`...).
function getOutput(target: string | undefined): "html" | "dom" {
  switch (target) {
    case "server":
    case "node":
    case "async-node":
    case "electron-main":
    case "bun":
    case "deno":
      return "html";
    default:
      return "dom";
  }
}
