<h1 align="center">
  <!-- Logo -->
  <img src="https://user-images.githubusercontent.com/1958812/62651340-98c0db00-b90d-11e9-944a-637334391d57.png" height="118"/>
  <br/>
  @marko/webpack
	<br/>

  <!-- Stability -->
  <a href="https://nodejs.org/api/documentation.html#documentation_stability_index">
    <img src="https://img.shields.io/badge/stability-stable-brightgreen.svg" alt="API Stability"/>
  </a>
  <!-- Language -->
  <a href="http://typescriptlang.org">
    <img src="https://img.shields.io/badge/%3C%2F%3E-typescript-blue.svg" alt="TypeScript"/>
  </a>
  <!-- Format -->
  <a href="https://github.com/prettier/prettier">
    <img src="https://img.shields.io/badge/styled_with-prettier-ff69b4.svg" alt="Styled with prettier"/>
  </a>
  <!-- NPM Version -->
  <a href="https://npmjs.org/package/@marko/webpack">
    <img src="https://img.shields.io/npm/v/@marko/webpack.svg" alt="NPM Version"/>
  </a>
  <!-- Downloads -->
  <a href="https://npmjs.org/package/@marko/webpack">
    <img src="https://img.shields.io/npm/dm/@marko/webpack.svg" alt="Downloads"/>
  </a>
  <!-- Size -->
  <a href="https://npmjs.org/package/@marko/webpack">
    <img src="https://img.shields.io/badge/size-1.21kb-green.svg" alt="Browser Bundle Size"/>
  </a>
</h1>

A Marko plugin and loader for Webpack.

# Details

### Loader: `@marko/webpack/loader`

The loader portion of this module can be used standalone and simply transforms your Marko templates into the appropriate JavaScript depending on your webpack target.

You can override the output by adding a `target` option to the loader of `target: "server" | "browser"`.

For a standalone build, you can add `virtualFiles` to resolve extracted styles directly through your CSS rules. This skips an extra module per style. With a filesystem cache, it also lets every template be restored from it, where the loader alone compiles some again in each process. The loader works on its own, and the paired plugins already include this resolver.

```js
import { virtualFiles } from "@marko/webpack/plugin";

export default {
  plugins: [virtualFiles],
  module: {
    rules: [
      { test: /\.marko$/, loader: "@marko/webpack/loader" },
      { test: /\.css$/, use: ["style-loader", "css-loader"] },
    ],
  },
};
```

### Plugin: `@marko/webpack/plugin`

The plugin actually creates two separate webpack plugins, the `browser` plugin and the `server` plugin.

These are intended to be used in a isomorphic [webpack multi compiler](https://github.com/webpack/webpack/tree/master/examples/multi-compiler) where you are bundling both the server and the browser. The way it works is that the server plugin is going to analyze the top level Marko components in your server and automatically communicate with the browser compiler to retrieve the assets for that template.

This plugin also analyzes the top level Marko templates and determines if it is possible for them to rerender (currently the heuristic is simply does the component have an associated `class` or `component.js`). The plugin will automatically skip sending down any unnecessary top level templates to the browser.

Use the same webpack `context` and production setting for each linked build. The server and all browsers share one Marko compiler. They also wait for each other, so if you set webpack's [`parallelism`](https://webpack.js.org/configuration/configuration-types/#parallelism), make it at least the number of builds, or they may never finish.

The end result is that you setup a multi compiler (as shown below) and you can simply import Marko templates, and all assets are automatically generated and inlined into an optimized server response. No need to keep track of a webpack manifest yourself!

### Tag: `<webpack-assets>`

The `<webpack-assets>` tag can be used along with the plugin in a multi-compiler setup. This tag allows you to inject `<script>`/`<style>` tags into a server-rendered template for the assets of an entry in the client compiler.

#### Example Usage

```marko
<webpack-assets entry="tracking"/>
```

#### Example Config

```js
// ...
export default [
  {
    entry: "./server.js",
    plugins: [markoPlugin.server],
    // ...
  },
  {
    // ...
    entry: {
      tracking: "./tracking.js",
    },
    plugins: [markoPlugin.browser],
  },
];
```

# Installation

> `@marko/webpack` >= 11 requires Node 22.12, `webpack@^5.61.0`, `@marko/compiler@^5.46.0`, and `marko@^5.44.0` or `marko@^6.6.0`. See [Upgrading from version 10](#upgrading-from-version-10).
> `@marko/webpack` >= 7 Only supports Marko 5+.
> For Marko 4 support use `@marko/webpack@6`.

```console
npm install @marko/webpack
```

# Example

```javascript
import MarkoPlugin from "@marko/webpack/plugin";

const markoPlugin = new MarkoPlugin();

export default [
  {
    entry: "./server.js",
    module: {
      rules: [
        {
          test: /\.marko$/,
          loader: "@marko/webpack/loader",
        },
        // Templates import their styles here too, though only the browser build outputs them
        {
          test: /\.css$/,
          type: "asset/source",
        },
      ],
    },
    plugins: [markoPlugin.server],
  },
  {
    module: {
      rules: [
        {
          test: /\.marko$/,
          loader: "@marko/webpack/loader",
        },
        // If using `style` blocks with Marko you must use an appropriate loader
        {
          test: /\.css$/,
          use: ["style-loader", "css-loader"],
        },
      ],
    },
    plugins: [markoPlugin.browser],
  },
];
```

## Babel

Templates compile without Babel, so the loader takes no Babel options. To transform the compiled templates (for example with `@babel/preset-env`), run `babel-loader` after `@marko/webpack/loader`:

```javascript
export default {
  module: {
    rules: [
      {
        test: /\.marko$/,
        use: ["babel-loader", "@marko/webpack/loader"],
      },
    ],
  },
};
```

## Client assets

A page's browser script keeps imports of styles, images, fonts and media from server-only templates.

## Lazy loading

With the plugin, a template imported with `with { load: ... }` gets a browser entry of its own, linked when it renders. Since that entry shares the page's modules, give the browser compiler a single runtime with `optimization.runtimeChunk: "single"`.

## Multiple client side compilers

Sometimes you need to have multiple compilers for your client side bundles. For example with [`i18n`](https://github.com/webpack/webpack/tree/master/examples/i18n) or [even shipping dynamic runtime bundles to the browser](https://github.com/eBay/arc/tree/master/packages/arc-webpack).

The Marko webpack browser plugin can be passed to multiple webpack compilers. At runtime you can provide a `$global.buildName` when rendering which will cause assets from the webpack compiler with that name to be included in the page.

For example with the webpack i18n plugin you might have a config like the following:

```js
import MarkoPlugin from "@marko/webpack/plugin";
import I18nPlugin from "i18n-webpack-plugin";

const languages = {
  en: null,
  de: require("./de.json"),
};

const markoPlugin = new MarkoPlugin();

export default [
  {
    name: "Server",
    entry: "./server.js",
    module: {
      rules: [
        {
          test: /\.marko$/,
          loader: "@marko/webpack/loader",
        },
        // Templates import their styles here too, though only the browser build outputs them
        {
          test: /\.css$/,
          type: "asset/source",
        },
      ],
    },
    plugins: [markoPlugin.server],
  },
  ...Object.keys(languages).map((language) => ({
    name: `Browser-${language}`,
    module: {
      rules: [
        {
          test: /\.marko$/,
          loader: "@marko/webpack/loader",
        },
        // If using `style` blocks with Marko you must use an appropriate loader
        {
          test: /\.css$/,
          use: ["style-loader", "css-loader"],
        },
      ],
    },
    plugins: [new I18nPlugin(languages[language]), markoPlugin.browser],
  })),
];
```

With the above config you can render your top level Marko template server side with a `$global.buildName`, like so:

```javascript
template.render({ $global: { buildName: "Browser-de" } });
```

This will automatically send assets for the German language.
Of course in this case you'll want to conditionally send the appropriate assets given a users locale. This can be some simply, like so:

```javascript
template.render({ $global: { buildName: `Browser-${req.language}` } });
```

Note: If a bundle with the provided name does not exist an error will be thrown.

## Multiple copies of Marko

In some cases you may want to embed multiple isolated copies of Marko on the page. Since Marko relies on some `window` properties to initialize this can cause issues. For example, by default Marko will read the server rendered hydration code from `window.$components`. In Marko you can change these `window` properties by rendering with `{ $global: { runtimeId: "MY_MARKO_RUNTIME_ID" } }` as input on the server side.

This plugin exposes a `runtimeId` option produces output that automatically sets `$global.runtimeId` on the server side and initializes properly in the browser.
The `runtimeId` will default to the [`uniqueName` option](https://webpack.js.org/configuration/output/#outputuniquename) from the server compiler in the webpack config.

```js
import MarkoPlugin from "@marko/webpack/plugin";

const markoPlugin = new MarkoPlugin({
  runtimeId: "MY_MARKO_RUNTIME_ID", // default to webpack `output.uniqueName` option.
});
```

## Dynamic public paths

When using the plugin, the server links each page's assets under its runtime [`__webpack_public_path__`](https://webpack.js.org/guides/public-path/#on-the-fly), and a browser build left on webpack's default `output.publicPath` of `"auto"` loads the rest from where those scripts are.
This means that you only need to setup the dynamic public path on the server side.

# Upgrading from version 10

- **Update Node and webpack.** This version works with Node 22.12 and webpack 5.61, or later. It no longer works with webpack 4.
- **Update Marko and its compiler together.** Use Marko 5.44 or 6.6, or later, with `@marko/compiler` 5.46 or later.
- **Import only `@marko/webpack/plugin` and `@marko/webpack/loader`.** The package is now ES modules, and nothing else in it can be imported. `require("@marko/webpack/plugin").default` still works.
- **Replace `babelConfig` with `babel-loader`.** The loader's option now fails the build. See [Babel](#babel).
- **Remove `hydrateIncludeImports`.** It fails the build too. Styles, images, fonts and media are always [kept](#client-assets).
- **Use `"server"` for the loader's `target` option** if it was `"atom"` or `"electron"`. webpack 5 has no such targets, and they now compile templates for the browser.
- **Keep templates and tags on disk.** Marko's compiler no longer looks for them through webpack's `inputFileSystem`, so it does not find ones that only exist there.
- **Check builds that share a plugin.** They need the same webpack `context` and mode, and can have only one server among them. Otherwise the build fails and says why.

## Code of Conduct

This project adheres to the [eBay Code of Conduct](./.github/CODE_OF_CONDUCT.md). By participating in this project you agree to abide by its terms.
