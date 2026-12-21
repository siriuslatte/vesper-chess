// Reads one Lichess database month (CC0) and writes two small summaries:
// assets/replies.json, how often each opening move is really played, and
// .tmp/lichess/positions.json, sampled decisions of players at each rating.
// tsx scripts/learn-games.ts .tmp/lichess/2014-01.pgn.zst
import { writeFileSync } from "node:fs";
import { Chess } from "chessops/chess";
import { makeFen } from "chessops/fen";
import { parseSan } from "chessops/san";
import { uci } from "../src/game";
import { lines } from "./lichess";
const file = process.argv[2];
const PLIES = 24;
type Move = { n: number; score: number };
const tree = new Map<string, Map<string, Move>>();
export const bands = [
  1050, 1200, 1350, 1500, 1650, 1800, 1950, 2100, 2250, 2400,
];
const quota = 3500;
// Rough number of eligible decisions per band, refined while reading.
const sample: { fen: string; move: string; last: string; elo: number }[][] =
  bands.map(() => []);
const seen = bands.map(() => 0);
let tags: Record<string, string> = {};
let games = 0,
  openingGames = 0;
let seed = 7;
const random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
for await (const line of lines(file)) {
  if (line.startsWith("[")) {
    const cut = line.indexOf(" ");
    tags[line.slice(1, cut)] = line.slice(cut + 2, -2);
    continue;
  }
  if (!line.startsWith("1.")) continue;
  const t = tags;
  tags = {};
  const w = Number(t.WhiteElo),
    b = Number(t.BlackElo);
  if (!w || !b || Math.abs(w - b) > 250) continue;
  if (!/Blitz|Classical/.test(t.Event)) continue;
  games++;
  const study = w + b >= 3300;
  // Reading whole games is slow, so take only some where data is plentiful.
  const near = (elo: number) =>
    bands.findIndex((c) => Math.abs(c - elo) <= (c >= 2250 ? 80 : 50));
  const bandW = near(w),
    bandB = near(b);
  const rare = (i: number) => i === 0 || i >= 7;
  const deep =
    (bandW >= 0 && (rare(bandW) || random() < 0.12)) ||
    (bandB >= 0 && (rare(bandB) || random() < 0.12));
  if (!study && !deep) continue;
  const sans = line
    .replace(/\{[^}]*\}/g, "")
    .replace(/\d+\.+/g, "")
    .replace(/[?!]/g, "")
    .trim()
    .split(/\s+/);
  const result = sans.pop()!;
  const score = result === "1-0" ? 1 : result === "0-1" ? 0 : 0.5;
  const p = Chess.default();
  if (study) openingGames++;
  let last = "";
  for (const [i, san] of sans.entries()) {
    if (i >= PLIES && !deep) break;
    const m = parseSan(p, san);
    if (!m) break;
    const name = uci(p, m);
    if (study && i < PLIES) {
      const key = makeFen(p.toSetup(), { epd: true });
      let node = tree.get(key);
      if (!node) tree.set(key, (node = new Map()));
      const e = node.get(san.replace(/[+#]/, "")) || { n: 0, score: 0 };
      e.n++;
      e.score += p.turn === "white" ? score : 1 - score;
      node.set(san.replace(/[+#]/, ""), e);
    }
    const k = p.turn === "white" ? bandW : bandB;
    // Skip memorized openings and time scrambles at the very end.
    if (deep && k >= 0 && i >= 10 && i < sans.length - 6 && random() < 0.15) {
      const row = {
        fen: makeFen(p.toSetup()),
        move: name,
        last,
        elo: p.turn === "white" ? w : b,
      };
      seen[k]++;
      if (sample[k].length < quota) sample[k].push(row);
      else {
        const at = Math.floor(random() * seen[k]);
        if (at < quota) sample[k][at] = row;
      }
    }
    p.play(m);
    last = name;
  }
  // Forget rare positions now and then to keep memory in check.
  if (study && openingGames % 60000 === 0)
    for (const [key, node] of tree) {
      let n = 0;
      for (const e of node.values()) n += e.n;
      if (n < 2 + openingGames / 60000) tree.delete(key);
    }
}
const out: Record<string, [string, number, number][]> = {};
for (const [key, node] of tree) {
  const total = [...node.values()].reduce((s, e) => s + e.n, 0);
  if (total < 40) continue;
  out[key] = [...node]
    .filter(([, e]) => e.n >= Math.max(3, total * 0.015))
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 8)
    .map(([san, e]) => [san, e.n, Math.round((100 * e.score) / e.n)]);
}
const text = JSON.stringify(out);
writeFileSync("assets/replies.json", text);
writeFileSync(
  ".tmp/lichess/positions.json",
  JSON.stringify(bands.map((elo, i) => ({ elo, rows: sample[i] }))),
);
console.log(
  games,
  "games,",
  openingGames,
  "for openings,",
  Object.keys(out).length,
  "positions,",
  (text.length / 1e6).toFixed(1) + " MB",
  seen,
  sample.map((s) => s.length),
);
