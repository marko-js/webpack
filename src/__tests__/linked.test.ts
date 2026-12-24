import fs from "fs";
import path from "path";
import { promisify } from "util";

import { expect } from "expect";
import MiniCssExtractPlugin from "mini-css-extract-plugin";
import type webpack from "webpack";

import MarkoWebpackPlugin from "../plugin/index.ts";
import App from "./util/app.ts";

const css: webpack.Configuration = {
  plugins: [new MiniCssExtractPlugin()],
  module: {
    rules: [
      { test: /\.css$/, use: [MiniCssExtractPlugin.loader, "css-loader"] },
    ],
  },
};

/** Something for the browser to run, so that its template is sent there. */
const button = {
  5: 'class {}\n<button on-click("press")/>',
  6: "<let/pressed=false/>\n<button onClick() { pressed = true }>${pressed}</button>",
};

for (const marko of [5, 6] as const) {
  describe(`Marko ${marko}`, () => {
    async function build(
      files: Record<string, string>,
      browser: webpack.Configuration = {},
      server: webpack.Configuration = {},
    ) {
      const app = new App(
        {
          "server.js": 'export { default } from "./src/page.marko";',
          ...files,
        },
        marko,
      );
      const plugin = new MarkoWebpackPlugin();
      app.create([
        app.server(plugin, {
          module: { rules: [{ test: /\.css$/, type: "asset/source" }] },
          ...server,
        }),
        app.browser(plugin, { ...css, ...browser }),
      ]);
      await app.run();
      return app;
    }

    /** The tags linking browser assets, without the pages' generated names. */
    const linksOf = (html: string) =>
      html
        .match(/<(?:script [^>]*src=.*?<\/script|link[^>]*)>/g)
        ?.map((tag) => tag.replace(/(page|lazy)_[^".]+/g, "$1"));

    const other = {
      "other.js": 'import "./other.css";',
      "other.css": "b { color: red }",
    };

    it("<webpack-assets> links an entry once, with the attributes given", async () => {
      const app = await build(
        {
          ...other,
          "src/page.marko": `<head>
  <webpack-assets entry="other" scriptAttrs={ defer: true, title: '"&' } styleAttrs={ media: "print", title: null }/>
  <webpack-assets entry="other"/>
</head>`,
        },
        { entry: { other: "./other.js" } },
      );
      expect(linksOf(await app.render({ cspNonce: "abc" }))).toEqual([
        '<script src="other.js" nonce="abc" defer title="&quot;&amp;"></script>',
        '<link rel="stylesheet" href="other.css" media="print">',
        '<script src="page.js" nonce="abc" async></script>',
      ]);
    });

    it("<webpack-assets> has no manifest to read in the browser", async () => {
      const app = await build(
        {
          ...other,
          "src/page.marko": `${button[marko]}\n<webpack-assets entry="other"/>`,
        },
        { entry: { other: "./other.js" } },
      );
      const dir = path.join(app.root, "dist/browser");
      const page = fs
        .readdirSync(dir)
        .find((file) => /^page.*\.js$/.test(file));
      const code = app.read(`dist/browser/${page}`);
      expect(code).toContain("renderAssets");
      expect(code).toContain("getAssets: () => ({})");
    });

    it("a lazy template's styles are linked before the server renders it", async () => {
      const app = await build({
        "src/page.marko": `import Lazy from "./lazy.marko" with { load: "render" }
<const/title="Page"/>
<h1>\${title}</h1>
<Lazy/>`,
        "src/lazy.marko": `import "./lazy.css"\nimport Child from "./child.marko"\n${button[6]}\n<Child/>`,
        "src/lazy.css": "button { color: red }",
        "src/child.marko": 'import "./child.css"\n<b>child</b>',
        "src/child.css": "b { color: red }",
      });
      const [before] = (await app.render()).split("<button");
      const styles = before
        .split(' href="')
        .slice(1)
        .map((rest) => app.read(`dist/browser/${rest.split('"')[0]}`))
        .join("");
      expect(styles).toContain("button { color: red }");
      expect(styles).toContain("b { color: red }");
    });

    it("a lazy template that is also a page has a script for each", async () => {
      const app = await build({
        "server.js": `export { default } from "./src/page.marko";
export { default as lazy } from "./src/lazy.marko";`,
        "src/page.marko": `import Lazy from "./lazy.marko" with { load: "render" }
<const/title="Page"/>
<h1>\${title}</h1>
<Lazy/>`,
        "src/lazy.marko": button[6],
      });
      const files = fs.readdirSync(path.join(app.root, "dist/browser"));
      const scriptOf = (name: RegExp) =>
        app.read(`dist/browser/${files.find((file) => name.test(file))}`);
      expect(scriptOf(/^lazy_.{4}\.js$/)).toContain("initEmbedded");
      expect(scriptOf(/^lazy_.{4}-load\.js$/)).toContain('"ready:');
      expect(await app.render()).toMatch(/<script src="lazy_.{4}-load\.js"/);
    });

    for (const [runtimeChunk, script, others] of [
      [undefined, "runtime~marko.js", ["other.js"]],
      [{}, "runtime~marko.js", ["other.js"]],
      ["multiple", "runtime~marko.js", ["runtime~other.js"]],
      ["single", "runtime.js", []],
    ] as const) {
      it(`a page and its lazy templates share a runtime, with runtimeChunk ${JSON.stringify(runtimeChunk)}`, async () => {
        const app = await build(
          {
            "other.js": "console.log(1)",
            "src/page.marko": `import Lazy from "./lazy.marko" with { load: "render" }\n<const/x=1/>\n<Lazy/>`,
            "src/lazy.marko": button[6],
          },
          { entry: { other: "./other.js" }, optimization: { runtimeChunk } },
        );
        const runtimes = fs
          .readdirSync(path.join(app.root, "dist/browser"))
          .filter((file) =>
            app.read(`dist/browser/${file}`).includes("webpackBootstrap"),
          );
        expect(runtimes.sort()).toEqual([...others, script].sort());
        expect((await app.render()).split(`src="${script}"`)).toHaveLength(2);
      });
    }

    it("a template a package renders is no page", async () => {
      const app = await build({
        "server.js": 'export { default } from "ui-kit";',
        "node_modules/ui-kit/package.json": '{"name":"ui-kit"}',
        "node_modules/ui-kit/index.js":
          'export { default } from "./button.marko";',
        "node_modules/ui-kit/button.marko": button[marko],
      });
      const html = await app.render();
      expect(html).toContain("<button");
      expect(linksOf(html)).toBeUndefined();
    });

    for (const [name, entry] of [
      ["an object", { other: "./other.js" }],
      ["a function", () => ({ other: "./other.js" })],
    ] as [string, webpack.Configuration["entry"]][]) {
      it(`the browser's own entries are built from ${name}`, async () => {
        const app = await build(
          {
            ...other,
            "src/page.marko": `<webpack-assets entry="other"/>${button[marko]}`,
          },
          { entry },
        );
        expect(linksOf(await app.render())).toContain(
          '<script src="other.js"></script>',
        );
      });
    }

    it("a page imported by a script named after it is linked", async () => {
      const app = await build({
        "server.js": 'export { default } from "./src/page.marko.js";',
        "src/page.marko.js": 'export { default } from "./page.marko";',
        "src/page.marko": button[marko],
      });
      expect(linksOf(await app.render())).toEqual([
        '<script src="page.js" async></script>',
      ]);
    });

    it("a page is linked with webpack's default devtool", async () => {
      const app = await build(
        { "src/page.marko": button[marko] },
        {},
        { devtool: undefined },
      );
      expect(linksOf(await app.render())).toEqual([
        '<script src="page.js" async></script>',
      ]);
    });

    it("a page the server imports when it needs it is linked", async () => {
      const app = await build({
        "server.js": `export default {
  render: async input =>
    (await import("./src/page.marko")).default.render(input)
};`,
        "src/page.marko": button[marko],
      });
      expect(linksOf(await app.render())).toEqual([
        '<script src="page.js" async></script>',
      ]);
    });
  });
}

for (const [name, late] of [
  ["before the server's", false],
  ["when the server's is all but done", true],
]) {
  describe(`a browser build that starts ${name}`, () => {
    it("is linked each time the compilers run", async () => {
      const app = new App({
        "server.js": 'export { default } from "./src/page.marko";',
        "src/page.marko": button[5],
        "src/other.marko": button[5],
      });
      const plugin = new MarkoWebpackPlugin();
      const [browser, server] = app.create([
        app.browser(plugin),
        app.server(plugin),
      ]).compilers;
      if (late) {
        let start: () => void;
        browser.hooks.beforeRun.tapPromise(
          "test",
          () => new Promise<void>((resolve) => (start = resolve)),
        );
        server.hooks.thisCompilation.tap("test", (compilation) => {
          compilation.hooks.processAssets.tap(
            { name: "test", stage: -2000 },
            () => start(),
          );
        });
      }
      await app.run();
      expect(await app.render()).toContain('<script src="page_');
      app.write("server.js", 'export { default } from "./src/other.marko";');
      await app.run();
      expect(await app.render()).toContain('<script src="other_');
    });
  });
}

describe("builds that cannot be linked are reported", () => {
  function create(
    arrange: (
      server: webpack.Configuration,
      browser: webpack.Configuration,
    ) => webpack.Configuration[],
  ) {
    const app = new App({
      "server.js": 'export { default } from "./src/page.marko";',
      "src/page.marko": button[5],
    });
    const plugin = new MarkoWebpackPlugin();
    app.create(arrange(app.server(plugin), app.browser(plugin)));
    return app;
  }

  for (const [name, arrange] of [
    [
      "a parallelism of 1, server first",
      (server, browser) => Object.assign([server, browser], { parallelism: 1 }),
    ],
    [
      "a parallelism of 1, browser first",
      (server, browser) => Object.assign([browser, server], { parallelism: 1 }),
    ],
    [
      "a browser that depends on the server",
      (server, browser) => [server, { ...browser, dependencies: ["server"] }],
    ],
    [
      "one of two browsers that depends on the server",
      (server, browser) => [
        server,
        browser,
        { ...browser, name: "other", dependencies: ["server"] },
      ],
    ],
    [
      "a server that depends on the browser",
      (server, browser) => [{ ...server, dependencies: ["browser"] }, browser],
    ],
  ] as [string, Parameters<typeof create>[0]][]) {
    it(name, async () => {
      await expect(create(arrange).run()).rejects.toThrow("at the same time");
      const app = create(arrange);
      app.watch();
      expect(await app.until(() => true)).toContain("at the same time");
    });
  }

  it("no browser build", async () => {
    await expect(create((server) => [server]).run()).rejects.toThrow(
      "needs a build with the plugin's `browser`",
    );
  });

  it("no server build", async () => {
    await expect(create((_, browser) => [browser]).run()).rejects.toThrow(
      "needs a build with its `server`",
    );
  });

  it("two server builds", () => {
    expect(() =>
      create((server, browser) => [
        server,
        { ...server, name: "other" },
        browser,
      ]),
    ).toThrow("only one build");
  });
});

it("a run after a watch is linked", async () => {
  const app = new App({
    "server.js": 'export { default } from "./src/page.marko";',
    "src/page.marko": button[5],
    "src/other.marko": button[5],
  });
  const plugin = new MarkoWebpackPlugin();
  const [, server] = app.create([
    app.browser(plugin),
    app.server(plugin),
  ]).compilers;
  const watching = app.watch();
  await app.until((errors) => !errors);
  await promisify(watching!.close.bind(watching))();
  app.write("server.js", 'export { default } from "./src/other.marko";');
  // Held until the browser would have built the pages it knows of.
  server.hooks.beforeRun.tapPromise(
    "test",
    () => new Promise((resolve) => setTimeout(resolve, 200)),
  );
  await app.run();
  expect(await app.render()).toContain('<script src="other_');
});

for (const failing of ["server", "browser"]) {
  it(`a run after the ${failing} build failed is linked`, async () => {
    const app = new App({
      "server.js": 'export { default } from "./src/page.marko";',
      "src/page.marko": button[5],
      "src/other.marko": button[5],
    });
    const plugin = new MarkoWebpackPlugin();
    const { compilers } = app.create([app.server(plugin), app.browser(plugin)]);
    await app.run();
    let failed = false;
    const others: Promise<void>[] = [];
    for (const { name, hooks } of compilers) {
      if (name === failing) {
        hooks.make.tap("test", () => {
          if (failed) return;
          failed = true;
          throw new Error("A plugin failed");
        });
      } else {
        others.push(
          new Promise((resolve) =>
            hooks.afterDone.tap("test", () => resolve()),
          ),
        );
      }
    }
    await expect(app.run()).rejects.toThrow("A plugin failed");
    // webpack does not wait for these, nor start them again before they end.
    await Promise.all(others);
    app.write("server.js", 'export { default } from "./src/other.marko";');
    await app.run();
    expect(await app.render()).toContain('<script src="other_');
  });
}

describe("the server links scripts that were written", () => {
  function create() {
    const app = new App({
      "server.js": 'export { default } from "./page.marko";',
      "page.marko": '<webpack-assets entry="web"/>',
      "web.js": "console.log(1)",
    });
    const plugin = new MarkoWebpackPlugin();
    const [server, browser] = app.create([
      app.server(plugin, { mode: "production" }),
      app.browser(plugin, {
        mode: "production",
        entry: { web: "./web.js" },
        output: {
          path: path.join(app.root, "dist/browser"),
          filename: "[name].[contenthash].js",
        },
      }),
    ]).compilers;
    const script = async () => {
      const [, file] = /src="(web\.[^"]+)/.exec(await app.render())!;
      return app.read(`dist/browser/${file}`);
    };
    return { app, server, browser, script };
  }

  it("after a browser build with an error", async () => {
    const { app, script } = create();
    await app.run();
    app.write("web.js", "const x = ;");
    await expect(app.run()).rejects.toThrow("web.js");
    expect(await script()).toContain("console.log(1)");
    app.write("web.js", "console.log(2)");
    await app.run();
    expect(await script()).toContain("console.log(2)");
  });

  it("in a watch, after a browser build with an error", async () => {
    const { app, script } = create();
    app.watch();
    await app.until((errors) => !errors);
    app.write("web.js", "const x = ;");
    await app.until((errors) => !!errors);
    // Builds the server again, though the browser build has nothing new.
    app.write("page.marko", '<webpack-assets entry="web"/><b>after</b>');
    await app.until(async () => (await app.render()).includes("after"));
    expect(await script()).toContain("console.log(1)");
    app.write("web.js", "console.log(2)");
    await app.until((errors) => !errors);
    expect(await script()).toContain("console.log(2)");
  });

  // Held for longer than the server takes, which would write first otherwise.
  it("by a browser build slower than the server's", async () => {
    const { app, server, browser, script } = create();
    browser.hooks.emit.tapPromise(
      "test",
      () => new Promise((resolve) => setTimeout(resolve, 200)),
    );
    let written: Promise<string> | undefined;
    server.hooks.afterEmit.tap("test", () => void (written = script()));
    await app.run();
    expect(await written).toContain("console.log(1)");
  });
});
