// The pictures of the pieces as the build draws them.
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "esbuild";
// @ts-expect-error a script without types
import { pieces } from "../scripts/pieces.mjs";

test("a piece on a board has a shadow and one beside it has none", async () => {
  const out = await build({
    stdin: {
      contents: `import muted from "../assets/pieces/ivory/bN.png?muted";
        import raised from "../assets/pieces/ivory/bN.png?raised";
        export { muted, raised };`,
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
  const { muted, raised } = m.exports;
  assert.match(muted, /^data:image\/png;base64,/);
  assert.match(raised, /^data:image\/png;base64,/);
  assert.notEqual(muted, raised);
  // The built app goes to other people and must not name a folder of this PC.
  assert.ok(!text.includes(process.cwd()));
  assert.ok(!text.includes(process.cwd().replaceAll("\\", "/")));
  assert.ok(!text.includes(JSON.stringify(process.cwd()).slice(1, -1)));
});
