import type { Compiler } from "@marko/compiler/core";

/** What the plugin's server and browser builds, or a loader's own build, share. */
export interface MarkoState {
  runtimeId: string | undefined;
  /** Set by the plugin, whose builds link each page's assets. */
  readonly linkAssets: boolean;
  compiler: Compiler | undefined;
  /** The names the compiler saw as it last read each directory. */
  readonly directories: Map<string, string[]>;
}

export function createState(
  runtimeId?: string,
  linkAssets = false,
): MarkoState {
  return { runtimeId, linkAssets, compiler: undefined, directories: new Map() };
}
