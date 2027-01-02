import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { exercisesIn, mine, seconds } from "../src/games";
import { slips } from "../src/mistakes";
import type { Study } from "../src/store";
import { season, STUDENT } from "./season";
const book = Array.from("abcde", (k) =>
  readFileSync("assets/" + k + ".tsv", "utf8").trim(),
).join("\n");
test("the student's games are read with opening, clocks and result", () => {
  const items = season(),
    games = mine(items, STUDENT, book);
  assert.equal(games.length, 30);
  assert.ok(games.every((g, i) => !i || g.date >= games[i - 1].date));
  for (const g of games) {
    assert.equal(g.clocks.length, g.sans.length);
    assert.equal(g.rows.length, g.sans.length);
    assert.ok(g.opening.startsWith(g.family) && g.family);
    assert.ok(g.base && g.plus !== undefined && g.speed);
    assert.ok(g.score !== undefined && g.elo && g.foeElo);
    assert.ok(g.accuracy! > 20 && g.accuracy! <= 100);
    assert.ok(g.rating === undefined || g.rating >= 100);
    assert.notEqual(g.foe, STUDENT);
  }
  // The same games again come from memory, and a lost review is noticed.
  assert.equal(mine(items, STUDENT, book)[0].sans, games[0].sans);
  const [first] = items.filter((s) => s.id === games[0].id);
  delete first.report;
  assert.deepEqual(mine(items, STUDENT, book)[0].rows, []);
  assert.equal(mine(items, STUDENT, book)[0].accuracy, undefined);
});
test("a pasted game counts on the day it was played", () => {
  const added = new Date(2026, 6, 15, 18).getTime(),
    noon = (y: number, m: number, d: number) =>
      new Date(y, m - 1, d, 12).getTime(),
    [one] = season(),
    dated = (tag: string, over: object = {}) => {
      const pgn = one.pgn.replace(/\[Date "[^"]*"\]/, tag);
      return mine(
        [
          {
            ...one,
            id: tag + JSON.stringify(over),
            pgn,
            original: pgn,
            date: added,
            source: undefined,
            ...over,
          },
        ],
        STUDENT,
        book,
      )[0].date;
    };
  assert.equal(dated('[Date "2019.03.01"]'), noon(2019, 3, 1));
  assert.equal(dated('[Date "2026.07.14"]'), noon(2026, 7, 14));
  // A day that is not known, that does not exist or that is still to come.
  for (const day of ["2019.??.??", "2019.02.31", "2019.13.01", "2026.07.16"])
    assert.equal(dated(`[Date "${day}"]`), added, day);
  assert.equal(dated(""), added);
  // Games of an account and bot games know the moment, whatever the tag says.
  const source = { site: "chess.com", id: "x" };
  assert.equal(dated('[Date "2019.03.01"]', { source }), added);
  const match = { bot: "otter", side: one.own, result: "1-0" };
  assert.equal(dated('[Date "2019.03.01"]', { match }), added);
});
test("a game changes sides when the student says so", () => {
  const { own, source, ...game } = season()[0],
    s: Study = { ...game, id: "claimed" };
  assert.equal(mine([s], "", book).length, 0);
  for (const side of ["White", "Black"] as const) {
    // The app writes it into the same game.
    s.own = side;
    assert.equal(mine([s], "", book)[0].white, side === "White");
  }
});
test("exercises are known in every game, however many there are", () => {
  const items = season(),
    many = Array.from({ length: 6 }, (_, n) =>
      items.map((s) => ({ ...s, id: s.id + "-" + n })),
    ).flat(),
    ids = exercisesIn(mine(many, STUDENT, book));
  assert.deepEqual(
    [...ids].sort(),
    many
      .flatMap((s) => slips([s], STUDENT))
      .map((x) => x.id)
      .sort(),
  );
  assert.ok(ids.size > slips(many, STUDENT).length);
});
test("clocks are read as games write them", () => {
  assert.equal(seconds("0:03:00"), 180);
  assert.equal(seconds("1:02:03.5"), 3723.5);
  assert.equal(seconds("x"), undefined);
});
