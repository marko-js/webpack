import fs from "fs";
import { createRequire } from "module";
import path from "path";
import { promisify, stripVTControlCharacters } from "util";

import webpack from "webpack";

import type MarkoWebpackPlugin from "../../plugin/index.ts";
import { LOADER } from "../../shared/virtual-files.ts";

export type Template = { render(input: unknown): Promise<unknown> };

const REPO = path.resolve(import.meta.dirname, "../../..");
const require = createRequire(import.meta.url);
const apps: App[] = [];

/** Set in `.mocharc.json`, as a worker runs many test files but loads this once. */
export const mochaHooks = {
  async afterEach() {
    await Promise.all(apps.map((app) => app.end()));
  },
  // Last, and also when a compiler failed to close.
  afterAll() {
    for (const { root } of apps.splice(0))
      fs.rmSync(root, { recursive: true, force: true });
  },
};

/** An app on disk, where it finds this repo's `marko`. */
export default class App {
  readonly root = fs.mkdtempSync(path.join(import.meta.dirname, "app-"));
  private compiler?: webpack.MultiCompiler;
  private results: (webpack.MultiStats | Error)[] = [];
  private wake?: () => void;

  constructor(files: Record<string, string>, marko: 5 | 6 = 5) {
    apps.push(this);
    // Installed, as a tag of this package has to find the app's `marko`.
    for (const file of [
      "package.json",
      "marko.json",
      "components/webpack-assets/index.marko",
      "components/webpack-assets/marko-tag.json",
    ]) {
      this.write(
        `node_modules/@marko/webpack/${file}`,
        fs.readFileSync(path.join(REPO, file), "utf8"),
      );
    }
    fs.symlinkSync(
      path.join(REPO, "node_modules", marko === 6 ? "marko-6" : "marko"),
      path.join(this.root, "node_modules/marko"),
    );
    files = {
      // Named, as tags are otherwise looked for in the folders above it too.
      "package.json":
        '{"name":"app","dependencies":{"marko":"*","@marko/webpack":"*"}}',
      ...files,
    };
    for (const file in files) this.write(file, files[file]);
    // webpack does not trust what it reads of a file written just before, and for
    // up to 2 s takes a new folder with a round time, such as 1.5 s, as changed.
    for (let file in files) {
      for (; file !== "."; file = path.dirname(file)) {
        fs.utimesSync(path.join(this.root, file), 1e9, 1e9 + 0.005);
      }
    }
  }

  write(file: string, text: string) {
    file = path.join(this.root, file);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }

  remove(file: string) {
    fs.rmSync(path.join(this.root, file), { recursive: true });
  }

  rename(from: string, to: string) {
    fs.renameSync(path.join(this.root, from), path.join(this.root, to));
  }

  read(file: string) {
    return fs.readFileSync(path.join(this.root, file), "utf8");
  }

  /** Builds with `mode: "development"` of what `overrides` does not set. */
  config(name: string, overrides: webpack.Configuration = {}) {
    const { module, ...rest } = overrides;
    const config: webpack.Configuration = {
      name,
      context: this.root,
      mode: "development",
      devtool: false,
      output: { path: path.join(this.root, "dist", name) },
      externals: [/^(marko|@marko\/runtime-tags)\//],
      ...rest,
      module: {
        rules: [{ test: /\.marko$/, loader: LOADER }, ...(module?.rules || [])],
      },
    };
    return config;
  }

  server(plugin: MarkoWebpackPlugin, overrides: webpack.Configuration = {}) {
    return this.config("server", {
      target: "node",
      entry: "./server.js",
      ...overrides,
      output: {
        path: path.join(this.root, "dist/server"),
        library: { type: "commonjs2" },
        ...overrides.output,
      },
      plugins: [plugin.server, ...(overrides.plugins || [])],
    });
  }

  browser(plugin: MarkoWebpackPlugin, overrides: webpack.Configuration = {}) {
    return this.config(overrides.name || "browser", {
      ...overrides,
      externals: undefined,
      plugins: [plugin.browser, ...(overrides.plugins || [])],
    });
  }

  create(configs: webpack.Configuration[]) {
    return (this.compiler = webpack(configs));
  }

  /** The files `compiler` builds from here on, rather than restores. */
  built(compiler: webpack.Compiler) {
    const built = new Set<string>();
    compiler.hooks.compilation.tap("test", (compilation) => {
      compilation.hooks.succeedModule.tap("test", (mod) => {
        const { resource } = mod as webpack.NormalModule;
        if (resource) built.add(path.relative(this.root, resource));
      });
    });
    return built;
  }

  async run() {
    const stats = (await promisify(this.compiler!.run.bind(this.compiler))())!;
    if (stats.hasErrors()) throw new Error(errorsOf(stats));
    return stats;
  }

  watch(options: webpack.Configuration["watchOptions"] = {}) {
    return this.compiler!.watch(
      { aggregateTimeout: 20, ...options },
      (err, stats) => {
        this.results.push(err || stats!);
        this.wake?.();
      },
    );
  }

  /** The errors of the first build from here on that `ready` accepts. */
  async until(ready: (errors: string) => boolean | Promise<boolean>) {
    for (;;) {
      while (this.results.length) {
        const result = this.results.shift()!;
        const errors =
          result instanceof Error ? String(result) : errorsOf(result);
        if (await ready(errors)) return errors;
      }
      await new Promise<void>((resolve) => (this.wake = resolve));
    }
  }

  /** What the server bundle exports, as last written. */
  load<T = { default: Template }>() {
    const file = path.join(this.root, "dist/server/main.js");
    delete require.cache[file];
    return require(file) as T;
  }

  /** Renders the server bundle's default export. */
  async render($global: Record<string, unknown> = {}) {
    return String(await this.load().default.render({ $global }));
  }

  /** Closes the compiler, if any, as at the end of a process. */
  async end() {
    const { compiler } = this;
    this.compiler = undefined;
    if (compiler) await promisify(compiler.close.bind(compiler))();
  }
}

function errorsOf(stats: webpack.MultiStats) {
  // As Marko colors the code it shows on CI.
  return stripVTControlCharacters(stats.toString({ all: false, errors: true }));
}
