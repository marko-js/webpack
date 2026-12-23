import path from "path";

import webpack from "webpack";

import MarkoPlugin from "../../../plugin/index.ts";

const markoPlugin = new MarkoPlugin();
const publicPath = "/assets";

export default [
  {
    name: "server",
    target: "async-node",
    entry: path.join(import.meta.dirname, "server.js"),
    output: { publicPath },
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
    output: { publicPath },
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
