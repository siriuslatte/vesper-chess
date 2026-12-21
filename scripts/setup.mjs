import { createHash } from "node:crypto";
import {
  existsSync,
  createReadStream,
  createWriteStream,
  mkdirSync,
  renameSync,
} from "node:fs";
import { pipeline } from "node:stream/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
// The tar that comes with Windows reads zip files. A shell such as Git Bash
// puts another tar first, which does not, so this one is called by its place.
const tar = join(
  process.env.SystemRoot || "C:\\Windows",
  "System32",
  "tar.exe",
);
mkdirSync("downloads", { recursive: true });
async function install(name, url, sha, extract = true) {
  const archive = "downloads/" + name + ".zip";
  console.log(name, url);
  const local = existsSync(archive);
  if (!local) {
    const r = await fetch(url);
    if (!r.ok) throw Error("HTTP " + r.status);
    await pipeline(r.body, createWriteStream(archive + ".part"));
  }
  const h = createHash("sha256");
  for await (const chunk of createReadStream(
    local ? archive : archive + ".part",
  ))
    h.update(chunk);
  if (h.digest("hex") !== sha) throw Error("SHA-256 mismatch for " + archive);
  if (!local) renameSync(archive + ".part", archive);
  if (extract) {
    mkdirSync("engines/" + name, { recursive: true });
    execFileSync(tar, ["-xf", archive, "-C", "engines/" + name], {
      windowsHide: true,
    });
  }
}
await install(
  "sf",
  "https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-windows-x86-64-universal.zip",
  "3c8bf1f9ea66a09350a40df4f632288285ac206d99f33ab5842c408fc30b48a7",
);
if (process.argv.includes("--gpu")) {
  await install(
    "lc",
    "https://github.com/LeelaChessZero/lc0/releases/download/v0.32.1/lc0-v0.32.1-windows-gpu-nvidia-cuda12.zip",
    "8d0ce17676eb15e303bea9e790742d31c94ce5d24107f6187adc58e820f6d2f7",
  );
  await install(
    "lc0-source",
    "https://codeload.github.com/LeelaChessZero/lc0/zip/v0.32.1",
    "10bc7bde0fa15d1f4a80615c3137a17d21701133605ce54a9cb23158d0f18bb3",
    false,
  );
  await install(
    "lczero-common-source",
    "https://codeload.github.com/LeelaChessZero/lczero-common/zip/b326b154221a6eb91977bdccf11d6f89e8547875",
    "20ac80dd10d5ec28632acb3ab268dbe3b0ce5ea171e4b23062edf9bea94df903",
    false,
  );
}
