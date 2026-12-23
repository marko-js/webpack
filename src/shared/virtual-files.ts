import path from "path";

import { isVirtualFile } from "@marko/compiler/core";
import type * as webpack from "webpack";

import { trackDirectories } from "./directories.ts";

const NAME = "MarkoWebpackVirtualFiles";

/** The loader's file, which is TypeScript when run from source. */
export const LOADER = path.join(
  import.meta.dirname,
  `../loader/index${path.extname(import.meta.filename)}`,
);

/**
 * A template's compile extracts files (a `<style>` block's css, lazy loaded
 * modules), which its code imports as the template with a query
 * (`./page.marko?marko-virtual=.css`), so the marko loader serves them;
 * `!=!` names one after its own extension (`./page.marko.css`) so the rules
 * for that type (css loaders) apply too.
 */
export function getVirtualFileRequest(request: string): string {
  return `${request.replace("?marko-virtual=", "")}!=!${LOADER}!${request}`;
}

/**
 * What the loader cannot do from within a build that has started: names the
 * extracted files modules import, as `getVirtualFileRequest`, tracks directories
 * and preserves side effects.
 */
export function virtualFiles(compiler: webpack.Compiler): void {
  trackDirectories(compiler);
  compiler.hooks.compilation.tap(NAME, preserveSideEffects);
  compiler.hooks.normalModuleFactory.tap(NAME, (normalModuleFactory) => {
    normalModuleFactory.hooks.beforeResolve.tap(
      NAME,
      (data: { request: string }) => {
        const { request } = data;
        if (isVirtualFile(request) && !request.includes("!")) {
          data.request = getVirtualFileRequest(request);
        }
      },
    );
  });
}

const registered = new WeakSet<webpack.Compilation>();

// A package may declare its JS side-effect-free even though a Marko client
// entry imports a template solely to register it, or a style to apply it.
export function preserveSideEffects(compilation: webpack.Compilation) {
  if (registered.has(compilation)) return;
  registered.add(compilation);

  const preserve = (
    importer: webpack.Module,
    imported: webpack.Module | null | undefined,
  ) => {
    if (!imported?.factoryMeta?.sideEffectFree) return;
    imported.factoryMeta.sideEffectFree = false;
    // Without the plugin, a fully cached build never runs this hook.
    // Revisit only importers that overrode a package's sideEffects.
    if (!compilation.compiler.root.markoPluginOptions?.linkAssets) {
      importer.invalidateBuild();
    }
  };
  const isEffect = (importer: webpack.Module, dep: webpack.Dependency) =>
    (importer.buildInfo?.markoEffects as Set<unknown> | undefined)?.has(
      (dep as { request?: string }).request,
    );

  // webpack 5.114 and later do not even build a module imported for effects
  // it is said not to have. Last, as webpack sets that in the same hook.
  compilation.params.normalModuleFactory.hooks.module.tap(
    { name: NAME, stage: Infinity },
    (imported: webpack.Module, _, { dependencies }) => {
      for (const dep of dependencies) {
        const importer = compilation.moduleGraph.getParentModule(dep);
        if (importer && isEffect(importer, dep)) preserve(importer, imported);
      }
      return imported;
    },
  );
  // One that something else imported first.
  compilation.hooks.finishModules.tap(NAME, (modules) => {
    for (const mod of modules) {
      if (!mod.buildInfo?.markoEffects) continue;
      for (const dep of mod.dependencies) {
        if (isEffect(mod, dep)) {
          preserve(mod, compilation.moduleGraph.getModule(dep));
        }
      }
    }
  });
}
