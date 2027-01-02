import { build } from "esbuild";
import { cpSync } from "node:fs";
import { pieces } from "./pieces.mjs";
for (const entry of ["boot", "main", "preload", "ui"]) {
  const web = entry === "ui";
  await build({
    entryPoints: ["src/" + entry + (web ? ".tsx" : ".ts")],
    outfile: "dist/" + entry + (web ? ".js" : ".cjs"),
    bundle: true,
    platform: web ? "browser" : "node",
    external: ["electron"],
    target: "es2023",
    plugins: [pieces],
    // The letters go beside the style sheet.
    loader: { ".woff2": "file" },
    assetNames: "[name]",
    define: { "process.env.NODE_ENV": '"production"' },
  });
}
cpSync("src/index.html", "dist/index.html");
// The license of the letters goes wherever they go.
cpSync(
  "node_modules/@fontsource-variable/special-gothic/LICENSE",
  "dist/special-gothic-license.txt",
);
