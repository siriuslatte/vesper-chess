// Learns the accuracy table from games that Chess.com has reviewed, and checks
// it on players it did not learn from. Writes src/accuracy.json.
// Run collect-accuracy.mjs and measure-accuracy.ts first.
// tsx scripts/fit-accuracy.ts scored.json [more.json] [--write]
import { readFileSync, writeFileSync } from "node:fs";
import { drops, shares, stands, total, type Judged } from "../src/accuracy";
import { legal } from "../src/game";
import { walk } from "../src/training";
type Side = {
  parts: number[];
  accuracy: number;
  rating: number;
  group: string;
};
const files = process.argv.slice(2).filter((a) => !a.startsWith("--")),
  data: Side[] = [];
for (const file of files)
  for (const [n, g] of JSON.parse(readFileSync(file, "utf8")).entries()) {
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
      data.push({
        parts: shares(moves),
        accuracy: g.accuracy[side],
        rating: g.rating[side],
        group: file + (g.group ?? n >> 1),
      });
    }
  }
const SMOOTH = 0.015,
  size = stands.length * drops.length,
  width = data[0].parts.length;
function solve(A: number[][], b: number[]) {
  const n = b.length,
    x = b.slice();
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const f = A[j][i] / A[i][i];
      if (!f) continue;
      for (let k = i; k < n; k++) A[j][k] -= f * A[i][k];
      x[j] -= f * x[i];
    }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) x[i] -= A[i][k] * x[k];
    x[i] /= A[i][i];
  }
  return x;
}
/** Least squares that keeps neighbors in the table alike. */
function learn(set: Side[]) {
  let points: number[] = [];
  for (const round of [0, 1]) {
    const A = Array.from({ length: width }, () => Array(width).fill(0)),
      c = Array(width).fill(0);
    for (const d of set) {
      const used = [...d.parts.keys()].filter((i) => d.parts[i]);
      // Reviews that fit nothing else count less the second time.
      const miss = round
          ? Math.abs(
              used.reduce((s, i) => s + d.parts[i] * points[i], 0) - d.accuracy,
            )
          : 0,
        q = miss < 6 ? 1 : 6 / miss;
      for (const i of used) {
        c[i] += q * d.parts[i] * d.accuracy;
        for (const j of used) A[i][j] += q * d.parts[i] * d.parts[j];
      }
    }
    const alike = (i: number, j: number, s: number) => {
      A[i][i] += s;
      A[j][j] += s;
      A[i][j] -= s;
      A[j][i] -= s;
    };
    for (let i = 0; i < size; i++) {
      A[i][i] += 1e-4;
      if (i >= drops.length) alike(i, i - drops.length, SMOOTH);
      if (i % drops.length) alike(i, i - 1, SMOOTH / 3);
    }
    for (let i = size; i < width; i++) A[i][i] += 0.01;
    points = solve(A, c);
  }
  // Giving away more never earns more.
  for (let r = 0; r < size; r += drops.length) {
    const blocks: [number, number][] = [];
    for (let i = 0; i < drops.length; i++) {
      blocks.push([points[r + i], 1]);
      while (blocks.length > 1 && blocks.at(-1)![0] > blocks.at(-2)![0]) {
        const [a, n] = blocks.pop()!,
          [b, m] = blocks.pop()!;
        blocks.push([(a * n + b * m) / (n + m), n + m]);
      }
    }
    blocks
      .flatMap(([v, n]) => Array(n).fill(v))
      .forEach((v, i) => (points[r + i] = v));
  }
  return points;
}
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const fold = (s: string) =>
  Array.from(s).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 5;
const guess = new Map<Side, number>();
for (let k = 0; k < 5; k++) {
  const points = learn(data.filter((d) => fold(d.group) !== k));
  for (const d of data)
    if (fold(d.group) === k) guess.set(d, total(d.parts, points));
}
const off = (set: Side[]) => set.map((d) => guess.get(d)! - d.accuracy),
  say = (set: Side[]) => {
    const e = off(set),
      a = e.map(Math.abs).sort((x, y) => x - y);
    return (
      "typical " +
      mean(a).toFixed(2) +
      ", half within " +
      a[a.length >> 1].toFixed(2) +
      ", 9 in 10 within " +
      a[Math.floor(a.length * 0.9)].toFixed(2) +
      ", lean " +
      mean(e).toFixed(2)
    );
  };
console.log(data.length, "players never seen by their table:", say(data));
for (const r of [0, 400, 800, 1200, 1600, 2000])
  console.log(
    "  rated",
    r,
    "and up:",
    say(
      data.filter((d) => d.rating >= r && (r === 2000 || d.rating < r + 400)),
    ),
  );
// Ratings and accuracies matched rank by rank, every rating band counted alike.
const band = (d: Side) => Math.min(13, Math.floor(d.rating / 200)),
  crowd = Array(14).fill(0);
for (const d of data) crowd[band(d)]++;
const ranks = (value: (d: Side) => number) => {
  const list = data
      .map((d) => [value(d), 1 / crowd[band(d)]])
      .sort((a, b) => a[0] - b[0]),
    all = list.reduce((s, x) => s + x[1], 0);
  return (q: number) => {
    let sum = 0;
    for (const [v, w] of list) if ((sum += w / all) >= q) return v;
    return list.at(-1)![0];
  };
};
const byAccuracy = ranks((d) => guess.get(d)!),
  byRating = ranks((d) => d.rating);
const levels = [
  0.003, 0.01, 0.025, 0.05, 0.1, 0.17, 0.25, 0.33, 0.42, 0.5, 0.58, 0.67, 0.75,
  0.83, 0.9, 0.95, 0.98, 0.995,
].map((q) => [
  Number(byAccuracy(q).toFixed(1)),
  Math.round(byRating(q) / 10) * 10,
]);
console.log(levels.map((l) => l.join(" → ")).join(", "));
const points = learn(data).map((x) => Number(x.toFixed(1)));
if (process.argv.includes("--write"))
  writeFileSync("src/accuracy.json", JSON.stringify({ points, levels }));
