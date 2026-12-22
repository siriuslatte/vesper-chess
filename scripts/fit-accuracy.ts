// Learns the accuracy table from games that Chess.com has reviewed, and checks
// it on players it did not learn from. Writes src/accuracy.json.
// Run collect-accuracy.mjs and measure-accuracy.ts first.
// tsx scripts/fit-accuracy.ts scored.json [more.json] [--write]
import { readFileSync, writeFileSync } from "node:fs";
import { drops, stands, total } from "../src/accuracy";
import { fold, mean, sides, type Side } from "./calibration";
const data = sides(process.argv.slice(2).filter((a) => !a.startsWith("--")));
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
const points = learn(data).map((x) => Number(x.toFixed(1)));
// The game rating part of the file belongs to fit-rating.ts and stays.
if (process.argv.includes("--write"))
  writeFileSync(
    "src/accuracy.json",
    JSON.stringify({
      ...JSON.parse(readFileSync("src/accuracy.json", "utf8")),
      points,
    }),
  );
