import fs from "fs";
import { mock } from "node:test";
import path from "path";

import { Compiler } from "@marko/compiler/core";
import { expect } from "expect";
import webpack from "webpack";

import MarkoWebpackPlugin from "../plugin/index.ts";
import App from "./util/app.ts";

const files = {
  "server.js": 'export { default } from "./page.marko";',
  "page.marko": "<card/>",
  "components/card.marko": "class {}\n<b>card</b>",
};

// An asset every build writes, here under the root, which is one of the
// directories tags are looked for in.
const stamp = {
  apply(compiler: webpack.Compiler) {
    let builds = 0;
    compiler.hooks.thisCompilation.tap("test", (compilation) => {
      compilation.hooks.processAssets.tap("test", () => {
        compilation.emitAsset(
          "stamp.txt",
          new compiler.webpack.sources.RawSource(String(builds++)),
        );
      });
    });
  },
};

const setups: [string, (app: App) => webpack.Configuration[]][] = [
  [
    "linked builds",
    (app) => {
      const plugin = new MarkoWebpackPlugin();
      return [
        app.server(plugin, { plugins: [stamp] }),
        app.browser(plugin, { plugins: [stamp] }),
      ];
    },
  ],
  [
    "a loader alone, cached on disk",
    (app) => [
      app.config("server", {
        target: "node",
        entry: "./page.marko",
        output: {
          path: path.join(app.root, "dist/server"),
          library: { type: "commonjs2" },
        },
        cache: {
          type: "filesystem",
          cacheDirectory: path.join(app.root, "cache"),
          idleTimeout: 0,
          idleTimeoutForInitialStore: 0,
          idleTimeoutAfterLargeChanges: 0,
        },
        plugins: [stamp],
      }),
    ],
  ],
];

for (const [name, setup] of setups) {
  describe(name, () => {
    it("come to rest when tags are found beside their output", async () => {
      const app = new App(files);
      const [compiler] = app.create(setup(app)).compilers;
      const emitted = new Promise<void>((resolve) => {
        compiler.hooks.afterEmit.tap("test", () => resolve());
      });
      let builds = 0;
      // Counted as they start, as one that is restarted is never done.
      compiler.hooks.thisCompilation.tap("test", () => void builds++);
      app.watch();
      await emitted;
      for (let before = 0; before !== builds && builds < 10;) {
        before = builds;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      expect(builds).toBeLessThan(10);
    });

    it("notice a tag added as the page that needs it compiles", async () => {
      const app = new App({
        ...files,
        "page.marko": "<card/><late/>",
        // Only the names in `components` are to change.
        "dist/before": "",
        "cache/before": "",
      });
      const { compile } = Compiler.prototype;
      mock.method(
        Compiler.prototype,
        "compile",
        async function (this: Compiler, ...args: Parameters<typeof compile>) {
          try {
            return await compile.apply(this, args);
          } finally {
            app.write("components/late.marko", "<i>late</i>");
          }
        },
        { times: 1 },
      );
      app.create(setup(app));
      app.watch();
      await app.until((errors) => !errors);
      expect(await app.render()).toContain("<i>late</i>");
    });

    it("notice tags added, edited, renamed and removed", async () => {
      const app = new App({ ...files, "page.marko": "<card/><late/>" });
      app.create(setup(app));
      app.watch();
      const missing = (tag: string) =>
        app.until((errors) => errors.includes(`custom tag <${tag}>`));
      await missing("late");

      app.write("components/late.marko", "<i>added</i>");
      await app.until((errors) => !errors);
      expect(await app.render()).toContain("<i>added</i>");

      app.write("components/late.marko", "<i>edited</i>");
      await app.until(
        (errors) =>
          !errors && app.read("dist/server/main.js").includes("edited"),
      );
      expect(await app.render()).toContain("<i>edited</i>");

      app.rename("components/late.marko", "components/later.marko");
      await missing("late");

      app.rename("components/later.marko", "components/late.marko");
      await app.until((errors) => !errors);

      app.remove("components");
      await missing("card");

      for (const file of ["card", "late"])
        app.write(`components/${file}.marko`, `<i>${file} again</i>`);
      await app.until((errors) => !errors);
      expect(await app.render()).toContain("<i>late again</i>");
    });
  });
}

it("notices the first tag of a folder looked in from another", async () => {
  const app = new App({
    "server.js": 'export { default } from "./src/page.marko";',
    "src/page.marko": "<late/>",
  });
  const plugin = new MarkoWebpackPlugin();
  app.create([app.server(plugin), app.browser(plugin)]);
  app.watch();
  await app.until((errors) => errors.includes("custom tag <late>"));
  app.write("components/late.marko", "<i>late</i>");
  await app.until((errors) => !errors);
  expect(await app.render()).toContain("<i>late</i>");
});

it("notices an added tag when told to poll", async () => {
  const app = new App({ ...files, "page.marko": "<late/>" });
  const plugin = new MarkoWebpackPlugin();
  app.create([app.server(plugin), app.browser(plugin)]);
  const watch = mock.method(fs, "watch");
  app.watch({ poll: 20 });
  await app.until((errors) => errors.includes("custom tag <late>"));
  app.write("components/late.marko", "<i>late</i>");
  await app.until((errors) => !errors);
  expect(watch.mock.callCount()).toBe(0);
  watch.mock.restore();
});

it("does not write a server bundle again when nothing in it changed", async () => {
  const app = new App(files);
  const plugin = new MarkoWebpackPlugin();
  const { compilers } = app.create([app.server(plugin), app.browser(plugin)]);
  app.watch();
  await app.until((errors) => !errors);
  const written: string[] = [];
  compilers[0].hooks.assetEmitted.tap(
    "test",
    (file) => void written.push(file),
  );
  compilers[0].watching!.invalidate();
  await app.until((errors) => !errors);
  expect(written).toEqual([]);
});

it("links a script again once its name changes", async () => {
  const app = new App({
    "server.js": 'export { default } from "./page.marko";',
    "page.marko": '<webpack-assets entry="other"/>',
    "other.js": "console.log(1)",
    // As the names beside the page changing would build the server again.
    "dist/before": "",
  });
  const plugin = new MarkoWebpackPlugin();
  app.create([
    app.server(plugin),
    app.browser(plugin, {
      entry: { other: "./other.js" },
      output: {
        path: path.join(app.root, "dist/browser"),
        filename: "[name].[contenthash].js",
      },
    }),
  ]);
  app.watch();
  await app.until((errors) => !errors);
  const before = await app.render();
  app.write("other.js", "console.log(2)");
  await app.until(async () => (await app.render()) !== before);
  const [, script] = /src="(other[^"]+)/.exec(await app.render())!;
  expect(app.read(`dist/browser/${script}`)).toContain("console.log(2)");
});

describe("linked builds in step", () => {
  const card = "src/components/card.marko";

  function start(
    plugins: webpack.Configuration["plugins"] = [],
    options?: webpack.Configuration["watchOptions"],
  ) {
    const app = new App({
      "server.js": 'export { default } from "./src/page.marko";',
      "src/page.marko": "<card/>",
      // Here from the start, as webpack may build between two changes.
      "src/other.marko": "<card/>",
      [card]: "class {}\n<b>before</b>",
    });
    const plugin = new MarkoWebpackPlugin();
    const [server, browser] = app.create([
      app.server(plugin),
      app.browser(plugin, { plugins }),
    ]).compilers;
    app.watch(options);
    return { app, server, browser };
  }

  it("rebuild after both change while only the server is building", async () => {
    const { app, server, browser } = start();
    await app.until((errors) => !errors);
    server.hooks.thisCompilation.tap("test", (compilation) => {
      compilation.hooks.seal.tap("test", () => {
        if (app.read(card).includes("after")) return;
        app.write(card, "class {}\n<b>after</b>");
        for (const { watching } of [server, browser]) watching!.invalidate();
      });
    });
    server.watching!.invalidate();
    await app.until(
      (errors) => !errors && app.read("dist/server/main.js").includes("after"),
    );
    expect(await app.render()).toContain("<b>after</b>");
  });

  it("rebuild when the server changes as it starts building", async () => {
    const { app, server } = start();
    await app.until((errors) => !errors);
    let builds = 0;
    server.hooks.thisCompilation.tap("test", () => {
      if (!builds++) server.watching!.invalidate();
    });
    server.watching!.invalidate();
    expect(await app.until(() => true)).toBe("");
    expect(builds).toBeGreaterThan(1);
  });

  it("send a component to the browser while it has something to run", async () => {
    const { app } = start();
    const sent = () => {
      const files = fs.readdirSync(path.join(app.root, "dist/browser"));
      return files.some((file) =>
        app.read(`dist/browser/${file}`).includes("card.marko"),
      );
    };
    await app.until((errors) => !errors && sent());
    app.write(card, "<b>static</b>");
    await app.until((errors) => !errors && !sent());
    app.write(card, "class {}\n<b>stateful</b>");
    await app.until((errors) => !errors && sent());
    expect(await app.render()).toContain("<b>stateful</b>");
  });

  it("build no script for a page the server no longer imports", async () => {
    const { app, browser } = start();
    await app.until((errors) => !errors);
    app.write("server.js", 'export { default } from "./src/other.marko";');
    let entries: string[] | undefined;
    browser.hooks.done.tap("test", ({ compilation }) => {
      entries = [...compilation.entrypoints.keys()];
    });
    await app.until(async () =>
      (await app.render()).includes('<script src="other_'),
    );
    expect(entries).toEqual([expect.stringMatching(/^other_/)]);
  });

  for (const [name, breakIt] of [
    ["cannot be parsed", (app) => app.write("pages.js", "const x = ;")],
    ["is missing", (app) => app.remove("pages.js")],
  ] as [string, (app: App) => void][]) {
    it(`keep a page's script while what imports it ${name}`, async () => {
      const app = new App({
        "server.js": 'export { default } from "./pages";',
        "pages.js": 'export { default } from "./src/page.marko";',
        "src/page.marko": "class {}\n<b>before</b>",
      });
      const plugin = new MarkoWebpackPlugin();
      app.create([
        app.server(plugin, { mode: "production" }),
        app.browser(plugin, {
          mode: "production",
          output: { path: path.join(app.root, "dist/browser"), clean: true },
        }),
      ]);
      app.watch();
      await app.until((errors) => !errors);
      const scripts = fs.readdirSync(path.join(app.root, "dist/browser"));
      expect(scripts).toHaveLength(2);
      breakIt(app);
      await app.until((errors) => !!errors);
      expect(fs.readdirSync(path.join(app.root, "dist/browser"))).toEqual(
        scripts,
      );
    });
  }

  // Without the purge, the second fails on webpack before 5.112.
  for (const [name, file, fixed] of [
    ["a component", card, "class {}\n<b>fixed</b>"],
    ["the server", "server.js", 'export { default } from "./src/page.marko";'],
  ]) {
    it(`take in a page edited while ${name} was broken`, async () => {
      const { app } = start();
      app.write("src/components/other.marko", "class {}\n<i>other</i>");
      await app.until((errors) => !errors);
      // Read again, as webpack forgets the files of folders it finds are new.
      app.write("src/page.marko", "<card/><i>before</i>");
      await app.until(async () =>
        (await app.render()).includes("<i>before</i>"),
      );
      app.write(file, "<b");
      await app.until((errors) => !!errors);
      app.write("src/page.marko", "<card/><other/>");
      app.write(file, fixed);
      await app.until((errors) => !errors);
      expect(await app.render()).toContain("<i>other</i>");
      const script = fs
        .readdirSync(path.join(app.root, "dist/browser"))
        .find((file) => file.startsWith("page_"));
      expect(app.read(`dist/browser/${script}`)).toContain("other.marko");
    });
  }

  it("build no page the server is about to stop importing", async () => {
    // Long enough for both of the changes below to be in one build.
    const { app, server, browser } = start([], { aggregateTimeout: 500 });
    await app.until((errors) => !errors);
    // The server build starts last, though both know of the change.
    const waiting = new Promise<void>((resolve) => {
      browser.hooks.make.tap("test", () => resolve());
    });
    server.hooks.watchRun.tapPromise("test", () => waiting);
    const errors: Error[] = [];
    browser.hooks.done.tap("test", ({ compilation }) => {
      errors.push(...compilation.errors);
    });
    app.write("server.js", 'export { default } from "./src/other.marko";');
    app.remove("src/page.marko");
    await app.until(async () =>
      (await app.render()).includes('<script src="other_'),
    );
    expect(errors).toEqual([]);
  });

  it("do not link the updates of a hot reload", async () => {
    const { app } = start([new webpack.HotModuleReplacementPlugin()]);
    await app.until((errors) => !errors);
    const scripts = async () =>
      (await app.render()).match(/<script src=[^>]*>/g);
    const before = await scripts();
    app.write(card, "class {}\n<b>after</b>");
    await app.until(
      (errors) => !errors && app.read("dist/server/main.js").includes("after"),
    );
    expect(fs.readdirSync(path.join(app.root, "dist/browser"))).toContainEqual(
      expect.stringContaining(".hot-update.js"),
    );
    expect(await scripts()).toEqual(before);
  });

  it("build a page to a fixed filename", async () => {
    const app = new App(files);
    const plugin = new MarkoWebpackPlugin();
    app.create([
      app.server(plugin),
      app.browser(plugin, {
        output: {
          path: path.join(app.root, "dist/browser"),
          filename: "bundle.js",
        },
      }),
    ]);
    app.watch();
    expect(await app.until(() => true)).toBe("");
    expect(await app.render()).toContain('<script src="bundle.js"');
  });

  it("keep an open page's runtime when it gets a lazy template", async () => {
    const { app } = start();
    const scripts = async () =>
      (await app.render()).match(/<script src=[^>]*>/g) || [];
    await app.until((errors) => !errors);
    const before = await scripts();
    app.write("src/lazy.marko", "<let/n=0/>\n<b onClick() { n++ }>${n}</b>");
    app.write(
      "src/page.marko",
      `import Lazy from "./lazy.marko" with { load: "render" }\n<const/x=1/>\n<card/>\n<Lazy/>`,
    );
    await app.until(async () => (await scripts()).join().includes("lazy_"));
    expect(await scripts()).toEqual(expect.arrayContaining(before));
    expect(before.join()).toContain("runtime~marko");
  });

  for (const [name, again] of [
    ["while the browser rests", 0],
    ["and is built again meanwhile", 1],
  ] as const) {
    it(`write a new page with its script, ${name}`, async () => {
      const { app, server, browser } = start();
      await app.until((errors) => !errors);
      const pages: Promise<string>[] = [];
      server.hooks.afterEmit.tap("test", () => void pages.push(app.render()));
      // The browser build starts only once the server's is all but done.
      let release: () => void;
      const late = new Promise<void>((resolve) => (release = resolve));
      browser.hooks.watchRun.tapPromise("test", () => late);
      let builds = 0;
      server.hooks.thisCompilation.tap("test", (compilation) => {
        compilation.hooks.processAssets.tap(
          { name: "test", stage: -2000 },
          () => release(),
        );
        compilation.hooks.seal.tap("test", () => {
          if (builds++ < again) server.watching!.invalidate();
        });
      });
      app.write("server.js", 'export { default } from "./src/other.marko";');
      await app.until((errors) => !errors && builds > again);
      expect(pages).not.toHaveLength(0);
      for (const page of await Promise.all(pages)) {
        expect(page).toContain('<script src="other_');
      }
    });
  }

  it("write a new page with its script, which an outdated build lacks", async () => {
    const { app, server, browser } = start();
    await app.until((errors) => !errors);
    let release: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let builds = 0;
    const building = new Promise<void>((resolve) => {
      browser.hooks.thisCompilation.tap("test", (compilation) => {
        compilation.hooks.processAssets.tapPromise("test", async () => {
          if (builds++) return;
          resolve();
          await held;
        });
      });
    });
    // Gives the server time to write before the browser builds the new page.
    browser.hooks.watchRun.tapPromise("test", async () => {
      if (builds) await new Promise((resolve) => setTimeout(resolve, 100));
    });
    browser.watching!.invalidate();
    await building;
    const pages: Promise<string>[] = [];
    server.hooks.afterEmit.tap("test", () => void pages.push(app.render()));
    server.hooks.thisCompilation.tap("test", (compilation) => {
      compilation.hooks.finishModules.tap("test", () => release());
    });
    app.write("server.js", 'export { default } from "./src/other.marko";');
    await app.until((errors) => !errors);
    expect(pages).not.toHaveLength(0);
    for (const page of await Promise.all(pages)) {
      expect(page).toContain('<script src="other_');
    }
  });

  it("write a server bundle after one an error held back", async () => {
    const { app, server } = start();
    await app.until((errors) => !errors);
    let builds = 0;
    server.hooks.thisCompilation.tap("test", (compilation) => {
      compilation.hooks.seal.tap("test", () => {
        if (builds++) return;
        app.write(card, "<b>");
        server.watching!.invalidate();
      });
    });
    server.watching!.invalidate();
    await app.until((errors) => !!errors);
    app.write(card, "class {}\n<b>after</b>");
    await app.until((errors) => !errors);
    expect(await app.render()).toContain("<b>after</b>");
  });

  for (const [name, onServer] of [
    ["the browser waits for the server", true],
    ["the server waits for the browser", false],
  ]) {
    it(`close while ${name}`, async () => {
      const { app, server, browser } = start();
      await app.until((errors) => !errors);
      const [waits, held] = onServer ? [browser, server] : [server, browser];
      const waiting = new Promise<void>((resolve) => {
        waits.hooks.thisCompilation.tap("test", (compilation) => {
          compilation.hooks.processAssets.tap(
            { name: "test", stage: -2000 },
            () => resolve(),
          );
        });
        browser.hooks.make.tap("test", () => resolve());
      });
      held.watching!.suspend();
      held.watching!.invalidate();
      waits.watching!.invalidate();
      await waiting;
      await expect(app.end()).resolves.toBeUndefined();
    });
  }

  it("report a build that fails while the other waits for it", async () => {
    const { app } = start([
      (compiler) =>
        compiler.hooks.make.tap("test", () => {
          throw new Error("A plugin failed");
        }),
    ]);
    expect(await app.until(() => true)).toContain("A plugin failed");
  });
});
