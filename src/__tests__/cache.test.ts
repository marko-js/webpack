import fs from "fs";
import os from "os";
import path from "path";
import { promisify } from "util";

import { expect } from "expect";
import webpack from "webpack";

import MarkoWebpackPlugin, { virtualFiles } from "../plugin/index.ts";
import { LOADER } from "../shared/virtual-files.ts";
import App from "./util/app.ts";

for (const direct of [false, true]) {
  it(`rebuilds a generated module when only its producer is restored from disk (direct resolution ${direct})`, async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "marko-webpack-"));
    const child = path.join(
      import.meta.dirname,
      "fixtures/with-css-extract/test.marko",
    );
    // Used alone, the loader builds a template before it lets any be restored.
    const entry = path.join(root, "page.marko");
    fs.writeFileSync(
      entry,
      `import Child from ${JSON.stringify(child)}\n<Child/>`,
    );
    let restored = false;
    let rebuilt = 0;
    async function build() {
      const compiler = webpack({
        mode: "development",
        devtool: false,
        entry,
        plugins: direct ? [virtualFiles] : [],
        output: { path: root },
        cache: { type: "filesystem", cacheDirectory: path.join(root, "cache") },
        externals: [/^marko\//],
        module: {
          rules: [
            { test: /\.marko$/, loader: LOADER },
            { test: /\.css$/, type: "asset/source" },
          ],
        },
      });
      compiler.hooks.compilation.tap("test", (compilation) => {
        compilation.hooks.stillValidModule.tap("test", (mod) => {
          if ((mod as webpack.NormalModule).resource === child) restored = true;
        });
        webpack.NormalModule.getCompilationHooks(compilation).needBuild.tap(
          "test",
          (mod) => {
            if (mod.resource?.includes("marko-virtual")) return true;
          },
        );
        compilation.hooks.succeedModule.tap("test", (mod) => {
          if ((mod as webpack.NormalModule).resource?.includes("marko-virtual"))
            rebuilt++;
        });
      });
      try {
        const stats = (await promisify(compiler.run.bind(compiler))())!;
        if (stats.hasErrors() || stats.hasWarnings()) {
          throw new Error(
            stats.toString({ all: false, errors: true, warnings: true }),
          );
        }
      } finally {
        await promisify(compiler.close.bind(compiler))();
      }
    }
    try {
      await build();
      rebuilt = 0;
      await build();
      expect(restored).toBe(true);
      expect(rebuilt).toBe(direct ? 1 : 2);
      expect(fs.readFileSync(path.join(root, "main.js"), "utf8")).toContain(
        "color:red",
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
}

for (const { name, before, plugins } of [
  { name: "alone", before: [], plugins: [] },
  {
    name: "after another import of them",
    before: ["./unused.js"],
    plugins: [virtualFiles],
  },
]) {
  it(`retains client registrations and bare imports in a side-effect-free package, ${name}`, async () => {
    const root = fs.mkdtempSync(
      path.join(import.meta.dirname, "marko-effects-"),
    );
    const output = fs.mkdtempSync(path.join(os.tmpdir(), "marko-output-"));
    try {
      fs.writeFileSync(
        path.join(root, "package.json"),
        JSON.stringify({ name: "example", sideEffects: false }),
      );
      fs.writeFileSync(
        path.join(root, "page.marko"),
        'import "./effect.js"\nclass {}\n<div/>',
      );
      fs.writeFileSync(
        path.join(root, "effect.js"),
        'console.log("MARKO_KEPT")',
      );
      fs.writeFileSync(
        path.join(root, "unused.js"),
        'import { unused } from "./effect.js"',
      );
      // Reuse the cache across runtimes, then in two standalone builds.
      for (const uniqueName of ["first", "second", undefined, undefined]) {
        const linked = !!uniqueName;
        const plugin = new MarkoWebpackPlugin();
        const compiler = webpack([
          {
            name: "client",
            context: root,
            plugins: linked ? [plugin.browser] : plugins,
            cache: {
              type: "filesystem",
              cacheDirectory: path.join(output, "cache"),
            },
            mode: "production",
            entry: [...before, "./page.marko?browser-entry"],
            devtool: false,
            optimization: { minimize: false },
            output: { path: output },
            externalsType: "commonjs",
            externals: [/^marko\//],
            module: {
              rules: [{ test: /\.marko$/, loader: LOADER }],
            },
          },
          {
            name: "server",
            context: root,
            mode: "production",
            entry: "./effect.js",
            output: { path: path.join(output, "server"), uniqueName },
            plugins: linked ? [plugin.server] : [],
          },
        ]);
        let built = 0;
        compiler.compilers[0].hooks.compilation.tap("test", (compilation) => {
          compilation.hooks.succeedModule.tap("test", (mod) => {
            if ((mod as webpack.NormalModule).resource?.includes(".marko"))
              built++;
          });
        });
        try {
          const stats = (await promisify(compiler.run.bind(compiler))())!;
          if (stats.hasErrors())
            throw new Error(stats.toString({ all: false, errors: true }));
        } finally {
          await promisify(compiler.close.bind(compiler))();
        }
        expect(built).toBeGreaterThan(0);
        expect(fs.readFileSync(path.join(output, "main.js"), "utf8")).toContain(
          "MARKO_KEPT",
        );
      }
    } finally {
      fs.rmSync(output, { recursive: true, force: true });
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
}

it("a component edit skips its unrelated siblings on a reused compiler", async () => {
  const root = fs.mkdtempSync(path.join(import.meta.dirname, "marko-dir-"));
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "marko-dir-output-"));
  const installed = path.join(root, "node_modules/.package-lock.json");
  fs.mkdirSync(path.dirname(installed));
  fs.writeFileSync(installed, "{}");
  const lock = path.join(root, "yarn.lock");
  fs.writeFileSync(lock, "first");
  const child = path.join(root, "components/card.marko");
  fs.mkdirSync(path.dirname(child));
  fs.writeFileSync(child, "class {}\n<div>before</div>");
  const other = path.join(root, "other.marko");
  fs.writeFileSync(other, "<p>other</p>");
  const page = path.join(root, "page.marko");
  fs.writeFileSync(page, "<card/>");
  // webpack builds again what was written just before the last build read it.
  for (const file of [installed, lock, child, other, page]) {
    fs.utimesSync(file, 1e9, 1e9);
  }
  const compiler = webpack({
    context: root,
    entry: ["./page.marko", "./other.marko"],
    mode: "development",
    devtool: false,
    output: { path: output },
    externals: [/^marko\//],
    module: {
      rules: [
        { test: /\.marko$/, loader: LOADER },
        { test: /\.css$/, type: "asset/source" },
      ],
    },
  });
  const built = new Set<string>();
  compiler.hooks.compilation.tap("test", (compilation) => {
    compilation.hooks.succeedModule.tap("test", (mod) => {
      const file = (mod as webpack.NormalModule).resource;
      if (file) built.add(path.basename(file));
    });
  });
  async function build() {
    built.clear();
    const stats = (await promisify(compiler.run.bind(compiler))())!;
    if (stats.hasErrors())
      throw new Error(stats.toString({ all: false, errors: true }));
  }
  try {
    await build();
    fs.writeFileSync(child, "class {}\n<div>after</div>");
    await build();
    expect(built.has("card.marko")).toBe(true);
    expect(built.has("other.marko")).toBe(false);
    fs.writeFileSync(path.join(root, "other.style.css"), "p { color: green }");
    await build();
    expect(built.has("other.marko")).toBe(true);
    expect(built.has("other.style.css")).toBe(true);
    fs.writeFileSync(lock, "second install");
    await build();
    expect(built.has("other.marko")).toBe(true);
    expect(built.has("card.marko")).toBe(true);
    fs.writeFileSync(installed, '{"lockfileVersion":3}');
    await build();
    expect(built.has("other.marko")).toBe(true);
  } finally {
    await promisify(compiler.close.bind(compiler))();
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(output, { recursive: true, force: true });
  }
});

it("the first install rebuilds templates", async () => {
  const app = new App({ "src/page.marko": "<b/>" });
  const [compiler] = app.create([
    app.config("server", { target: "node", entry: "./src/page.marko" }),
  ]).compilers;
  const built = app.built(compiler);
  await app.run();
  built.clear();
  await app.run();
  expect([...built]).toEqual([]);
  app.write("package-lock.json", "{}");
  await app.run();
  expect([...built]).toEqual(["src/page.marko"]);
});

it("a tag an install adds is found by the next build of a reused compiler", async () => {
  const root = fs.mkdtempSync(path.join(import.meta.dirname, "marko-dir-"));
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "marko-dir-output-"));
  const write = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  };
  write("package.json", '{"name":"app","dependencies":{"ui-kit":"*"}}');
  write("node_modules/.package-lock.json", "{}");
  write("node_modules/ui-kit/package.json", '{"name":"ui-kit"}');
  write("node_modules/ui-kit/marko.json", '{"tags-dir":"./tags"}');
  write("node_modules/ui-kit/tags/kit-card.marko", "<div>card</div>");
  write("page.marko", "<kit-card/>");
  const compiler = webpack({
    context: root,
    entry: "./page.marko",
    mode: "development",
    devtool: false,
    output: { path: output },
    externals: [/^marko\//],
    module: {
      rules: [{ test: /\.marko$/, loader: LOADER }],
    },
  });
  const build = async () => {
    const stats = (await promisify(compiler.run.bind(compiler))())!;
    if (stats.hasErrors())
      throw new Error(stats.toString({ all: false, errors: true }));
  };
  try {
    await build();
    write("node_modules/ui-kit/tags/kit-badge.marko", "<span>badge</span>");
    write("node_modules/.package-lock.json", '{"lockfileVersion":3}');
    write("page.marko", "<kit-card/><kit-badge/>");
    await build();
  } finally {
    await promisify(compiler.close.bind(compiler))();
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(output, { recursive: true, force: true });
  }
});

for (const direct of [false, true]) {
  it(`a loader alone finds a tag added since it was cached on disk (direct resolution ${direct})`, async () => {
    const app = new App({
      "src/page.marko": 'import Child from "./child.marko"\n<Child/>',
      "src/child.marko": "<card/>",
      "src/components/card.marko": "<b/>",
    });
    const build = async () => {
      const [compiler] = app.create([
        app.config("server", {
          entry: "./src/page.marko",
          cache: {
            type: "filesystem",
            cacheDirectory: path.join(app.root, "cache"),
          },
          plugins: direct ? [virtualFiles] : [],
        }),
      ]).compilers;
      const built = app.built(compiler);
      await app.run();
      await app.end();
      return [...built].sort();
    };
    const all = ["child.marko", "components/card.marko", "page.marko"].map(
      (file) => `src/${file}`,
    );
    expect(await build()).toEqual(all);
    expect(await build()).toEqual(direct ? [] : ["src/page.marko"]);
    app.write("src/components/other.marko", "<i/>");
    expect(await build()).toEqual(all);
  });
}

for (const options of [
  { mode: "production" as const },
  { context: import.meta.dirname },
]) {
  it(`rejects linked builds with another ${Object.keys(options)}`, () => {
    const plugin = new MarkoWebpackPlugin();
    expect(() =>
      webpack([
        { mode: "development", plugins: [plugin.browser] },
        { mode: "development", ...options, plugins: [plugin.server] },
      ]),
    ).toThrow(/same context and optimization mode/);
  });
}
