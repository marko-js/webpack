import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";

import { expect } from "expect";

import build from "./util/build.ts";

const fixturesDir = path.join(import.meta.dirname, "fixtures");

for (const name of fs.readdirSync(fixturesDir)) {
  if (name === "package.json") continue;
  it(name, async () => {
    const fixtureDir = path.join(fixturesDir, name);
    const snapshotDir = path.join(fixtureDir, "__snapshots__");
    const configFile = path.join(fixtureDir, "webpack.config.mts");
    const config = await import(pathToFileURL(configFile).href);
    const actual = await build(config.default);

    if (process.env.UPDATE_EXPECTATIONS) {
      fs.rmSync(snapshotDir, { recursive: true, force: true });
      fs.mkdirSync(snapshotDir);
      for (const file in actual) {
        fs.writeFileSync(path.join(snapshotDir, file), actual[file]);
      }
    }

    const expected: typeof actual = {};
    for (const file of fs.readdirSync(snapshotDir)) {
      expected[file] = fs.readFileSync(path.join(snapshotDir, file), "utf8");
    }
    expect(actual).toEqual(expected);
  });
}
