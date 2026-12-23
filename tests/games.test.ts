import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mine, seconds } from "../src/games";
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
test("clocks are read as games write them", () => {
  assert.equal(seconds("0:03:00"), 180);
  assert.equal(seconds("1:02:03.5"), 3723.5);
  assert.equal(seconds("x"), undefined);
});
