// Finds the opening positions that strong players reach often, from the games
// collect-lichess.py keeps (CC0), and writes them to assets/theory.json.
// tsx scripts/learn-theory.ts games.tsv [more.tsv …]
import { createReadStream, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { makeFen } from "chessops/fen";
import { parseSan } from "chessops/san";
import { INITIAL_FEN, position } from "../src/game";
import type { Tree } from "../src/theory";
// Both numbers were chosen by the book moves of 1,005 public Chess.com reviews.
const RATING = 2000,
  TIMES = 30,
  PLIES = 26;
type Node = { n: number; next: Map<string, Node> };
const node = (): Node => ({ n: 0, next: new Map() }),
  root = node();
let games = 0;
for (const file of process.argv.slice(2))
  for await (const line of createInterface({
    input: createReadStream(file),
  })) {
    const t = line.split("\t", 9);
    if (Math.min(+t[2], +t[3]) < RATING || !t[8]) continue;
    games++;
    let at = root;
    for (const san of t[8].split(" ", PLIES)) {
      let next = at.next.get(san);
      if (!next) at.next.set(san, (next = node()));
      next.n++;
      at = next;
    }
  }
const reached = new Map<string, number>(),
  start = position(INITIAL_FEN);
/** Calls back for every line that was played more than twice. */
function walk(
  at: Node,
  before: typeof start,
  visit: (epd: string, n: number, san: string) => unknown,
) {
  for (const [san, next] of [...at.next].sort((a, b) => b[1].n - a[1].n)) {
    const move = next.n > 2 && parseSan(before, san);
    if (!move) continue;
    const p = before.clone();
    p.play(move);
    const down = visit(makeFen(p.toSetup(), { epd: true }), next.n, san);
    if (down !== false) walk(next, p, visit);
  }
}
walk(root, start, (epd, n) => {
  reached.set(epd, (reached.get(epd) || 0) + n);
});
// Each position is written once, at the end of the way most games took to it.
const written = new Set<string>();
function tree(at: Node, before: typeof start): Tree {
  const out: Tree = {};
  for (const [san, next] of [...at.next].sort((a, b) => b[1].n - a[1].n)) {
    const move = next.n > 2 && parseSan(before, san);
    if (!move) continue;
    const p = before.clone();
    p.play(move);
    const epd = makeFen(p.toSetup(), { epd: true });
    if (reached.get(epd)! < TIMES || written.has(epd)) continue;
    written.add(epd);
    out[san] = tree(next, p);
  }
  return out;
}
const found = tree(root, start);
writeFileSync("assets/theory.json", JSON.stringify(found) + "\n");
console.log(games, "games,", written.size, "positions");
