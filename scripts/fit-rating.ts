// Turns what the network of src/level.ts says about a game, and the accuracy,
// into the game rating people know from Chess.com. Run train-level.py first.
// tsx scripts/fit-rating.ts scored.json [more.json] [--write]
//
// Chess.com does not publish its game rating with the games. What is public
// are reports of people about their own reviews: the rating, the accuracy and
// the number they were shown. They are few, but they agree on a simple rule,
// see target(). The rule needs the rating of the player. This app judges the
// game alone, so the network's guess and the accuracy have to do its work.
import { readFileSync, writeFileSync } from "node:fs";
import { total } from "../src/accuracy";
import table from "../src/accuracy.json";
import { INITIAL_FEN } from "../src/game";
import { kindsOf, levels } from "../src/level";
import { walk } from "../src/training";
import { choices, fold, mean, sides, type Side } from "./calibration";
/** Rating, accuracy, the number shown, and how many reviews stand behind it. */
const reports = [
  [2404, 88.4, 2650, 1],
  [2391, 75.7, 2200, 1],
  [717, 71.3, 800, 1],
  [791, 76.5, 900, 1],
  [1000, 90.2, 1600, 1],
  [1000, 81, 1350, 1],
  [2000, 90.2, 2450, 1],
  [2000, 81, 2100, 1],
  [1352, 89.4, 2100, 1],
  [1412, 82.5, 2000, 1],
  [1352, 76.7, 1650, 1],
  [1412, 70.3, 2000, 1],
  [400, 81.1, 1100, 1],
  [400, 79.3, 1100, 1],
  [857, 90.5, 2150, 1],
  [2050, 66.8, 1600, 1],
  [2050, 71.2, 1650, 1],
  [1450, 95, 2150, 1],
  [921, 94.9, 1700, 1],
  [1043, 100, 1800, 1],
  [100, 83.3, 750, 1],
  [223, 100, 1000, 1],
  [700, 84.5, 1200, 1],
  [700, 77.4, 900, 1],
  [1900, 36, 1150, 1],
  [1900, 43.5, 1150, 1],
  // Averages over an elite event with 196 numbers, by accuracy.
  [2723, 86.3, 2500, 1.5],
  [2723, 88.1, 2550, 1.5],
  [2723, 89.4, 2650, 1.5],
  [2723, 91, 2700, 1.5],
  [2723, 92.5, 2750, 1.5],
  [2723, 93.6, 2800, 1.5],
  [2723, 94.7, 2850, 1.5],
  [2723, 96.4, 2900, 1.5],
  [2723, 97.9, 2950, 1.5],
  // The average of 132 reviews that one player logged.
  [1235, 74, 1416, 8],
];
/** Weighted least squares over a few columns. */
function solve(rows: number[][], goal: number[], weight: number[]) {
  const n = rows[0].length,
    A = Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) =>
        rows.reduce((s, r, k) => s + weight[k] * r[i] * r[j], 0),
      ),
    ),
    x = Array.from({ length: n }, (_, i) =>
      rows.reduce((s, r, k) => s + weight[k] * r[i] * goal[k], 0),
    );
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const f = A[j][i] / A[i][i];
      for (let k = i; k < n; k++) A[j][k] -= f * A[i][k];
      x[j] -= f * x[i];
    }
  return x.map((v, i) => v / A[i][i]);
}
const apply = (row: number[], by: number[]) =>
  row.reduce((s, v, i) => s + v * by[i], 0);
/** Least absolute error: a single odd report does not bend the rule. */
function steady(rows: number[][], goal: number[], weight: number[]) {
  let by = solve(rows, goal, weight);
  for (let round = 0; round < 200; round++)
    by = solve(
      rows,
      goal,
      weight.map(
        (w, k) => w / Math.max(25, Math.abs(goal[k] - apply(rows[k], by))),
      ),
    );
  return by;
}
const rule = steady(
  reports.map(([r, a]) => [1, r, a - 80]),
  reports.map((r) => r[2]),
  reports.map((r) => r[3]),
);
/** What Chess.com would most likely show. */
const target = (rating: number, accuracy: number) =>
  apply([1, rating, accuracy - 80], rule);
console.log(
  "Chess.com's game rating by public reports:",
  rule[0].toFixed(0),
  "+",
  rule[1].toFixed(2),
  "x rating +",
  rule[2].toFixed(1),
  "x (accuracy - 80), typically",
  mean(reports.map(([r, a, v]) => Math.abs(target(r, a) - v))).toFixed(0),
  "off",
);
type Row = { d: Side; level: number; accuracy: number; goal: number };
const rows: Row[] = [];
for (const file of process.argv.slice(2).filter((a) => !a.startsWith("--"))) {
  const games = JSON.parse(readFileSync(file, "utf8"));
  const data = sides([file]);
  for (let i = 0; i < data.length; i += 2) {
    const pair = data.slice(i, i + 2),
      g = games[Number(pair[0].game.slice(file.length))],
      moves = pair.flatMap((d) => d.moves).sort((a, b) => a.ply - b.ply),
      kinds = kindsOf(INITIAL_FEN, walk(g.moves.split(" ")).ucis)!,
      both = levels(moves, kinds, {
        control: g.time === "blitz" ? "300" : "600",
      });
    for (const [side, d] of pair.entries())
      if (choices(d).length >= 5)
        rows.push({
          d,
          level: both[side],
          accuracy: total(d.parts, table.points),
          goal: target(d.rating, d.accuracy),
        });
  }
}
const columns = (r: Row) => [
  1,
  r.level / 1000,
  (r.level / 1000) ** 2,
  r.accuracy,
];
const learn = (set: Row[], goal: (r: Row) => number) =>
  solve(
    set.map(columns),
    set.map(goal),
    set.map(() => 1),
  );
/** The number for every player, from a fit that never saw them. */
function unseen(goal: (r: Row) => number) {
  const out = new Map<Row, number>();
  for (let k = 0; k < 5; k++) {
    const by = learn(
      rows.filter((r) => fold(r.d.group) !== k),
      goal,
    );
    for (const r of rows)
      if (fold(r.d.group) === k) out.set(r, apply(columns(r), by));
  }
  return (r: Row) => out.get(r)!;
}
const off = (guess: (r: Row) => number, goal: (r: Row) => number) => {
  const e = rows.map((r) => Math.abs(guess(r) - goal(r))).sort((a, b) => a - b);
  return (
    mean(e).toFixed(0) + " off, half within " + e[e.length >> 1].toFixed(0)
  );
};
const rating = (r: Row) => r.d.rating,
  goal = (r: Row) => r.goal,
  shown = unseen(goal);
console.log(rows.length, "players, each judged by numbers that never saw them");
console.log(
  "the real rating, from the game alone:",
  off(unseen(rating), rating),
);
console.log("Chess.com's game rating, from the game alone:", off(shown, goal));
console.log("  rated       players  by the rule  shown  1 in 10 below, above");
for (let low = 200; low < 2600; low += 300) {
  const set = rows.filter((r) => r.d.rating >= low && r.d.rating < low + 300);
  if (set.length < 30) continue;
  const v = set.map(shown).sort((a, b) => a - b);
  console.log(
    String(low).padStart(6) + "-" + String(low + 299).padEnd(6),
    String(set.length).padStart(5),
    mean(set.map(goal)).toFixed(0).padStart(11),
    mean(v).toFixed(0).padStart(7),
    v[Math.floor(v.length * 0.1)].toFixed(0).padStart(9),
    v[Math.floor(v.length * 0.9)].toFixed(0).padStart(7),
  );
}
const [base, level, square, accuracy] = learn(rows, goal).map((x) =>
  Number(x.toFixed(2)),
);
console.log({ base, level, square, accuracy });
if (process.argv.includes("--write")) {
  const saved = JSON.parse(readFileSync("src/level.json", "utf8"));
  saved.scale = { base, level, square, accuracy };
  writeFileSync("src/level.json", JSON.stringify(saved, null, 1) + "\n");
  console.log("Written to src/level.json");
}
