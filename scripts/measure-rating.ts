// How much does one game say about the rating of the player? Compares the
// game rating with the real rating of players in games that Chess.com has
// reviewed. Run collect-accuracy.mjs and measure-accuracy.ts first.
// tsx scripts/measure-rating.ts scored.json [more.json]
import { readFileSync } from "node:fs";
import table from "../src/accuracy.json";
import {
  MIDDLE,
  shares,
  total,
  usualAt,
  weight,
  type Judged,
} from "../src/accuracy";
import { legal } from "../src/game";
import { walk } from "../src/training";
type Side = { x: number; n: number; rating: number; other: number };
const data: Side[] = [];
for (const file of process.argv.slice(2))
  for (const g of JSON.parse(readFileSync(file, "utf8"))) {
    if (g.scores.includes(null)) continue;
    const { history } = walk(g.moves.split(" "));
    // Scores are from the side to move. [0] is checkmate on the board.
    const flat = g.scores.map((s: number | [number]) =>
      Array.isArray(s)
        ? s[0]
          ? Math.sign(s[0]) * (30000 - Math.min(99, Math.abs(s[0])))
          : -30000
        : Math.max(-9999, Math.min(9999, s)),
    );
    for (const side of [0, 1]) {
      const moves: Judged[] = [];
      for (let i = side; i + 1 < flat.length; i += 2)
        moves.push({
          before: flat[i],
          after: -flat[i + 1],
          ply: i,
          forced: legal(history[i]).length === 1,
        });
      const n = moves.filter((m) => !m.forced).length;
      if (n >= 5)
        data.push({
          x: total(shares(moves), table.points),
          n,
          rating: g.rating[side],
          other: g.rating[1 - side],
        });
    }
  }
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const middle = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
const off = (f: (d: Side) => number, of = data) =>
  mean(of.map((d) => Math.abs(f(d) - d.rating))).toFixed(0);
const shown = (d: Side, from: number) =>
  from + weight(d.n) * (usualAt(d.x) - from);
console.log(
  data.length + " players, rated " + middle(data.map((d) => d.rating)),
  "in the middle",
);
console.log(
  "\nAccuracy  Players  Their real rating  From accuracy alone  Shown to a stranger",
);
for (const [lo, hi] of [
  [0, 50],
  [50, 60],
  [60, 70],
  [70, 80],
  [80, 85],
  [85, 90],
  [90, 95],
  [95, 101],
]) {
  const s = data.filter((d) => d.x >= lo && d.x < hi);
  if (s.length)
    console.log(
      (lo + "–" + Math.min(100, hi)).padEnd(9),
      String(s.length).padStart(7),
      mean(s.map((d) => d.rating))
        .toFixed(0)
        .padStart(18),
      mean(s.map((d) => usualAt(d.x)))
        .toFixed(0)
        .padStart(20),
      mean(s.map((d) => shown(d, MIDDLE)))
        .toFixed(0)
        .padStart(20),
    );
}
// The share that fits best, by the length of the game.
console.log("\nMoves    Players  Best share  Share used");
for (const [lo, hi] of [
  [5, 15],
  [15, 25],
  [25, 35],
  [35, 50],
  [50, 500],
]) {
  const s = data.filter((d) => d.n >= lo && d.n < hi),
    from = middle(data.map((d) => d.rating)),
    u = s.map((d) => usualAt(d.x) - from),
    v = s.map((d) => d.rating - from);
  console.log(
    (lo + "–" + (hi > 99 ? "" : hi)).padEnd(8),
    String(s.length).padStart(7),
    (mean(u.map((a, i) => a * v[i])) / mean(u.map((a) => a * a)))
      .toFixed(2)
      .padStart(11),
    weight(mean(s.map((d) => d.n)))
      .toFixed(2)
      .padStart(11),
  );
}
console.log("\nAverage distance from the real rating");
console.log(
  "from accuracy alone                 ",
  off((d) => usualAt(d.x)),
);
console.log(
  "shown to a stranger                 ",
  off((d) => shown(d, MIDDLE)),
);
console.log(
  "shown, starting at the opponent     ",
  off((d) => shown(d, d.other)),
);
// A player's game rating starts at their own rating, so how far it moves
// from there is the thing to look at: by accuracy, for players near 500.
const low = data.filter((d) => d.rating >= 350 && d.rating < 650);
console.log(
  "\nPlayers rated 350 to 650: what a game shows them, by its accuracy",
);
for (const [lo, hi] of [
  [0, 60],
  [60, 70],
  [70, 80],
  [80, 90],
  [90, 101],
]) {
  const s = low.filter((d) => d.x >= lo && d.x < hi);
  if (s.length)
    console.log(
      (lo + "–" + Math.min(100, hi)).padEnd(9),
      String(s.length).padStart(5),
      mean(s.map((d) => shown(d, d.rating)))
        .toFixed(0)
        .padStart(6),
      "  before:",
      mean(s.map((d) => usualAt(d.x)))
        .toFixed(0)
        .padStart(5),
    );
}
