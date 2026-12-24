import path from "path";

import type { CompileResult } from "@marko/compiler/core";
import type * as webpack from "webpack";

import { MANIFEST_PLACEHOLDER } from "../shared/manifest.ts";
import moduleName from "../shared/module-name.ts";
import { createState, type MarkoState } from "../shared/state.ts";
import { LOADER, virtualFiles } from "../shared/virtual-files.ts";

export { virtualFiles };

// Not `PromiseWithResolvers`, which apps may not have the types for.
interface Pending {
  promise: Promise<void>;
  resolve(): void;
}

declare module "webpack" {
  interface Compiler {
    markoPluginOptions?: MarkoState;
    markoAssetsPending?: Pending;
    markoAssetsRead?: boolean;
    markoEntriesPending?: Pending;
    markoEntriesRead?: boolean;
  }
}

type ClientAssets = {
  [entryName: string]: { [assetType: string]: string[] };
};

export default class MarkoWebpackPlugin {
  private serverCompiler?: webpack.Compiler;
  private browserCompilers: webpack.Compiler[] = [];
  private clientEntries: { [entryName: string]: string } = {};
  private entryNames: { [entryId: string]: string } = {};
  /** The files each browser build last wrote. */
  private clientAssets: { [buildName: string]: ClientAssets } = {};
  private options: MarkoState;
  /** Whether a build has been linked. */
  private linked = false;

  constructor(options: { runtimeId?: string } = {}) {
    this.options = createState(
      options.runtimeId && normalizeRuntimeId(options.runtimeId),
      true,
    );
  }

  get server() {
    return (compiler: webpack.Compiler): void => {
      if (this.serverCompiler) {
        throw new Error(
          "@marko/webpack: only one build can use a plugin's `server`; create a plugin for each.",
        );
      }
      const escapeIfEval = (code: string): string =>
        String(compiler.options.devtool).includes("eval")
          ? JSON.stringify(code).slice(1, -1)
          : code;
      this.serverCompiler = compiler;
      // webpack writes an asset again whenever its source is a new object, so
      // give the same one while neither the file nor its links change.
      const linkedSources = new WeakMap<
        webpack.sources.Source,
        { content: string; source: webpack.sources.Source }
      >();

      setup(compiler, this.options, "server", this.browserCompilers[0]);

      // Browser builds wait while entries are pending, so they must be whenever
      // a server build is coming, and no longer than that.
      const expectEntries = () => {
        compiler.markoAssetsRead = false;
        compiler.markoEntriesPending ??= Promise.withResolvers<void>();
      };
      const provideEntries = () => {
        compiler.markoEntriesPending?.resolve();
        compiler.markoEntriesPending = undefined;
      };
      expectEntries();
      compiler.hooks.watchClose.tap("MarkoWebpackServer:close", provideEntries);
      compiler.hooks.failed.tap("MarkoWebpackServer:failed", provideEntries);
      // Before any other tap, as the browser builds may start first.
      compiler.hooks.beforeRun.tap(
        { name: "MarkoWebpackServer:beforeRun", stage: -Infinity },
        () => {
          expectEntries();
          this.browserCompilers.forEach(expectAssets);
        },
      );
      compiler.hooks.done.tap("MarkoWebpackServer:done", () => {
        this.linked = true;
      });

      compiler.hooks.initialize.tap("MarkoWebpackServer:initialize", () => {
        // Defaults set by now, and before any build makes its compiler.
        const { uniqueName } = compiler.options.output;
        if (!this.options.runtimeId && uniqueName) {
          this.options.runtimeId = normalizeRuntimeId(uniqueName);
        }
      });

      compiler.hooks.invalid.tap("MarkoWebpackServer:invalid", () => {
        // A running build may be waiting for a browser build, which would then
        // wait for it. The build that follows says so itself as it starts.
        if (!compiler.watching?.running) expectEntries();
      });

      compiler.hooks.normalModuleFactory.tap(
        "MarkoWebpackServer:normalModuleFactory",
        (normalModuleFactory) => {
          normalModuleFactory.hooks.beforeResolve.tap(
            "MarkoWebpackServer:resolver",
            (data: { request: string; contextInfo: { issuer?: string } }) => {
              const { issuer } = data.contextInfo;
              if (
                data.request.endsWith(".marko") &&
                (!issuer ||
                  !(
                    issuer.endsWith(".marko") ||
                    /[/\\]node_modules[/\\]/.test(issuer)
                  ))
              ) {
                data.request = `${data.request}?server-entry`;
              }
            },
          );
        },
      );

      compiler.hooks.thisCompilation.tap(
        "MarkoWebpackServer:compilation",
        (compilation) => {
          // Also when it was invalidated while it built, with no event since.
          expectEntries();
          compilation.hooks.finishModules.tap(
            "MarkoWebpackServer:finishModules",
            (modules) => {
              let hasChangedEntries = false;
              // The pages behind a module that failed or is missing are not gone.
              const failed =
                compilation.errors.length > 0 ||
                [...modules].some((mod) => mod.getNumberOfErrors() > 0);
              const removedEntryNames = new Set(
                failed ? [] : Object.keys(this.clientEntries),
              );
              if (!failed) this.entryNames = {};

              for (const mod of modules) {
                // The browser entries the server's compiles need built: each
                // page's, and each lazily loaded template's.
                const entries: CompileResult["entries"] | undefined =
                  mod.buildInfo?.markoEntries;
                if (!entries) continue;

                for (const { kind, file, id } of entries) {
                  const entryName =
                    kind === "load"
                      ? `${moduleName(file)}-load`
                      : moduleName(file);
                  this.entryNames[id] = entryName;

                  if (
                    !removedEntryNames.delete(entryName) &&
                    !this.clientEntries[entryName]
                  ) {
                    hasChangedEntries = true;
                    this.clientEntries[entryName] = `${file}?${
                      kind === "load" ? "load" : "browser"
                    }-entry`;
                  }
                }
              }

              for (const removedEntryName of removedEntryNames) {
                hasChangedEntries = true;
                delete this.clientEntries[removedEntryName];
              }

              if (hasChangedEntries) {
                for (const browserCompiler of this.browserCompilers) {
                  if (browserCompiler.markoEntriesRead) {
                    browserCompiler.watching?.invalidate();
                  }
                }
              }

              provideEntries();
            },
          );

          compilation.hooks.processAssets.tapPromise(
            {
              name: "MarkoWebpackServer:processAssets",
              stage:
                compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_ADDITIONS,
            },
            async () => {
              this.checkRunning(
                this.browserCompilers.filter((it) => it.markoAssetsPending),
              );
              await Promise.all(
                this.browserCompilers.map(
                  (it) => it.markoAssetsPending?.promise,
                ),
              );
              compiler.markoAssetsRead = true;

              const entryNames = stringifySorted(this.entryNames);

              for (const chunk of compilation.chunks) {
                for (const file of chunk.files) {
                  compilation.updateAsset(file, (old) => {
                    const placeholder = escapeIfEval(MANIFEST_PLACEHOLDER);
                    const placeholderPosition = (
                      old.source() as string
                    ).indexOf(placeholder);
                    if (placeholderPosition > -1) {
                      if (!this.browserCompilers.length) {
                        throw new Error(
                          "@marko/webpack: a page needs a build with the plugin's `browser`.",
                        );
                      }

                      const hasMultipleBuilds =
                        this.browserCompilers.length > 1;

                      const content = escapeIfEval(
                        hasMultipleBuilds
                          ? `{
  getAssets(entry, buildName) {
    const buildAssets = this.builds[buildName];
    if (!buildAssets) {
      throw new Error("Unable to load assets for build with a '$global.buildName' of '" + buildName + "'.");
    }

    return buildAssets[entry];
  },
  builds: ${stringifySorted(this.clientAssets)},
  entries: ${entryNames}
}`
                          : `{
  getAssets(entry) {
    return this.build[entry];
  },
  build: ${stringifySorted(Object.values(this.clientAssets)[0])},
  entries: ${entryNames}
}`,
                      );

                      const linked = linkedSources.get(old);
                      if (linked?.content === content) return linked.source;

                      const newSource =
                        new compiler.webpack.sources.ReplaceSource(old);
                      newSource.replace(
                        placeholderPosition,
                        placeholderPosition + placeholder.length - 1,
                        content,
                      );
                      linkedSources.set(old, { content, source: newSource });

                      return newSource;
                    }

                    return old;
                  });
                }
              }
            },
          );
        },
      );
    };
  }
  get browser() {
    return (compiler: webpack.Compiler): void => {
      const compilerName = String(compiler.options.name);
      const entryOption = compiler.options.entry;
      setup(
        compiler,
        this.options,
        "browser",
        this.serverCompiler || this.browserCompilers[0],
      );
      this.browserCompilers.push(compiler);
      // A page that updates in the browser takes its `<webpack-assets>` along.
      new compiler.webpack.DefinePlugin({
        [MANIFEST_PLACEHOLDER]: "{ getAssets: () => ({}) }",
      }).apply(compiler);
      compiler.markoEntriesRead = false;

      this.clientAssets[compilerName] = {};
      let assets: ClientAssets = {};
      expectAssets(compiler);
      const provideAssets = () => {
        compiler.markoAssetsPending?.resolve();
        compiler.markoAssetsPending = undefined;
      };
      let outdated = false;
      compiler.hooks.invalid.tap("MarkoWebpackBrowser:invalid", () => {
        outdated = true;
        expectAssets(compiler);
      });
      compiler.hooks.watchClose.tap("MarkoWebpackBrowser:close", provideAssets);
      compiler.hooks.failed.tap("MarkoWebpackBrowser:failed", provideAssets);
      // Even without new files, as after an error: the last ones are still there.
      // Not when another build follows, which `watching.invalid` does not tell.
      compiler.hooks.done.tap(
        { name: "MarkoWebpackBrowser:done", stage: -Infinity },
        () => {
          if (!outdated) provideAssets();
        },
      );
      compiler.hooks.afterEmit.tap("MarkoWebpackBrowser:afterEmit", () => {
        this.clientAssets[compilerName] = assets;
        if (this.serverCompiler?.markoAssetsRead) {
          this.serverCompiler.watching?.invalidate();
        }
      });

      compiler.options.entry = async () => {
        if (!this.serverCompiler) {
          throw new Error(
            "@marko/webpack: the plugin's `browser` needs a build with its `server`.",
          );
        }
        // Builds that run together start one right after the other.
        await Promise.resolve();
        this.checkRunning([this.serverCompiler]);
        await this.serverCompiler.markoEntriesPending?.promise;
        compiler.markoEntriesRead = true;

        // Lazy templates share their page's modules, which takes one runtime. Other
        // pages are smaller with their own, though not in a watch: an open page
        // cannot change runtimes when it gets its first lazy template.
        const { optimization, output } = compiler.options;
        const name =
          optimization.runtimeChunk && optimization.runtimeChunk.name;
        const runtime: string | undefined =
          Object.values(this.clientEntries).some(isLoadEntry) ||
          (compiler.watchMode && namesEachChunk(output.filename))
            ? (typeof name === "function" && name({ name: "marko" })) ||
              "runtime~marko"
            : undefined;
        const normalizedEntries: Record<
          string,
          { import: string[]; runtime: string | undefined }
        > = {};
        for (const key in this.clientEntries) {
          normalizedEntries[key] = {
            import: [this.clientEntries[key]],
            runtime,
          };
        }

        // What webpack makes of a config with no entry, to build `./src`.
        if (JSON.stringify(entryOption) === '{"main":{}}') {
          return normalizedEntries;
        }

        return {
          ...(typeof entryOption === "function"
            ? await entryOption()
            : entryOption),
          ...normalizedEntries,
        };
      };

      compiler.hooks.thisCompilation.tap(
        "MarkoWebpackBrowser:compilation",
        (compilation) => {
          outdated = false;
          compiler.markoEntriesRead = false;
          expectAssets(compiler);

          compilation.hooks.afterProcessAssets.tap(
            "MarkoWebpackBrowser:afterProcessAssets",
            () => {
              assets = {};
              for (const [entryName, entrypoint] of compilation.entrypoints) {
                const assetsByType: { [x: string]: string[] } = {};

                for (const { files } of entrypoint.chunks) {
                  for (const asset of files) {
                    if (
                      compilation.getAsset(asset)?.info.hotModuleReplacement
                    ) {
                      continue;
                    }
                    if (compilation.assets[asset].size() === 0) {
                      compilation.deleteAsset(asset);
                      continue;
                    }
                    const ext = path.extname(asset).slice(1);
                    const type = (assetsByType[ext] ??= []);
                    type.push(asset);
                  }
                }

                if (isLoadEntry(this.clientEntries[entryName])) {
                  // Its script imports the template, but what the server renders
                  // of it needs these before that.
                  for (const { files } of entrypoint
                    .getEntrypointChunk()
                    .getAllAsyncChunks()) {
                    for (const asset of files) {
                      if (asset.endsWith(".css")) {
                        (assetsByType.css ??= []).push(asset);
                      }
                    }
                  }
                }

                assets[entryName] = assetsByType;
              }
            },
          );
        },
      );
    };
  }

  /**
   * The server and browser builds wait for each other, so webpack cannot hold
   * one back until the other is done. In a watch this only shows at first, as a
   * later build may be about to start.
   */
  private checkRunning(compilers: webpack.Compiler[]) {
    const server = this.serverCompiler?.options.name;
    if (
      !this.linked &&
      compilers.length &&
      (!compilers.some(({ watching, running }) =>
        watching ? watching.running : running,
      ) ||
        compilers.some(
          (it) => server && it.options.dependencies?.includes(server),
        ))
    ) {
      throw new Error(
        "@marko/webpack: the server and browser builds have to run at the same time; webpack's `dependencies` or `parallelism` has one wait for the other.",
      );
    }
  }
}

/** Whether a browser entry is a lazily loaded template's, rather than a page's. */
function isLoadEntry(entry: string | undefined) {
  return !!entry?.endsWith("?load-entry");
}

/** Whether chunks get a file each, unlike with a filename of `bundle.js`. */
function namesEachChunk(filename: unknown) {
  return (
    typeof filename !== "string" ||
    /\[(name|id|chunkhash|contenthash)/.test(filename)
  );
}

/** Has the server wait for the assets of the browser build about to start. */
function expectAssets(compiler: webpack.Compiler) {
  compiler.markoAssetsPending ??= Promise.withResolvers<void>();
}

function normalizeRuntimeId(id: string) {
  return id.replace(/[^a-z0-9$_]/gi, "_");
}

function setup(
  compiler: webpack.Compiler,
  state: MarkoState,
  target: "server" | "browser",
  linked: webpack.Compiler | undefined,
) {
  if (
    linked &&
    (compiler.context !== linked.context ||
      isProduction(compiler) !== isProduction(linked))
  ) {
    throw new Error(
      "@marko/webpack: linked builds must use the same context and optimization mode.",
    );
  }

  addLoaderAlias(compiler.options);
  virtualFiles(compiler);
  compiler.markoPluginOptions = state;

  // Linked builds restore side effects in a compilation hook. A standalone
  // build reusing their modules from disk would never register that hook.
  const { cache } = compiler.options;
  if (cache && cache.type === "filesystem") {
    cache.version =
      (cache.version || "") +
      "|marko:" +
      JSON.stringify([target, state.runtimeId]);
  }
}

function isProduction(compiler: webpack.Compiler) {
  return (compiler.options.mode ?? "production") === "production";
}

function addLoaderAlias(options: webpack.WebpackOptionsNormalized) {
  const alias = (options.resolveLoader.alias ??= {}) as Record<string, string>;
  alias["@marko/webpack/loader"] = LOADER;
}

/** The same text whichever order the builds and their entries finished in. */
function stringifySorted(value: object) {
  return JSON.stringify(value, (_, it: unknown) =>
    it && typeof it === "object" && !Array.isArray(it)
      ? Object.fromEntries(
          Object.entries(it).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : it,
  );
}
