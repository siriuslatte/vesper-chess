import test from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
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
  const open = (bundled = "1.1.0", shell = "s1") =>
    new Updates(home, bundled, { folder, shell });
  /** Brings these versions in one after the other, each one works. */
  function live(...versions: string[]) {
    let running = "1.1.0";
    for (const v of versions) {
      publish(v);
      open().pull(running);
      assert.equal(open().pick()?.version, v);
      assert.equal(open().confirm(v), "n" + v);
      running = v;
    }
  }
  const file = (v: string) => join(home, "updates", v, "dist/main.cjs");
  const state = () =>
    JSON.parse(readFileSync(join(home, "updates/state.json"), "utf8"));
  return { publish, open, live, file, state, home, folder };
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
test("a version that did not start gets another chance when a person asks", () => {
  const { publish, open, live, state } = setup();
  live("1.1.1");
  publish("1.1.2");
  open().pull("1.1.1");
  open().reject("1.1.2");
  assert.equal(open().pull("1.1.1"), undefined);
  assert.equal(open().pull("1.1.1", true), "1.1.2");
  assert.deepEqual(state().bad, []);
  assert.ok(open().onTrial("1.1.2"));
  for (const v of ["1.1.2", "1.1.2", "1.1.1"])
    assert.equal(open().pick()?.version, v);
  assert.deepEqual(state().bad, ["1.1.2"]);
});
test("a folder that is gone is only an error for whoever asks", () => {
  const { open, live, folder } = setup();
  live("1.1.1");
  assert.equal(open().pull("1.1.1", true), undefined);
  renameSync(folder, folder + " moved");
  assert.equal(open().pull("1.1.1"), undefined);
  assert.throws(() => open().pull("1.1.1", true), /No versions/);
});
test("a damaged version gives way to the one before and comes back", () => {
  const { open, live, file, state } = setup();
  live("1.1.1", "1.1.2", "1.1.3");
  assert.ok(!existsSync(file("1.1.1")));
  writeFileSync(file("1.1.3"), Buffer.alloc(8));
  assert.equal(open().pick()?.version, "1.1.2");
  assert.deepEqual(state().bad, []);
  // Going back is not an update, and nothing is on trial.
  assert.equal(open().confirm("1.1.2"), undefined);
  assert.ok(!open().onTrial("1.1.2"));
  assert.equal(open().pull("1.1.2"), "1.1.3");
  assert.equal(open().pick()?.version, "1.1.3");
  assert.equal(open().confirm("1.1.3"), "n1.1.3");
  // Both damaged: the installed version, and still nothing is refused.
  for (const v of ["1.1.2", "1.1.3"]) writeFileSync(file(v), "");
  assert.equal(open().pick(), undefined);
  assert.deepEqual(state(), { tries: 0, bad: [] });
  assert.equal(open().pull("1.1.0"), "1.1.3");
});
test("a version that was replaced is no longer one to go back to", () => {
  const { publish, open, live, file, state } = setup();
  live("1.1.1", "1.1.2");
  // The folder goes back to 1.1.1, and this time it does not start.
  publish("1.1.1");
  assert.equal(open().pull("1.1.0"), "1.1.1");
  assert.equal(open().pick()?.version, "1.1.1");
  open().reject("1.1.1");
  assert.equal(open().pick()?.version, "1.1.2");
  writeFileSync(file("1.1.2"), "");
  assert.equal(open().pick(), undefined);
  assert.deepEqual(state(), { tries: 0, bad: ["1.1.1"] });
});
test("a new state that did not get its place still counts", () => {
  const { publish, open, live, state, home } = setup();
  live("1.1.1", "1.1.2");
  // The app ended, or a program held the file, just before the last step.
  const file = join(home, "updates/state.json");
  renameSync(file, file + ".tmp");
  assert.equal(open().pick()?.version, "1.1.2");
  publish("1.1.3");
  open().pull("1.1.2");
  assert.equal(state().good, "1.1.2");
  assert.ok(!existsSync(file + ".tmp"));
  // Half of a new state does not replace a whole one.
  writeFileSync(file + ".tmp", '{"act');
  assert.equal(open().pick()?.version, "1.1.3");
});
test("a file another program holds for a moment changes nothing", async () => {
  const { open, live, file, state } = setup();
  live("1.1.1", "1.1.2");
  const before = state(),
    held = file("1.1.2");
  // A folder in its place cannot be read either, until it is swapped back.
  renameSync(held, held + ".held");
  mkdirSync(held);
  const other = new Worker(
    `const { rmdirSync, renameSync } = require("node:fs"),
       { workerData: f, parentPort } = require("node:worker_threads");
     parentPort.postMessage("");
     setTimeout(() => {
       rmdirSync(f);
       renameSync(f + ".held", f);
     }, 400);`,
    { eval: true, workerData: held },
  );
  const done = once(other, "exit");
  await once(other, "message");
  assert.equal(open().pick()?.version, "1.1.2");
  assert.deepEqual(state(), before);
  await done;
});
test("other copies on the same PC leave the version of this one alone", () => {
  const { open, live, state, home } = setup();
  live("1.1.1", "1.1.2");
  const before = state();
  // Started from a clone, and a copy with other engines.
  assert.equal(new Updates(home, "1.1.0").pick(), undefined);
  assert.equal(open("1.1.0", "s2").pick(), undefined);
  assert.deepEqual(state(), before);
  assert.equal(open().pick()?.version, "1.1.2");
});
test("the same number for other engines is on trial like any new version", () => {
  const { publish, open, live } = setup();
  live("1.1.1", "1.1.2");
  publish("1.1.2", "s2");
  const other = () => open("1.1.0", "s2");
  assert.equal(other().pull("1.1.0"), "1.1.2");
  assert.equal(other().pick()?.version, "1.1.2");
  assert.ok(other().onTrial("1.1.2"));
  assert.equal(open().pick(), undefined);
  assert.ok(!open().refused("1.1.2"));
});
test("an old version in use does not keep a new one from being confirmed", () => {
  const { publish, open, live, file, state } = setup();
  live("1.1.1", "1.1.2");
  publish("1.1.3");
  open().pull("1.1.2");
  assert.equal(open().pick()?.version, "1.1.3");
  // Windows does not delete the folder a program works in.
  const here = process.cwd();
  process.chdir(join(file("1.1.1"), "../.."));
  try {
    assert.equal(open().confirm("1.1.3"), "n1.1.3");
  } finally {
    process.chdir(here);
  }
  assert.equal(state().good, "1.1.3");
  for (let i = 0; i < 3; i++) assert.equal(open().pick()?.version, "1.1.3");
  live("1.1.4");
  assert.ok(!existsSync(join(file("1.1.1"), "../..")), "cleared later");
});
test("copies up to 1.7.1 and this one read each other's state", () => {
  const { open, live, state, home } = setup();
  live("1.1.1", "1.1.2");
  const { before, ...known } = state();
  assert.equal(before, "1.1.1");
  assert.deepEqual(known, {
    active: "1.1.2",
    good: "1.1.2",
    announced: "1.1.2",
    tries: 0,
    bad: [],
  });
  // As they wrote it, without the version before.
  const file = join(home, "updates/state.json");
  writeFileSync(file, JSON.stringify(known));
  assert.equal(open().pick()?.version, "1.1.2");
  open().reject("1.1.2");
  assert.deepEqual(state(), { tries: 0, bad: ["1.1.2"] });
  assert.equal(open().pick(), undefined);
  // A power cut can leave the file empty.
  writeFileSync(file, Buffer.alloc(20));
  assert.equal(open().pick(), undefined);
  assert.equal(open().pull("1.1.0"), "1.1.2");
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
