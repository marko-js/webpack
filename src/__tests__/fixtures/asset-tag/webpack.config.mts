import path from "path";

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
    entry: {
      other: path.join(import.meta.dirname, "other.js"),
    },
    module: {
      rules: [
        {
          test: /\.marko$/,
          loader: "@marko/webpack/loader",
        },
      ],
    },
    plugins: [markoPlugin.browser],
  },
];
