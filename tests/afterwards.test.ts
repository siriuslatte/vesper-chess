// What an opponent says after a game, checked against games whose story is known.
import assert from "node:assert/strict";
import test from "node:test";
import { recount } from "../src/afterwards";
import {
  advance,
  agree,
  flag,
  newMatch,
  resign,
  type Match,
} from "../src/match";
import type { Mood } from "../src/shared";

const game = (moves: string, side: "White" | "Black" = "White", clock = 0) =>
  moves.split(" ").reduce((m, u) => advance(m, u, 0), {
    ...newMatch("bear", side, clock),
    id: "story",
  } as Match);
const moods = (list: Record<number, [number, number]>) =>
  new Map<number, Mood>(
    Object.entries(list).map(([k, [top, picked]]) => [+k, { top, picked }]),
  );
// The student loses the queen on g4: 1.e4 e5 2.Nc3 Nf6 3.Qg4 Nxg4 4.h3 Nf6
const queen = "e2e4 e7e5 b1c3 g8f6 d1g4 f6g4 h2h3 g4f6";

test("nothing to tell before the end or without a story", () => {
  assert.equal(recount(game(queen), new Map()), "");
  assert.equal(recount(resign(game("e2e4 e7e5")), new Map()), "");
});
test("the move that lost the game is named, with what it cost", () => {
  const text = recount(
    resign(game(queen)),
    moods({ 3: [-20, -20], 5: [900, 900], 7: [900, 900] }),
  );
  assert.match(text, /3\. Qg4/);
  assert.match(text, /a queen/);
  assert.doesNotMatch(text, /My mistake|I went wrong/);
});
test("its own mistake is owned", () => {
  // The same with colors reversed: the opponent has White and gives the queen.
  const text = recount(
    resign(game(queen, "Black"), "White"),
    moods({ 0: [30, 30], 2: [30, 30], 4: [30, -900], 6: [-900, -900] }),
  );
  assert.match(text, /(My mistake was|I went wrong with) 3\. Qg4/);
  assert.match(text, /That gave you a queen/);
});
test("without searches the pieces still tell it", () => {
  const text = recount(resign(game(queen)), new Map());
  assert.match(text, /^I won a queen around move \d+\.$/);
});
test("a resignation in a level game, and a clock that decides alone", () => {
  const level = game("e2e4 e7e5 g1f3 b8c6");
  assert.match(
    recount(resign(level), moods({ 3: [0, 0] })),
    /when you resigned|a little early/,
  );
  assert.doesNotMatch(
    recount(resign(level), moods({ 3: [900, 900] })),
    /resigned/,
  );
  const timed = game("e2e4 e7e5 g1f3 b8c6", "White", 5);
  assert.match(
    recount(flag(timed), moods({ 3: [-500, -500] })),
    /On the board you were better/,
  );
});
test("a draw remembers who was winning, or that nobody was", () => {
  const m = game("e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1 g8f6");
  assert.match(
    recount(agree(m), moods({ 3: [500, 500], 5: [0, 0] })),
    /I thought I was winning/,
  );
  assert.equal(recount(agree(m), moods({ 3: [10, 10] })), "");
});
