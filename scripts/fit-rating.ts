// The game rating on Chess.com's scale. Run train-level.py first.
// tsx scripts/fit-rating.ts scored.jsonl [more.jsonl] [--write]
//
// Chess.com does not publish its formula, nor the numbers next to its games.
// What is public are reports of people about their own reviews: the ratings,
// the accuracy and the number they were shown. game-ratings.json holds them
// with their sources. They agree on a simple rule, which this script fits:
// the average rating of the two players, moved up or down by the accuracy.
//
// A game without ratings has only its moves. For those the network of
// src/level.ts stands in for the ratings.
import { readFileSync, writeFileSync } from "node:fs";
import { byRatings, hints, measure, type Rule } from "../src/accuracy";
import { INITIAL_FEN } from "../src/game";
import { kindsOf, levels } from "../src/level";
import { choices, fold, mean, moves, scored, type Side } from "./calibration";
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
const { sources, reports } = JSON.parse(
  readFileSync("scripts/game-ratings.json", "utf8"),
) as {
  sources: string[];
  /** Rating, the opponent's rating, accuracy, the number shown, the source. */
  reports: [number, number | null, number, number, number][];
};
type Report = (typeof reports)[number];
/** One person's many reviews count for less than many people's one. */
const trust = reports.map(
  (r) => 1 / Math.sqrt(reports.filter((x) => x[4] === r[4]).length),
);
/**
 * Fits the rule. For a given middle and width of the curve the rest is linear,
 * so those two are searched for. Large misses count by their size, not by
 * their square: a single odd report does not bend the rule.
 */
function learnRule(use: boolean[]): Rule {
  const set = reports.filter((_, i) => use[i]),
    weight = trust.filter((_, i) => use[i]),
    ratings = set.map(([r, o]) => (r + (o ?? r)) / 2),
    goal = set.map((r) => r[3]);
  let best = { cost: Infinity, rule: {} as Rule };
  const look = (middle: number, width: number) => {
    const rows = set.map((r, i) => [
      1,
      ratings[i],
      Math.tanh((r[2] - middle) / width),
    ]);
    let by = solve(rows, goal, weight),
      cost = 0;
    for (let round = 0; round < 12; round++) {
      const miss = rows.map((r, k) => (apply(r, by) - goal[k]) / 150);
      cost = miss.reduce(
        (s, e, k) => s + weight[k] * (Math.sqrt(1 + e * e) - 1),
        0,
      );
      by = solve(
        rows,
        goal,
        miss.map((e, k) => weight[k] / Math.sqrt(1 + e * e)),
      );
    }
    if (cost < best.cost)
      best = {
        cost,
        rule: { base: by[0], ratings: by[1], height: by[2], middle, width },
      };
  };
  for (let m = 64; m <= 84; m += 2) for (let w = 9; w <= 27; w += 2) look(m, w);
  const { middle, width } = best.rule;
  for (let m = middle - 1.5; m <= middle + 1.5; m += 0.5)
    for (let w = width - 1.5; w <= width + 1.5; w += 0.5) look(m, w);
  return best.rule;
}
const missed = (rule: Rule, [r, o, a, v]: Report) =>
  Math.abs(Math.max(100, Math.min(3600, byRatings(rule, r, o ?? r, a))) - v);
const middling = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
// Each source is judged by a rule that never saw it.
const blind = reports.map(() => 0);
for (const n of sources.keys()) {
  const rule = learnRule(reports.map((r) => r[4] !== n));
  reports.forEach((r, i) => r[4] === n && (blind[i] = missed(rule, r)));
}
const found = learnRule(reports.map(() => true)),
  rule = Object.fromEntries(
    Object.entries(found).map(([k, v]) => [k, Number(v.toFixed(3))]),
  ) as Rule;
console.log(
  reports.length + " reports from " + sources.length + " places, each judged",
  "by a rule that never saw it:",
  mean(blind).toFixed(0),
  "off, half within",
  middling(blind).toFixed(0),
);
console.log(rule);
// The rating a game implies, for games that state none.
type Player = {
  d: Omit<Side, "nodes">;
  hints: number[];
  accuracy: number;
  other: number;
};
const rows: Player[] = [];
for (const file of process.argv.slice(2).filter((a) => !a.startsWith("--"))) {
  for (const g of scored(file)) {
    // The deepest search of every game.
    const all = moves(g, g.nodes.length - 1),
      pair = [0, 1].map((side) => ({
        moves: all.filter((m) => m.ply % 2 === side),
        accuracy: g.accuracy[side],
        rating: g.rating[side],
        group: file + g.group,
        game: file + g.id,
      })),
      both = levels(all, kindsOf(INITIAL_FEN, g.ucis.split(" "))!, {
        control: g.control || (g.time === "blitz" ? "300" : "600"),
        left: g.clocks
          ?.split(" ")
          .map((c) => c.split(":").reduce((s, v) => s * 60 + Number(v), 0)),
      }),
      played = pair.map((d) => measure(d.moves));
    for (const [side, d] of pair.entries())
      if (choices(d).length >= 5)
        rows.push({
          d,
          hints: hints(both[side], both[1 - side], played[side]),
          accuracy: played[side],
          other: pair[1 - side].rating,
        });
  }
}
const learn = (set: Player[]) =>
  solve(
    set.map((r) => r.hints),
    set.map((r) => r.d.rating),
    set.map(() => 1),
  );
if (rows.length) {
  // Every player is judged by numbers that never saw them.
  const implied = new Map<Player, number>();
  for (let k = 0; k < 5; k++) {
    const by = learn(rows.filter((r) => fold(r.d.group) !== k));
    for (const r of rows)
      if (fold(r.d.group) === k)
        implied.set(r, Math.max(100, apply(r.hints, by)));
  }
  const partner = new Map<string, Player[]>();
  for (const r of rows)
    partner.set(r.d.game, [...(partner.get(r.d.game) || []), r]);
  const alone = (r: Player) => {
      const own = implied.get(r)!,
        o = partner.get(r.d.game)!.find((x) => x !== r);
      return byRatings(rule, own, o ? implied.get(o)! : own, r.accuracy);
    },
    chess = (r: Player) => byRatings(rule, r.d.rating, r.other, r.d.accuracy),
    known = (r: Player) => byRatings(rule, r.d.rating, r.other, r.accuracy),
    off = (a: (r: Player) => number, b: (r: Player) => number) => {
      const e = rows.map((r) => Math.abs(a(r) - b(r)));
      return mean(e).toFixed(0) + " off, half within " + middling(e).toFixed(0);
    };
  console.log(rows.length, "players of", partner.size, "games");
  console.log(
    "the rating a game implies:",
    off(
      (r) => implied.get(r)!,
      (r) => r.d.rating,
    ),
  );
  console.log("against the rule with Chess.com's accuracy:");
  console.log("  the app, ratings stated:", off(known, chess));
  console.log("  the app, no ratings:", off(alone, chess));
  console.log("  rated       players  by the rule  no ratings");
  for (let low = 200; low < 2600; low += 300) {
    const set = rows.filter((r) => r.d.rating >= low && r.d.rating < low + 300);
    if (set.length < 30) continue;
    console.log(
      String(low).padStart(6) + "-" + String(low + 299).padEnd(6),
      String(set.length).padStart(5),
      mean(set.map(chess)).toFixed(0).padStart(11),
      mean(set.map(alone)).toFixed(0).padStart(11),
    );
  }
  const saved = { rule, hints: learn(rows).map((x) => Number(x.toFixed(1))) };
  console.log(saved.hints);
  if (process.argv.includes("--write")) {
    writeFileSync("src/rating.json", JSON.stringify(saved, null, 2) + "\n");
    console.log("Written to src/rating.json");
  }
}
