import {
  cpSync,
  existsSync,
  renameSync,
  rmSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { rcedit } from "rcedit";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { parts, repository } from "./bundle.mjs";
import { shell } from "./shell.mjs";
import { logoOf, writeWindowsIcon } from "./generate-icon.mjs";
const require = createRequire(import.meta.url);
require("electron");
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
// --share makes a copy for someone else's computer. It gets its updates from
// the releases on GitHub instead of a folder of this one, and goes without
// the GPU engine, which only runs on some graphics cards and is most of the
// download.
const share = process.argv.includes("--share");
const edition = share
  ? "Vesper-Share"
  : process.argv.includes("--bots")
    ? "Vesper-Bots"
    : "Vesper";
const root = "release/" + edition + "/",
  resources = root + "resources/",
  app = resources + "app/",
  source = root + "Source/";
if (!existsSync("engines/sf/stockfish/stockfish-windows-x86-64-universal.exe"))
  throw Error("Run node scripts/setup.mjs --gpu first.");
// Nothing from an earlier copy may stay behind in one that is given away.
if (share) rmSync(root, { recursive: true, force: true });
cpSync("node_modules/electron/dist", root, {
  recursive: true,
  filter: (s) => !s.endsWith("default_app.asar"),
});
renameSync(root + "electron.exe", root + "Vesper.exe");
// The Windows icon is the logo of the app itself, in every size.
writeWindowsIcon(logoOf(), "dist/app.ico");
await rcedit(root + "Vesper.exe", {
  icon: "dist/app.ico",
  "version-string": {
    ProductName: "Vesper Chess",
    FileDescription: "Vesper Chess",
    OriginalFilename: "Vesper.exe",
  },
  "product-version": version,
  "file-version": version,
});
for (const d of parts) cpSync(d, app + d, { recursive: true });
// The installed app looks here for new versions of its code: in a folder of
// this computer, or in the releases of the repository it was built from. A
// copy for someone else never has the folder.
const channel = {
  folder: share ? undefined : resolve("release/updates"),
  repository: repository(),
  shell: shell({ share }),
};
if (channel.folder || channel.repository)
  writeFileSync(app + "update.json", JSON.stringify(channel));
for (const d of [
  "src",
  "scripts",
  "tests",
  "docs",
  "assets",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "LICENSE",
  "README.md",
  "NOTICES.md",
])
  cpSync(d, source + d, { recursive: true });
cpSync("node_modules/electron/dist/LICENSE", source + "licenses/electron.txt");
for (const d of ["LICENSE", "README.md", "NOTICES.md"]) cpSync(d, root + d);
for (const d of [
  "react",
  "react-dom",
  "scheduler",
  "chessops",
  "@badrap/result",
  "zod",
])
  cpSync(
    "node_modules/" + d + "/LICENSE" + (d === "chessops" ? ".txt" : ""),
    source + "licenses/" + d + ".txt",
  );
cpSync("node_modules/chessops/src", source + "chessops/src", {
  recursive: true,
});
cpSync("node_modules/chessops/package.json", source + "chessops/package.json");
for (const d of share ? ["sf"] : ["sf", "lc"])
  if (existsSync("engines/" + d))
    cpSync("engines/" + d, resources + "engines/" + d, { recursive: true });
if (!share && existsSync("engines/lc"))
  for (const d of ["lc0-source.zip", "lczero-common-source.zip"])
    cpSync("downloads/" + d, source + d);
console.log("Portable directory ready");
if (!process.argv.includes("--folder"))
  execFileSync(
    // The tar of Windows itself, which writes zip files in any shell.
    join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe"),
    [
      "-a",
      "-cf",
      "release/" + edition + "-Windows-x64.zip",
      "-C",
      "release",
      edition,
    ],
    { windowsHide: true },
  );
