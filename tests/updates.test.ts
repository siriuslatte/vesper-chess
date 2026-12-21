import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Updates, newer, sha } from "../src/updates";
function setup() {
  const root = mkdtempSync(join(tmpdir(), "vesper-up-")),
    folder = join(root, "channel"),
    home = join(root, "home");
  function publish(version: string, shell = "s1", damage = false) {
    const dist = join(folder, version, "dist");
    mkdirSync(dist, { recursive: true });
    writeFileSync(join(dist, "main.cjs"), "// " + version);
    const files = { "dist/main.cjs": sha(join(dist, "main.cjs")) };
    if (damage) writeFileSync(join(dist, "main.cjs"), "oops");
    writeFileSync(
      join(folder, "latest.json"),
      JSON.stringify({ version, notes: "n" + version, shell, files }),
    );
  }
  const open = (bundled = "1.1.0") =>
    new Updates(home, bundled, { folder, shell: "s1" });
  return { publish, open, home, folder };
}
test("versions compare by number", () => {
  assert.ok(newer("1.10.0", "1.9.9"));
  assert.ok(!newer("1.1.0", "1.1.0"));
  assert.ok(!newer("1.0.9", "1.1.0"));
});
test("an update installs, is confirmed once and survives restarts", () => {
  const { publish, open } = setup();
  assert.equal(open().pull("1.1.0"), undefined);
  publish("1.1.1");
  assert.equal(open().pull("1.1.0"), "1.1.1");
  assert.equal(open().pick()?.version, "1.1.1");
  assert.ok(open().onTrial("1.1.1"));
  assert.equal(open().confirm("1.1.1"), "n1.1.1");
  assert.equal(open().confirm("1.1.1"), undefined);
  for (let i = 0; i < 5; i++) assert.equal(open().pick()?.version, "1.1.1");
  // A newer full install takes over.
  assert.equal(open("1.2.0").pick(), undefined);
});
test("a version that never starts falls back to the last good one", () => {
  const { publish, open } = setup();
  publish("1.1.1");
  open().pull("1.1.0");
  open().pick();
  open().confirm("1.1.1");
  publish("1.1.2");
  open().pull("1.1.1");
  assert.equal(open().pick()?.version, "1.1.2");
  assert.equal(open().pick()?.version, "1.1.2");
  assert.equal(open().pick()?.version, "1.1.1");
  assert.equal(open().pull("1.1.1"), undefined);
  publish("1.1.3");
  assert.equal(open().pull("1.1.1"), "1.1.3");
});
test("damaged, mismatched, altered and escaping updates are refused", () => {
  const { publish, open, home, folder } = setup();
  publish("1.1.1", "s1", true);
  assert.throws(() => open().pull("1.1.0"), /Damaged/);
  assert.equal(open().pick(), undefined);
  publish("1.1.2", "other engines");
  assert.equal(open().pull("1.1.0"), undefined);
  publish("1.1.3");
  open().pull("1.1.0");
  writeFileSync(join(home, "updates/1.1.3/dist/main.cjs"), "changed");
  assert.equal(open().pick(), undefined);
  writeFileSync(
    join(folder, "latest.json"),
    JSON.stringify({
      version: "1.1.4",
      notes: "",
      shell: "s1",
      files: { "dist/main.cjs": "x", "../../evil.txt": "x" },
    }),
  );
  assert.throws(() => open().pull("1.1.0"), /Invalid/);
  assert.ok(!existsSync(join(home, "evil.txt")));
});
