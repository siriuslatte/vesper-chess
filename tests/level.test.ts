// The game rating, on two public games from the Lichess database: one between
// beginners and one between masters. scripts/train-level.py computed what the
// network says about them, so the copy of it in the app can be held against
// the original.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { accuracy, byRatings, flat, rated, weight } from "../src/accuracy";
import { INITIAL_FEN, parseGames, mainTrace } from "../src/game";
import { kindsOf, levels, onChessCom, termsOf } from "../src/level";
import { termsFor } from "../src/progress";
import scale from "../src/rating.json";
import { season } from "./season";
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
/** Moves of a balanced game, each as good as the engine's. */
const quiet = (count: number, gap = 0) =>
  strong.rows.slice(0, count).map((r) => ({
    ...r,
    best: { cp: r.white ? 20 : -20, pv: r.actual.pv },
    actual: { cp: r.white ? 20 : -20, pv: r.actual.pv },
    gap,
  }));
test("a few quiet moves do not make a master", () => {
  const at = (rows: ReturnType<typeof quiet>, own?: number, other = own) =>
    rated(rows, true, () => ({
      ...strong.terms,
      ratings: [own, other],
    }));
  // Without a rating to hold it against, there is no number.
  assert.equal(at(quiet(24)), undefined);
  assert.equal(at(quiet(24), undefined, 1500), undefined);
  assert.equal(at(quiet(60)), undefined);
  // With one, twelve quiet moves stay close to it, on both ends of the scale.
  for (const own of [600, 1200, 1500, 2000]) {
    const short = at(quiet(24), own)!,
      long = at(quiet(48), own)!;
    assert.ok(short >= own && short <= own + 300, own + " " + short);
    assert.ok(long > short, own + " " + short + " " + long);
    // The same moves say more when each was the only good one.
    assert.ok(at(quiet(24, 0.2), own)! > short);
  }
  // A blunder in it does not raise the number.
  for (const own of [1000, 1500, 2000])
    for (let n = 0; n < 24; n += 2) {
      const rows = quiet(24).map((r) =>
        r.i < n
          ? r
          : r.i === n
            ? { ...r, actual: { ...r.actual, cp: -480 } }
            : {
                ...r,
                best: { ...r.best, cp: r.white ? -480 : 480 },
                actual: { ...r.actual, cp: r.white ? -480 : 480 },
              },
      );
      assert.ok(at(rows, own)! <= at(quiet(24), own)!, own + " " + n);
    }
});
test("full games keep the game rating that was fitted", () => {
  let sides = 0;
  for (const s of season())
    for (const white of [true, false]) {
      const rows = s.report!.rows,
        own = rows.filter(
          (r) => r.white === white && !r.forced && r.label !== "Book",
        ),
        terms = termsFor(s),
        [me, foe] = white ? terms.ratings! : terms.ratings!.toReversed();
      for (const up of [true, false]) assert.equal(weight(own, up), 1, s.id);
      // The rule of the reports, and nothing else.
      const rule = byRatings(
        scale.rule,
        me!,
        foe!,
        accuracy(rows, (r) => r.white === white),
      );
      assert.equal(
        rated(rows, white, () => terms),
        Math.max(100, Math.min(3600, Math.round(rule / 50) * 50)),
      );
      sides++;
    }
  assert.equal(sides, 60);
});
test("with ratings the game rating follows the reviews people reported", () => {
  const { reports } = JSON.parse(
      readFileSync("scripts/game-ratings.json", "utf8"),
    ) as { reports: [number, number | null, number, number, number][] },
    off = reports
      .map(([own, other, accuracy, shown]) =>
        Math.abs(byRatings(scale.rule, own, other ?? own, accuracy) - shown),
      )
      .sort((a, b) => a - b);
  assert.ok(off[off.length >> 1] < 120, "half within " + off[off.length >> 1]);
  // A better game never gets a lower number, whoever plays it.
  for (let a = 1; a <= 100; a++)
    assert.ok(
      byRatings(scale.rule, 1500, 1500, a) >
        byRatings(scale.rule, 1500, 1500, a - 1),
    );
});
test("both players' ratings move the game rating, stated or not", () => {
  const at = (ratings?: (number | undefined)[]) =>
      say(strong, [...strong.rows], { ...strong.terms, ratings }),
    low = at([1000, 1000]),
    mixed = at([1000, 2000]),
    high = at([2000, 2000]);
  for (const side of [0, 1]) {
    assert.ok(low[side] < mixed[side] && mixed[side] < high[side]);
    assert.ok(high[side] - low[side] > 500);
  }
  // One stated rating counts, and the moves speak for the other player.
  const one = at([1000, undefined]),
    other = at([2000, undefined]);
  assert.ok(one[0] < other[0] && one[1] < other[1]);
  const named = parseGames(
    '[WhiteElo "1204"]\n[BlackElo "?"]\n\n1. e4 e5 *',
  )[0];
  assert.deepEqual(termsOf(named).ratings, [1204, undefined]);
  // Lichess ratings are on a scale of their own.
  const there = parseGames(
    '[Site "https://lichess.org/abcdefgh"]\n[WhiteElo "1500"]\n[BlackElo "2000"]\n\n1. e4 e5 *',
  )[0];
  assert.deepEqual(termsOf(there).ratings, [1380, 2030]);
  for (let r = 100; r < 3300; r += 50)
    assert.ok(onChessCom(r + 50) >= onChessCom(r), String(r));
});
