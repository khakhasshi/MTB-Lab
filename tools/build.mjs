import { build } from "esbuild";
import fs from "node:fs";
fs.rmSync("dist", { recursive: true, force: true });
fs.cpSync("public", "dist", { recursive: true });
await build({
  entryPoints: ["src/app.js"],
  format: "esm",
  bundle: true,
  minify: true,
  outfile: "dist/app.js",
  target: "es2022",
  legalComments: "eof",
});
