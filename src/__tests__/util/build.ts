import path from "path";
import { promisify } from "util";

import { createFsFromVolume, Volume } from "memfs";
import webpack from "webpack";

import { LOADER } from "../../shared/virtual-files.ts";

/** The files `config` writes, by name, with the name of their build if it has one. */
export default async function build(
  config: webpack.Configuration | webpack.Configuration[],
) {
  const compiler = webpack([config].flat().map(extendConfig));
  const volume = new Volume();
  compiler.outputFileSystem = createFsFromVolume(
    volume,
  ) as unknown as webpack.OutputFileSystem;
  const stats = (await promisify(compiler.run.bind(compiler))())!;

  if (stats.hasErrors()) {
    throw new Error(stats.toString({ all: false, errors: true }));
  }

  const files: Record<string, string> = {};
  for (const { compilation } of stats.stats) {
    const prefix = compilation.name ? `${compilation.name}--` : "";
    for (const asset in compilation.assets) {
      files[prefix + asset] = volume.readFileSync(
        path.join(compilation.outputOptions.path!, asset),
        "utf8",
      ) as string;
    }
  }
  return files;
}

function extendConfig(config: webpack.Configuration): webpack.Configuration {
  return {
    // Its output is more readable, without source maps unless a test wants them.
    mode: "development",
    devtool: false,
    ...config,
    optimization: { sideEffects: true, ...config.optimization },
    resolveLoader: { alias: { "@marko/webpack/loader": LOADER } },
    // excludes node_modules
    externals: [
      ({ request }, callback) => {
        if (/^[^./!]/.test(request!)) {
          return callback(undefined, `commonjs2 ${request}`);
        }
        callback();
      },
    ],
  };
}
