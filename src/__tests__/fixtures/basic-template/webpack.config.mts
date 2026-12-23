import path from "path";

export default {
  entry: path.join(import.meta.dirname, "test.marko"),
  module: {
    rules: [
      {
        test: /\.marko$/,
        loader: "@marko/webpack/loader",
      },
    ],
  },
};
