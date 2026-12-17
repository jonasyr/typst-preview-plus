import { rmSync } from "node:fs";
import { build, context } from "esbuild";

rmSync("dist", { recursive: true, force: true });
const production = process.argv.includes("--production");
const watch = process.argv.includes("--watch");

const common = { bundle: true, sourcemap: !production, minify: production, logLevel: "info" };

const configs = [
  { entry: "src/extension.ts", outfile: "dist/extension.js", format: "cjs", platform: "node", external: ["vscode"] },
  { entry: "page/index.ts", outfile: "dist/page.js", format: "iife", platform: "browser" },
  { entry: "page/style.css", outfile: "dist/page.css" },
].map(({ entry, ...rest }) => ({ ...common, entryPoints: [entry], ...rest }));

if (watch) {
  for (const config of configs) {
    await (await context(config)).watch();
  }
} else {
  await Promise.all(configs.map((config) => build(config)));
}
