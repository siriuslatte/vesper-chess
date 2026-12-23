// The two files of a release that installed copies update themselves from: a
// list of the app's files with their hashes, and one archive with the files.
// node scripts/bundle.mjs ["What changed"] [copy] [output folder]
// It reads the packaged copy that was just made with package.mjs --share, so
// the release and its installer hold the same code.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { BUNDLE, MANIFEST, pack } from "../src/bundle.ts";
/** What an update replaces. Electron and the engines stay installed. */
export const parts = ["dist", "assets", "package.json"];
/** Those files of an app folder by their names inside it, in a fixed order. */
export function filesOf(folder) {
  const names = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) =>
      join(e.parentPath, e.name)
        .slice(join(folder, "x").length - 1)
        .replaceAll("\\", "/"),
    )
    .filter((name) => parts.includes(name.split("/")[0]))
    .sort();
  return new Map(names.map((n) => [n, readFileSync(join(folder, n))]));
}
/** What a release says about itself. src/updates.ts reads it. */
export function manifestOf(files, { version, notes, shell }) {
  const hashes = Object.fromEntries(
    [...files].map(([name, data]) => [
      name,
      createHash("sha256").update(data).digest("hex"),
    ]),
  );
  return JSON.stringify({ version, notes, shell, files: hashes }, null, 2);
}
const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", windowsHide: true }).trim();
/** "owner/name" of an address on GitHub, without anything else it may hold. */
export const nameOf = (address = "") =>
  address.match(
    /(?:^|[/@.])github\.com[:/]+([A-Za-z0-9-]+\/[\w.-]+?)(?:\.git)?\/?$/,
  )?.[1];
/** The repository this code is from, whose releases its copies follow. */
export function repository(env = process.env) {
  if (env.GITHUB_REPOSITORY) return env.GITHUB_REPOSITORY;
  try {
    return nameOf(git("remote", "get-url", "origin"));
  } catch {}
}
/** One short line about a change, from the message of its merge commit. */
export function notesOf(message) {
  const [subject = "", ...rest] = message
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  // GitHub puts the title of a pull request under a line of its own.
  const title = /^Merge (pull request|branch|[0-9a-f]{7,})/.test(subject)
    ? rest.find((l) => !/^[\w-]+: .*@/.test(l)) || "A new version"
    : subject;
  const line = title.replace(/\s*\(#\d+\)$/, "").replace(/\.$/, "");
  return line.length > 100
    ? line.slice(0, 99).replace(/\s+\S*$/, "") + "…"
    : line;
}
export function bundle(copy, to, about) {
  const files = filesOf(copy);
  if (!files.has("dist/main.cjs")) throw Error("No app in " + copy);
  mkdirSync(to, { recursive: true });
  writeFileSync(join(to, MANIFEST), manifestOf(files, about));
  writeFileSync(join(to, BUNDLE), pack(files));
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [
    notes = notesOf(git("log", "-1", "--format=%B")),
    copy = "release/Vesper-Share/resources/app",
    to = "release/share",
  ] = process.argv.slice(2);
  const read = (name) => JSON.parse(readFileSync(join(copy, name), "utf8"));
  const { version } = read("package.json");
  // The copy says which Electron and engines it was packaged with.
  bundle(copy, to, { version, notes, shell: read("update.json").shell });
  console.log("Update files of " + version + " · " + notes);
}
