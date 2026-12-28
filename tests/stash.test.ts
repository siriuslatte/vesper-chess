import test from "node:test";
import assert from "node:assert/strict";
import type { Puzzle } from "../src/online";
import {
  NEAR,
  RUNG,
  picked,
  readStock,
  rungs,
  short,
  stocked,
} from "../src/stash";
import { ENOUGH, fresh, read, record, themeRating } from "../src/tactics";
const puzzle = (id: string, rating: number, themes = ["fork"]): Puzzle => ({
  id,
  fen: "2q5/kp4p1/p6p/P1b5/3n2P1/8/3BQP1P/R5K1 w - - 0 29",
  moves: ["e2c4", "d4f3", "g1g2", "f3d2"],
  rating,
  themes,
});
const many = (n: number, rating: number, name = "p") =>
  Array.from({ length: n }, (_, i) => puzzle(name + i, rating + (i % 21) - 10));
const none = new Set<string>();
test("the stock fills up near the student first, then for a rush", () => {
  assert.equal(short([], 1400), 1400);
  const near = many(NEAR, 1400);
  assert.equal(short(near, 1400), rungs[0]);
  const all = [...near, ...rungs.flatMap((r) => many(RUNG, r, "r" + r + "-"))];
  assert.equal(short(all, 1400), undefined);
  // A new level needs new puzzles. No level is asked for that has none.
  assert.equal(short(all, 2200), 2200);
  assert.equal(short([], 3400), 2900);
});
test("a puzzle that was shown leaves the stock and is never picked", () => {
  const list = many(12, 1200),
    seen = new Set(["p3", "p4"]);
  assert.ok(!stocked(list, [], seen, 1200).some((p) => seen.has(p.id)));
  assert.equal(stocked(list, list, none, 1200).length, 12);
  const got = picked(list, 1200, "", seen, 20);
  assert.equal(got.length, 10);
  assert.ok(!got.some((p) => seen.has(p.id)));
  assert.deepEqual(
    got.map((p) => Math.abs(p.rating - 1200)),
    got.map((p) => Math.abs(p.rating - 1200)).sort((a, b) => a - b),
  );
  // Nothing far off, and only the theme that was asked for.
  assert.equal(picked(list, 1900, "", none).length, 0);
  assert.equal(picked(list, 1200, "pin", none).length, 0);
  assert.equal(picked(list, 1500, "fork", none).length, 5);
});
test("a stock that grows too large keeps what will be asked for", () => {
  const near = many(200, 1400, "n"),
    rush = rungs.flatMap((r) => many(RUNG, r, "r" + r + "-")),
    far = many(300, 2700, "f"),
    list = stocked(far, [...rush, ...near], none, 1400);
  assert.equal(list.length, 400);
  assert.equal(short(list, 1400), undefined);
  assert.equal(list.filter((p) => p.id.startsWith("n")).length, 200);
});
test("a damaged stock is no stock", () => {
  assert.deepEqual(readStock(null), []);
  assert.deepEqual(readStock("off"), []);
  assert.deepEqual(readStock('{"a":1}'), []);
  const good = puzzle("a", 1200);
  assert.deepEqual(
    readStock(
      JSON.stringify([good, { id: "b" }, { ...good, moves: ["a1a8", "b1b2"] }]),
    ),
    [good],
  );
});
test("a theme gets a rating once enough puzzles stand behind it", () => {
  /** A student at one level who does so well at puzzles of another. */
  const run = (rating: number, results: boolean[], level = 1500) => {
    let k = { ...fresh(), rating: level, played: 100 };
    results.forEach((ok, i) => {
      k = { ...record(k, puzzle("q" + i, rating), ok), rating: level };
    });
    return themeRating(k, "fork");
  };
  const half = (n: number) => Array.from({ length: n }, (_, i) => i % 2 === 0),
    all = (n: number, ok: boolean) => Array<boolean>(n).fill(ok);
  assert.equal(run(1500, half(ENOUGH - 1)), undefined);
  assert.equal(run(1500, half(ENOUGH)), 1500);
  // Luck alone does not make a master, or a beginner.
  const up = run(1500, all(ENOUGH, true))!,
    down = run(1500, all(ENOUGH, false))!;
  assert.ok(up > 1650 && up < 1850, String(up));
  assert.ok(down < 1350 && down > 1150, String(down));
  assert.equal(up % 10, 0);
  // Half of much harder puzzles is a high level, and more of them say more.
  const few = run(1900, half(ENOUGH))!,
    lots = run(1900, half(40))!;
  assert.ok(lots > few && lots < 1900 && few > 1600, few + " " + lots);
});
test("results of a theme are saved, and old saves go without them", () => {
  let k = fresh();
  for (let i = 0; i < 60; i++)
    k = record(k, puzzle("q" + i, 1200), i % 2 === 0);
  assert.equal(k.tries!.fork.length, 40);
  assert.deepEqual(read(JSON.stringify(k)).tries, k.tries);
  const { tries, ...old } = k;
  assert.ok(tries);
  assert.equal(themeRating(read(JSON.stringify(old)), "fork"), undefined);
  assert.deepEqual(
    read(JSON.stringify({ ...old, tries: { fork: [[1, 2], "x", [900, 1]] } }))
      .tries,
    { fork: [[900, 1]] },
  );
});
