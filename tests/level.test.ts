// The game rating, on two public games from the Lichess database: one between
// beginners and one between masters. scripts/train-level.py computed what the
// network says about them, so the copy of it in the app can be held against
// the original.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { accuracy, flat, rated } from "../src/accuracy";
import { INITIAL_FEN, parseGames, mainTrace } from "../src/game";
import { kindsOf, levels, termsOf } from "../src/level";
type Fixture = {
  control: string;
  ratings: [number, number];
  sans: string;
  scores: string;
  clocks: string;
  /** With the clock times, and without them. */
  levels: [[number, number], [number, number]];
};
const read = (g: Fixture) => {
  const clocks = g.clocks.split(" "),
    pgn =
      `[TimeControl "${g.control}"]\n\n` +
      g.sans
        .split(" ")
        .map((san, i) => san + " {[%clk 0:00:" + clocks[i] + "]}")
        .join(" ") +
      " *",
    game = parseGames(pgn)[0],
    // Scores for the player who moved.
    score = g.scores.split(" ").map((s, i) => {
      const side = i % 2 ? -1 : 1;
      if (s === "x") return { mate: 1 };
      return s[0] === "#"
        ? { mate: side * Number(s.slice(1)) }
        : { cp: Math.round(side * Number(s) * 100) };
    }),
    other = (s: { cp?: number; mate?: number }) =>
      s.mate !== undefined ? { mate: -s.mate } : { cp: -s.cp! },
    rows = mainTrace(game).root.moves.map((m, i) => ({
      i,
      white: i % 2 === 0,
      forced: false,
      label: "Best",
      best: i ? other(score[i - 1]) : { cp: 20 },
      actual: { ...score[i], pv: [m] },
    }));
  return { ...g, rows, terms: termsOf(game) };
};
const games = JSON.parse(readFileSync("tests/fixtures/level.json", "utf8")).map(
    read,
  ) as ReturnType<typeof read>[],
  [weak, strong] = games;
const say = (g: typeof weak, rows = g.rows, terms = g.terms) =>
  [true, false].map((white) => rated(rows, white, () => terms)!);
test("the network in the app says what the trained one says", () => {
  for (const g of games) {
    const kinds = kindsOf(
      INITIAL_FEN,
      g.rows.map((r) => r.actual.pv[0]),
    )!;
    const seen = g.rows.map((r) => ({
      before: flat(r.best),
      after: flat(r.actual),
      ply: r.i,
    }));
    for (const [n, terms] of [g.terms, { control: g.control }].entries())
      levels(seen, kinds, terms).forEach((v, side) =>
        assert.ok(
          Math.abs(v - g.levels[n][side]) < 3,
          [n, side, v, g.levels[n][side]].join(" "),
        ),
      );
  }
});
test("the game rating tells beginners from masters by the game alone", () => {
  const low = say(weak),
    high = say(strong);
  for (const v of [...low, ...high])
    assert.ok(v >= 100 && v <= 3300 && v % 50 === 0, String(v));
  assert.ok(Math.min(...high) > Math.max(...low) + 500, low + " " + high);
  // It holds without a time control and clock times as well.
  const bare = { fen: INITIAL_FEN };
  assert.ok(
    Math.min(...say(strong, [...strong.rows], bare)) >
      Math.max(...say(weak, [...weak.rows], bare)) + 400,
  );
});
test("a blunder lowers the game rating of the player who made it", () => {
  let fell = 0,
    tried = 0;
  for (const g of games)
    for (let at = 16; at + 1 < g.rows.length; at += 3) {
      const before = flat(g.rows[at].best);
      // Only where there is something left to lose.
      if (Math.abs(before) > 300) continue;
      const rows = g.rows.map((r) =>
        r.i === at
          ? { ...r, actual: { ...r.actual, cp: before - 500, mate: undefined } }
          : r.i === at + 1
            ? { ...r, best: { cp: 500 - before } }
            : r,
      );
      const side = at % 2,
        now = say(g)[side];
      // Nobody is shown less than 100, so from there it cannot fall.
      if (now === 100) assert.equal(say(g, rows)[side], 100);
      else {
        tried++;
        if (say(g, rows)[side] < now) fell++;
      }
    }
  assert.ok(tried > 10, String(tried));
  assert.ok(fell / tried >= 0.95, fell + " of " + tried);
});
test("a few moves, or a game that does not replay, get no game rating", () => {
  const start = strong.rows.slice(0, 8);
  assert.equal(
    rated(start, true, () => strong.terms),
    undefined,
  );
  // Theory is known, not found.
  const book = strong.rows.map((r) => ({ ...r, label: "Book" }));
  assert.equal(
    rated(book, true, () => strong.terms),
    undefined,
  );
  const other = { ...strong.terms, fen: "7k/8/8/8/8/8/8/K7 w - - 0 1" };
  assert.equal(
    rated([...strong.rows], true, () => other),
    undefined,
  );
  assert.ok(accuracy(strong.rows, (r) => r.white) > 50);
});
