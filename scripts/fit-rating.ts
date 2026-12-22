// Learns what the moves of one game say about the rating of the player, from
// games whose players' real ratings are known, and checks it on players it did
// not learn from. Writes the game rating part of src/accuracy.json.
// Run collect-accuracy.mjs and measure-accuracy.ts first.
// tsx scripts/fit-rating.ts scored.json [more.json] [--write]
import { readFileSync, writeFileSync } from "node:fs";
import { drops, shares, stands } from "../src/accuracy";
import { choices, fold, mean, sides, type Side } from "./calibration";

const files = process.argv.slice(2).filter((a) => !a.startsWith("--"));
// A handful of moves says nothing, and the app shows no rating for them.
const data = sides(files).filter((d) => choices(d).length >= 5);
const R = stands.length,
  D = drops.length,
  size = R * D,
  extras = data[0].parts.length - size;
const length = (n: number) => Math.log(n / 30);
/**
 * The table in a form that can be learned under one rule: a larger loss never
 * counts for more. For every standing there is a base, and for every step to
 * a larger loss the amount that step takes away.
 */
function steps(parts: number[]) {
  const out: number[] = [];
  for (let r = 0; r < R; r++) {
    let tail = 0;
    const row: number[] = [];
    for (let j = D - 1; j >= 1; j--) {
      tail += parts[r * D + j];
      row.unshift(tail);
    }
    out.push(tail + parts[r * D], ...row);
  }
  return out;
}
const features = (parts: number[], n: number) => [
  ...steps(parts),
  ...parts.slice(size),
  length(n),
];
// Steps to a larger loss, losing a forced mate and walking into one can only
// count against a player.
const against = [
  ...Array.from({ length: size }, (_, i) => i % D !== 0),
  true,
  true,
  ...Array(extras - 2 + 1).fill(false),
];
const SHRINK = 1e-4;
/** Least squares where the marked numbers may not be above zero. */
function learn(set: Side[]) {
  const X = set.map((d) => features(d.parts, choices(d).length)),
    y = set.map((d) => d.rating / 1000),
    p = X[0].length;
  const G = Array.from({ length: p }, () => new Float64Array(p)),
    h = new Float64Array(p);
  for (const [k, x] of X.entries()) {
    const used: number[] = [];
    for (let i = 0; i < p; i++) if (x[i]) used.push(i);
    for (const i of used) {
      h[i] += x[i] * y[k];
      for (const j of used) G[i][j] += x[i] * x[j];
    }
  }
  for (let i = 0; i < p; i++) G[i][i] += SHRINK * X.length;
  const t = new Float64Array(p);
  for (let sweep = 0; sweep < 600; sweep++) {
    let moved = 0;
    for (let i = 0; i < p; i++) {
      let v = h[i];
      const g = G[i];
      for (let j = 0; j < p; j++) if (j !== i) v -= g[j] * t[j];
      v /= g[i];
      if (against[i] && v > 0) v = 0;
      moved += Math.abs(v - t[i]);
      t[i] = v;
    }
    if (moved < 1e-8) break;
  }
  // Back to one number for each square of the table.
  const points: number[] = [];
  for (let r = 0; r < R; r++) {
    let v = t[r * D];
    points.push(v);
    for (let j = 1; j < D; j++) points.push((v += t[r * D + j]));
  }
  return {
    points: [...points, ...t.slice(size, size + extras)],
    length: t[size + extras],
  };
}
type Model = ReturnType<typeof learn>;
const guess = (m: Model, parts: number[], n: number) =>
  Math.max(
    100,
    Math.min(
      3200,
      1000 *
        (parts.reduce((s, v, i) => s + v * m.points[i], 0) +
          m.length * length(n)),
    ),
  );
// Every player is judged by a table that never saw their games.
type Row = { d: Side; n: number; whole: number; odd: number; even: number };
const rows: Row[] = [];
for (let k = 0; k < 5; k++) {
  const m = learn(data.filter((d) => fold(d.group) !== k));
  for (const d of data) {
    if (fold(d.group) !== k) continue;
    const own = choices(d),
      half = (which: number) =>
        guess(m, shares(own.filter((_, i) => i % 2 === which)), own.length);
    rows.push({
      d,
      n: own.length,
      whole: guess(m, d.parts, own.length),
      odd: half(0),
      even: half(1),
    });
  }
}
const off = (set: Row[], f: (r: Row) => number) => {
  const e = set.map((r) => f(r) - r.d.rating),
    a = e.map(Math.abs).sort((x, y) => x - y);
  return (
    "typical " +
    mean(a).toFixed(0) +
    ", half within " +
    a[a.length >> 1].toFixed(0) +
    ", lean " +
    mean(e).toFixed(0)
  );
};
const middle = mean(rows.map((r) => r.d.rating));
console.log(rows.length, "players never seen by their table");
console.log(
  "  everybody at the mean rating:",
  off(rows, () => middle),
);
console.log(
  "  from the moves of the game:  ",
  off(rows, (r) => r.whole),
);
// What the table says on average about players of each rating: the mean of
// every band of 200 points, merged with a neighbor wherever it would fall as
// the rating rises, then evened out a little.
const WIDTH = 200,
  bands = 14,
  bandOf = (r: Row) => Math.min(bands - 1, Math.floor(r.d.rating / WIDTH));
function usual(pick: (r: Row) => number) {
  const blocks: { sum: number; people: number; bands: number }[] = [];
  for (let b = 0; b < bands; b++) {
    const s = rows.filter((r) => bandOf(r) === b);
    blocks.push({
      sum: s.reduce((x, r) => x + pick(r), 0),
      people: s.length,
      bands: 1,
    });
    const value = (x: (typeof blocks)[0]) => x.sum / x.people;
    while (blocks.length > 1 && value(blocks.at(-1)!) < value(blocks.at(-2)!)) {
      const last = blocks.pop()!,
        before = blocks.pop()!;
      blocks.push({
        sum: last.sum + before.sum,
        people: last.people + before.people,
        bands: last.bands + before.bands,
      });
    }
  }
  const at = blocks.flatMap((x) => Array(x.bands).fill(x.sum / x.people));
  // The two ends keep their own value.
  return at.map((v, i) =>
    i && i < bands - 1 ? (at[i - 1] + 2 * v + at[i + 1]) / 4 : v,
  );
}
const between = (at: number[], rating: number) => {
  const x = rating / WIDTH - 0.5,
    i = Math.max(0, Math.min(at.length - 2, Math.floor(x))),
    t = Math.max(0, Math.min(1, x - i));
  return at[i] + t * (at[i + 1] - at[i]);
};
const whole = usual((r) => r.whole),
  odd = usual((r) => r.odd),
  even = usual((r) => r.even);
console.log("\nReal rating → what the table says on average");
console.log(
  "  " +
    whole
      .map((v, b) => b * WIDTH + WIDTH / 2 + " → " + v.toFixed(0))
      .join(", "),
);
// What a game shows above or below the usual: how much of it is the game, and
// how much is chance? Two halves of one game, odd and even moves, answer that.
const corr = (x: number[], y: number[]) => {
  const mx = mean(x),
    my = mean(y);
  return (
    mean(x.map((v, i) => (v - mx) * (y[i] - my))) /
    Math.sqrt(
      mean(x.map((v) => (v - mx) ** 2)) * mean(y.map((v) => (v - my) ** 2)),
    )
  );
};
const shown = (r: Row) => r.whole - between(whole, r.d.rating);
console.log("\nOwn moves  Players  Halves agree  Whole game holds  Spread");
const seen: [number, number, number][] = [];
for (const [lo, hi] of [
  [5, 16],
  [16, 24],
  [24, 32],
  [32, 44],
  [44, 60],
  [60, 999],
]) {
  const s = rows.filter((r) => r.n >= lo && r.n < hi),
    c = corr(
      s.map((r) => r.odd - between(odd, r.d.rating)),
      s.map((r) => r.even - between(even, r.d.rating)),
    ),
    holds = (2 * c) / (1 + c);
  seen.push([mean(s.map((r) => r.n)), holds, s.length]);
  console.log(
    (lo + "–" + (hi > 99 ? "" : hi)).padEnd(10),
    String(s.length).padStart(7),
    c.toFixed(2).padStart(13),
    holds.toFixed(2).padStart(17),
    Math.sqrt(mean(s.map((r) => shown(r) ** 2)))
      .toFixed(0)
      .padStart(7),
  );
}
// n / (n + steady) is how the trust in an average grows with its length.
let steady = 1,
  least = Infinity;
for (let k = 2; k <= 60; k += 0.5) {
  const miss = seen.reduce(
    (s, [n, holds, people]) => s + people * (holds - n / (n + k)) ** 2,
    0,
  );
  if (miss < least) [least, steady] = [miss, k];
}
const holds = (n: number) => n / (n + steady);
// The spread of the part that is the game, in the table's own points.
const spread = Math.sqrt(mean(rows.map((r) => holds(r.n) * shown(r) ** 2)));
console.log(
  "\nA game holds n / (n + " + steady + "). The part that is the game spreads",
  spread.toFixed(0),
  "points.",
);
// Two games of one player: does a strong showing come back in the next game?
const byGroup = new Map<string, Row[]>();
for (const r of rows)
  byGroup.set(r.d.group, [...(byGroup.get(r.d.group) || []), r]);
const pairs: [number, number][] = [];
for (const g of byGroup.values()) {
  const games = new Map<string, Row[]>();
  for (const r of g) games.set(r.d.game, [...(games.get(r.d.game) || []), r]);
  const list = [...games.values()].filter((x) => x.length === 2);
  if (list.length < 2) continue;
  // The player the games were found through is in all of them: the rating
  // that stays put.
  const stay = (cand: Row) =>
    mean(
      list.map((x) =>
        Math.min(...x.map((y) => Math.abs(y.d.rating - cand.d.rating))),
      ),
    );
  const base = (stay(list[0][0]) <= stay(list[0][1]) ? list[0][0] : list[0][1])
    .d.rating;
  const mine = list
    .map((x) =>
      Math.abs(x[0].d.rating - base) <= Math.abs(x[1].d.rating - base)
        ? x[0]
        : x[1],
    )
    .filter((x) => Math.abs(x.d.rating - base) < 60);
  for (let i = 0; i + 1 < mine.length; i += 2)
    pairs.push([shown(mine[i]), shown(mine[i + 1])]);
}
console.log(
  "Two games of one player (" + pairs.length + " pairs) agree",
  corr(
    pairs.map((p) => p[0]),
    pairs.map((p) => p[1]),
  ).toFixed(2),
);
const model = learn(data);
if (process.argv.includes("--write")) {
  const table = JSON.parse(readFileSync("src/accuracy.json", "utf8"));
  writeFileSync(
    "src/accuracy.json",
    JSON.stringify({
      points: table.points,
      level: {
        points: model.points.map((v) => Number(v.toFixed(4))),
        length: Number(model.length.toFixed(4)),
        // What the table says on average at 100, 300, 500 and so on.
        usual: whole.map((v) => Math.round(v)),
        steady,
        spread: Math.round(spread),
      },
    }),
  );
  console.log("\nWritten to src/accuracy.json");
}
