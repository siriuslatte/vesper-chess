// Writes the scored games the way train-accuracy.py reads them: what
// src/accuracy.ts tells its network about every move, made by that very code.
// tsx scripts/pack-accuracy.ts <folder> <scored.jsonl> [more.jsonl]
import { mkdirSync, writeFileSync } from "node:fs";
import { facts } from "../src/accuracy";
import { choices, fold, sides } from "./calibration";
const [to, ...files] = process.argv.slice(2),
  parts: number[] = [],
  rows: number[][] = [],
  sample: unknown[] = [],
  games = new Map<string, number>();
for (const d of sides(files)) {
  const own = choices(d);
  if (own.length < 5) continue;
  if (!games.has(d.game)) games.set(d.game, games.size);
  rows.push([
    own.length,
    fold(d.group),
    d.accuracy,
    d.nodes,
    games.get(d.game)!,
    d.moves[0].ply % 2,
    +(own[0].found === undefined),
    d.rating,
  ]);
  for (const m of own) for (const x of facts(m)) parts.push(x);
  // One player in a few hundred goes to the test, see train-accuracy.py.
  if (rows.length % 700 === 1) sample.push([rows.length - 1, d.moves]);
}
mkdirSync(to, { recursive: true });
writeFileSync(to + "/moves.bin", new Float32Array(parts));
writeFileSync(to + "/players.json", JSON.stringify(rows));
writeFileSync(to + "/sample.json", JSON.stringify(sample));
console.log(rows.length, "players of", games.size, "games");
