// Tests the current code and publishes it to every installed copy on this PC.
// npm run ship -- "What changed, in a few words" [--minor]
// With --tested it publishes the version in package.json without testing it
// here, and only if GitHub has tested this very commit.

import { execSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { filesOf, manifestOf, parts } from "./bundle.mjs";
import { shell } from "./shell.mjs";
const notes = process.argv
  .slice(2)
  .filter((a) => !a.startsWith("--"))
  .join(" ");
if (!notes) throw Error('Describe the change: npm run ship -- "What changed"');
const channel = process.env.VESPER_CHANNEL || "release/updates";
const before = readFileSync("package.json", "utf8"),
  old = JSON.parse(before).version;
const latest = join(channel, "latest.json");
const published = existsSync(latest)
  ? JSON.parse(readFileSync(latest, "utf8")).version
  : old;
const part = (v) => v.split(".").map(Number);
const order = (a, b) => {
  const [x, y] = [part(a), part(b)];
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};
const [major, minor, patch] = part(order(old, published) > 0 ? old : published);
// A release with new rooms or features starts a new middle number.
const tested = process.argv.includes("--tested");
const version = tested
  ? old
  : process.argv.includes("--minor")
    ? [major, minor + 1, 0].join(".")
    : [major, minor, patch + 1].join(".");
if (tested) {
  const ask = (c) => execSync(c, { windowsHide: true }).toString().trim();
  if (order(old, published) <= 0)
    throw Error("Version " + old + " is out already. Raise it first.");
  if (ask("git status --porcelain --untracked-files=normal"))
    throw Error("There are changes that GitHub has not tested.");
  const { check_runs: runs } = JSON.parse(
    ask(
      "gh api repos/{owner}/{repo}/commits/" +
        ask("git rev-parse HEAD") +
        "/check-runs",
    ),
  );
  if (
    !runs.some((x) => x.name === "Test and build" && x.conclusion === "success")
  )
    throw Error("GitHub has not passed this commit.");
}
const installed = "release/Vesper-Bots/resources/app/update.json";
const id = shell();
if (
  existsSync(installed) &&
  JSON.parse(readFileSync(installed, "utf8")).shell !== id
)
  throw Error(
    "Electron or an engine changed. Run npm run installer and install the new MSI instead.",
  );
const run = (c) => execSync(c, { stdio: "inherit", windowsHide: true });
try {
  writeFileSync("package.json", before.replace(`"${old}"`, `"${version}"`));
  if (!tested) {
    run("npm.cmd run check");
    run("npm.cmd test");
  }
  run("npm.cmd run build");
  if (!tested && !process.argv.includes("--quick")) {
    run("node scripts/smoke.mjs");
    run("node scripts/bot-smoke.mjs");
    run("node scripts/trainer-smoke.mjs");
    run("node scripts/train-smoke.mjs");
    run("node scripts/account-smoke.mjs");
    run("node scripts/feature-smoke.mjs");
  }
} catch (e) {
  writeFileSync("package.json", before);
  throw e;
}
const to = join(channel, version);
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const d of parts) cpSync(d, join(to, d), { recursive: true });
// Installed copies act on this file, so it appears last and all at once.
writeFileSync(
  latest + ".tmp",
  manifestOf(filesOf(to), { version, notes, shell: id }),
);
renameSync(latest + ".tmp", latest);
const keep = readdirSync(channel)
  .filter((d) => /^\d+\.\d+\.\d+$/.test(d))
  .sort(order)
  .slice(-5);
for (const d of readdirSync(channel))
  if (/^\d+\.\d+\.\d+$/.test(d) && !keep.includes(d))
    rmSync(join(channel, d), { recursive: true });
console.log("Published Vesper " + version + " · " + notes);
