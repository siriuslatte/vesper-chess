// Identifies the large installed parts that a small code update cannot change:
// Electron and the engines. An update only applies when these still match.
// A copy for someone else has no GPU engine, so it counts without one, even
// when the PC that builds it has one. GitHub builds the same copy without.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
export function shell({ share = false } = {}) {
  const h = createHash("sha256");
  h.update(
    JSON.parse(readFileSync("node_modules/electron/package.json", "utf8"))
      .version,
  );
  for (const f of [
    "engines/sf/stockfish/stockfish-windows-x86-64-universal.exe",
    ...(share ? [] : ["engines/lc/lc0.exe", "engines/lc/791556.pb.gz"]),
  ])
    if (existsSync(f)) h.update(readFileSync(f));
  return h.digest("hex").slice(0, 24);
}
