// The pictures of the pieces as the build draws them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "esbuild";
// @ts-expect-error a script without types
import { pieces } from "../scripts/pieces.mjs";

test("the pieces have softer colors than the pictures they are made from", async () => {
  const out = await build({
    stdin: {
      contents: `import muted from "../assets/pieces/ivory/bN.png?muted";
        export { muted };`,
      resolveDir: import.meta.dirname,
      sourcefile: join(import.meta.dirname, "in.ts"),
    },
    bundle: true,
    write: false,
    format: "cjs",
    plugins: [pieces],
  });
  const text = out.outputFiles[0].text,
    m = { exports: {} as Record<string, string> };
  new Function("module", "exports", text)(m, m.exports);
  const { muted } = m.exports,
    original = readFileSync(
      join(import.meta.dirname, "../assets/pieces/ivory/bN.png"),
    ).toString("base64");
  assert.match(muted, /^data:image\/png;base64,/);
  assert.notEqual(muted, "data:image/png;base64," + original);
  // The built app goes to other people and must not name a folder of this PC.
  assert.ok(!text.includes(process.cwd()));
  assert.ok(!text.includes(process.cwd().replaceAll("\\", "/")));
  assert.ok(!text.includes(JSON.stringify(process.cwd()).slice(1, -1)));
});
