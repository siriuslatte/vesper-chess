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
    define: { "process.env.NODE_ENV": '"production"' },
  });
}
cpSync("src/index.html", "dist/index.html");
