import path from "path";

import { expect } from "expect";
import webpack from "webpack";

import { virtualFiles } from "../plugin/index.ts";
import App, { type Template } from "./util/app.ts";

/** Builds `page.marko` with the loader alone. */
function create(app: App, overrides: webpack.Configuration = {}) {
  app.create([
    app.config("server", {
      target: "node",
      entry: "./src/page.marko",
      optimization: { minimize: false },
      ...overrides,
    }),
  ]);
}

describe("MARKO_DEBUG", () => {
  const { MARKO_DEBUG } = process.env;
  afterEach(() => {
    if (MARKO_DEBUG === undefined) delete process.env.MARKO_DEBUG;
    else process.env.MARKO_DEBUG = MARKO_DEBUG;
  });

  // Marko 5 has its debug build in `src`, and the optimized one in `dist`.
  for (const [value, mode, runtime] of [
    [undefined, "production", "dist"],
    [undefined, "development", "src"],
    ["", "production", "dist"],
    ["1", "production", "src"],
    ["true", "production", "src"],
    ["0", "development", "dist"],
    ["false", "development", "dist"],
  ] as const) {
    it(`${JSON.stringify(value)} in ${mode}`, async () => {
      if (value === undefined) delete process.env.MARKO_DEBUG;
      else process.env.MARKO_DEBUG = value;
      const app = new App({ "src/page.marko": "<b/>" });
      create(app, { mode });
      await app.run();
      expect(app.read("dist/server/main.js")).toContain(
        `marko/${runtime}/runtime/`,
      );
    });
  }

  it("is not ignored by what is cached on disk", async () => {
    const app = new App({ "src/page.marko": "<b/>" });
    const build = async () => {
      create(app, {
        cache: {
          type: "filesystem",
          cacheDirectory: path.join(app.root, "cache"),
        },
        plugins: [virtualFiles],
      });
      await app.run();
      await app.end();
      return app.read("dist/server/main.js");
    };
    process.env.MARKO_DEBUG = "true";
    expect(await build()).toContain("marko/src/runtime/");
    process.env.MARKO_DEBUG = "false";
    expect(await build()).toContain("marko/dist/runtime/");
  });
});

it("passes on the compiler's warnings, with where they are", async () => {
  const app = new App({
    "src/page.marko": '<let/n=1/>\n<b class="a" class="b">${n}</b>',
  });
  create(app);
  const stats = await app.run();
  expect(stats.toString({ all: false, warnings: true })).toMatch(
    /class.*\(src\/page\.marko:2:\d+\)/,
  );
});

describe("a template changed while its app runs", () => {
  /** Runs a page, and changes it. */
  async function start(marko: 5 | 6) {
    const app = new App(
      {
        "main.js": `export { default } from "./page.marko";
export const update = () => module.hot.check(true);`,
        "page.marko": "<b>before</b>",
      },
      marko,
    );
    app.create([
      app.config("server", {
        target: "node",
        entry: "./main.js",
        output: {
          path: path.join(app.root, "dist/server"),
          library: { type: "commonjs2" },
        },
        plugins: [new webpack.HotModuleReplacementPlugin()],
      }),
    ]);
    app.watch();
    await app.until((errors) => !errors);
    const running = app.load<{
      default: Template;
      update: () => Promise<unknown>;
    }>();
    app.write("page.marko", "<b>after</b>");
    await app.until(() => app.read("dist/server/main.js").includes("after"));
    return running;
  }

  it("is updated in place with Marko 5", async () => {
    const running = await start(5);
    await running.update();
    expect(String(await running.default.render({}))).toContain("after");
  });

  it("is left for a reload with Marko 6, which cannot update it", async () => {
    const running = await start(6);
    await expect(running.update()).rejects.toThrow("not accepted");
  });
});

it("reports where a template fails to compile, with its code", async () => {
  const app = new App({ "src/page.marko": "<b>\n  ${}\n</b>" });
  create(app);
  await expect(app.run()).rejects.toThrow(
    /src\/page\.marko:2:\d+[^]*> 2 \| {3}\$\{\}/,
  );
});

describe("options", () => {
  async function run(
    options: Record<string, unknown>,
    devtool: webpack.Configuration["devtool"] = false,
  ) {
    const app = new App({ "src/page.marko": "<b/>" });
    const config = app.config("server", {
      target: "node",
      entry: "./src/page.marko",
      devtool,
    });
    (config.module!.rules![0] as webpack.RuleSetRule).options = options;
    app.create([config]);
    await app.run();
    return app;
  }

  for (const name of ["babelConfig", "hydrateIncludeImports"]) {
    it(`${name}, no longer supported, is rejected`, async () => {
      await expect(run({ [name]: {} })).rejects.toThrow(
        `"${name}" option is no longer supported`,
      );
    });
  }

  it("target wins over webpack's", async () => {
    const app = await run({ target: "browser" });
    expect(app.read("dist/server/main.js")).toContain("runtime/vdom/");
  });

  for (const target of ["server", "async-node", "bun", "deno"]) {
    it(`target ${target} renders html`, async () => {
      const app = await run({ target });
      expect(app.read("dist/server/main.js")).toContain("runtime/html/");
    });
  }

  it("sourceMaps wins over webpack's devtool", async () => {
    const sources = async (options: Record<string, unknown>) => {
      const app = await run(options, "source-map");
      const map = JSON.parse(app.read("dist/server/main.js.map"));
      return (map as { sourcesContent: string[] }).sourcesContent;
    };
    expect(await sources({})).toContain("<b/>");
    expect(await sources({ sourceMaps: false })).not.toContain("<b/>");
  });
});
