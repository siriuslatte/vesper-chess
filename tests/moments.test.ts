// What the review screen shows of a game besides its moves.
import test from "node:test";
import assert from "node:assert/strict";
import { INITIAL_FEN, mainTrace, parseGames, position } from "../src/game";
import { ahead, balance, pins, places, signed } from "../src/moments";
import { numberAt } from "../src/notation";
import { isKey, type Row } from "../src/review";
import { season } from "./season";
const row = (i: number, label: string, loss = 0) => ({ i, label, loss }) as Row;
test("icons keep their distance and the loudest moves keep their icon", () => {
  const keys = [
    row(3, "Inaccuracy", 0.06),
    row(4, "Blunder", 0.4),
    row(5, "Mistake", 0.15),
    row(9, "Brilliant"),
    row(11, "Great"),
    row(30, "Inaccuracy", 0.07),
  ];
  assert.deepEqual(
    pins(keys, 3).map((r) => r.i),
    [4, 9, 30],
  );
  // With room for all of them every move has one.
  assert.equal(pins(keys, 1).length, keys.length);
  assert.deepEqual(pins([], 3), []);
  // Of two equal labels the dearer one counts.
  assert.deepEqual(
    pins([row(1, "Blunder", 0.3), row(2, "Blunder", 0.5)], 2).map((r) => r.i),
    [2],
  );
});
test("the icons fit in every game of the season", () => {
  for (const s of season()) {
    const keys = s.report!.rows.filter(isKey);
    for (const every of [1, 2, 4, 7]) {
      const kept = pins(keys, every);
      assert.ok(kept.every((r, n) => !n || r.i - kept[n - 1].i >= every));
      assert.equal(!!kept.length, !!keys.length);
    }
  }
});
test("material is counted for White, move by move", () => {
  const { history } = mainTrace(parseGames("1. e4 d5 2. exd5 Qxd5 *")[0]);
  assert.deepEqual(balance(history), [0, 0, 0, 1, 0]);
  assert.deepEqual([3, 0, -2].map(signed), ["+3", "0", "−2"]);
});
test("a line is shown a few moves on, or at its mate", () => {
  const p = position(INITIAL_FEN);
  const long = "e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4".split(" ");
  assert.equal(ahead(p, long).count, 5);
  assert.equal(ahead(p, long).last, "f1b5");
  const mate = "e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7".split(" ");
  assert.equal(ahead(p, mate).count, 7);
  assert.ok(ahead(p, mate).p.isCheckmate());
  // A line that breaks off stays at its last legal move.
  assert.equal(ahead(p, ["e2e4", "e2e4"]).count, 1);
  assert.deepEqual(ahead(p, []).last, undefined);
  // The position it starts from is left as it was.
  assert.equal(p.turn, "white");
});
test("every game has places to look at", () => {
  assert.deepEqual(places([], 60), [10, 20, 30, 40, 50, 60]);
  assert.deepEqual(places([], 60, 3), [20, 40, 60]);
  assert.deepEqual(places([], 12), [4, 8, 12]);
  assert.deepEqual(places([], 2), [1, 2]);
  assert.deepEqual(places([], 0), []);
  // The loudest moves come first, and stops fill up what is missing.
  const keys = [
    row(3, "Inaccuracy", 0.06),
    row(4, "Blunder", 0.4),
    row(9, "Brilliant"),
    row(11, "Great"),
  ];
  assert.deepEqual(places(keys, 60), [5, 10, 12]);
  assert.deepEqual(places(keys.slice(0, 1), 60), [4, 40, 60]);
  assert.deepEqual(places([row(59, "Blunder", 0.4)], 60), [20, 40, 60]);
  const many = Array.from({ length: 9 }, (_, i) => row(i, "Mistake", i / 9));
  assert.deepEqual(places(many, 60), [4, 5, 6, 7, 8, 9]);
  assert.deepEqual(places(many, 60, 3), [7, 8, 9]);
});
test("the moves of a line carry their numbers", () => {
  const white = position("4k3/8/8/8/8/8/8/4K3 w - - 0 14"),
    black = position("4k3/8/8/8/8/8/8/4K3 b - - 0 14");
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => numberAt(white, i)),
    ["14.", "", "15.", ""],
  );
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => numberAt(black, i)),
    ["14...", "15.", "", "16."],
  );
});
