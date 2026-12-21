// What the game rating shows, measured on the players of games that Chess.com
// has reviewed, whose real ratings are known. It uses the numbers in
// src/accuracy.json as the app does. scripts/fit-rating.ts prints how well
// they do on players they were not learned from.
// tsx scripts/measure-rating.ts scored.json [more.json]
import table from "../src/accuracy.json";
import { holds, levelOf, SWING, total, usualFor } from "../src/accuracy";
import { choices, mean, sides } from "./calibration";
const data = sides(process.argv.slice(2))
  .filter((d) => choices(d).length >= 5)
  .map((d) => {
    const n = choices(d).length,
      shown = levelOf(d.moves);
    return {
      rating: d.rating,
      n,
      accuracy: total(d.parts, table.points),
      // What a stranger is shown, and what the player is shown when the game
      // states their rating.
      stranger: shown,
      own:
        d.rating +
        (SWING / table.level.spread) * holds(n) * (shown - usualFor(d.rating)),
    };
  });
type Row = (typeof data)[0];
const middle = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1],
  at = (a: number[], q: number) =>
    [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * q)],
  pad = (v: number | string, n: number) => String(v).padStart(n),
  whole = (v: number) => v.toFixed(0);
console.log(
  data.length + " players, rated " + middle(data.map((d) => d.rating)),
  "in the middle",
);
console.log("\nA player nothing is known about");
console.log("Real rating  Players  Shown on average  Typical distance");
const bands: [number, number][] = [
  [0, 400],
  [400, 800],
  [800, 1200],
  [1200, 1600],
  [1600, 2000],
  [2000, 2400],
  [2400, 9999],
];
const line = (name: string, s: Row[]) =>
  console.log(
    name.padEnd(11),
    pad(s.length, 8),
    pad(whole(mean(s.map((d) => d.stranger))), 17),
    pad(whole(mean(s.map((d) => Math.abs(d.stranger - d.rating)))), 17),
  );
for (const [lo, hi] of bands)
  line(
    lo + "–" + (hi > 9000 ? "" : hi),
    data.filter((d) => d.rating >= lo && d.rating < hi),
  );
line("all", data);
console.log("\nAccuracy  Players  Their real rating  Shown to a stranger");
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
  const s = data.filter((d) => d.accuracy >= lo && d.accuracy < hi);
  if (s.length)
    console.log(
      (lo + "–" + Math.min(100, hi)).padEnd(9),
      pad(s.length, 7),
      pad(whole(mean(s.map((d) => d.rating))), 18),
      pad(whole(mean(s.map((d) => d.stranger))), 20),
    );
}
// With a known rating, the question is how far a game moves from it.
console.log("\nA player whose rating the game states: shown minus real rating");
console.log(
  "Real rating  Worst in 20  Lower quarter  Middle  Upper quarter  Best in 20",
);
for (const [lo, hi] of bands) {
  const s = data
    .filter((d) => d.rating >= lo && d.rating < hi)
    .map((d) => d.own - d.rating);
  console.log(
    (lo + "–" + (hi > 9000 ? "" : hi)).padEnd(11),
    ...[0.05, 0.25, 0.5, 0.75, 0.95].map((q, i) =>
      pad(whole(at(s, q)), [12, 14, 7, 14, 11][i]),
    ),
  );
}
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
  const s = low.filter((d) => d.accuracy >= lo && d.accuracy < hi);
  if (s.length)
    console.log(
      (lo + "–" + Math.min(100, hi)).padEnd(9),
      pad(s.length, 5),
      pad(whole(mean(s.map((d) => d.own))), 6),
      "  highest",
      pad(whole(Math.max(...s.map((d) => d.own))), 5),
      "  as a stranger",
      pad(whole(mean(s.map((d) => d.stranger))), 5),
    );
}
