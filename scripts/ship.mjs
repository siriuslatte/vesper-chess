// Tests the current code and publishes it to every installed copy on this PC.
// npm run ship -- "What changed, in a few words" [--minor]
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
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
const version = process.argv.includes("--minor")
  ? [major, minor + 1, 0].join(".")
  : [major, minor, patch + 1].join(".");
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
  run("npm.cmd run check");
  run("npm.cmd test");
  run("npm.cmd run build");
  if (!process.argv.includes("--quick")) {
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
for (const d of ["dist", "assets", "package.json"])
  cpSync(d, join(to, d), { recursive: true });
const files = {};
for (const e of readdirSync(to, { recursive: true, withFileTypes: true }))
  if (e.isFile()) {
    const full = join(e.parentPath, e.name);
    files[full.slice(join(to).length + 1).replaceAll("\\", "/")] = createHash(
      "sha256",
    )
      .update(readFileSync(full))
      .digest("hex");
  }
// Installed copies act on this file, so it appears last and all at once.
writeFileSync(
  latest + ".tmp",
  JSON.stringify({ version, notes, shell: id, files }, null, 2),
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
