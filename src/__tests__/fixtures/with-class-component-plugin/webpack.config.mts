import path from "path";

import ExtractCSSPlugin from "mini-css-extract-plugin";
import webpack from "webpack";

import MarkoPlugin from "../../../plugin/index.ts";

const markoPlugin = new MarkoPlugin();

export default [
  {
    name: "server",
    target: "async-node",
    entry: path.join(import.meta.dirname, "server.js"),
    module: {
      rules: [
        {
          test: /\.marko$/,
          loader: "@marko/webpack/loader",
        },
      ],
    },
    plugins: [
      new webpack.DefinePlugin({
        "process.env.BUNDLE": true,
      }),
      markoPlugin.server,
    ],
  },
  {
    name: "browser",
    target: "web",
    module: {
      rules: [
        {
          test: /\.marko$/,
          loader: "@marko/webpack/loader",
        },
        {
          test: /\.css$/,
          use: [ExtractCSSPlugin.loader, "css-loader"],
        },
      ],
    },
    plugins: [
      new ExtractCSSPlugin({
        filename: `[name].css`,
        ignoreOrder: true,
      }),
      markoPlugin.browser,
    ],
  },
];
