import assert from "node:assert/strict";
import test from "node:test";
import { finish } from "../src/finish";
import { mainTrace, parseGames } from "../src/game";
const ended = (
  result: string,
  said: string,
  you?: "white" | "black",
  moves = "1. e4 e5",
) => {
  const g = parseGames(
    `[Result "${result}"]\n[Termination "${said}"]\n\n${moves} ${result}`,
  )[0];
  return finish(g, mainTrace(g).p, you);
};
test("an end is told from the side of the student", () => {
  assert.equal(
    ended("1-0", "Birch won by resignation", "white"),
    "Won by resignation",
  );
  assert.equal(
    ended("1-0", "Birch won by resignation", "black"),
    "Lost by resignation",
  );
  assert.equal(ended("0-1", "Birch won on time", "white"), "Lost on time");
  assert.equal(ended("0-1", "Birch won on time"), "Black won on time");
  assert.equal(
    ended("1-0", "Birch won - game abandoned", "white"),
    "Won by abandonment",
  );
});
test("every place has its own words for it", () => {
  assert.equal(ended("1-0", "Time forfeit", "white"), "Won on time");
  assert.equal(ended("1-0", "Time out", "black"), "Lost on time");
  assert.equal(ended("1-0", "Normal", "white"), "Won by resignation");
  assert.equal(ended("1/2-1/2", "Draw agreed", "white"), "Drawn by agreement");
  assert.equal(
    ended("1/2-1/2", "Game drawn by repetition"),
    "Drawn by repetition",
  );
  assert.equal(
    ended("1/2-1/2", "Time out · insufficient material", "white"),
    "Drawn for lack of pieces",
  );
  assert.equal(ended("1/2-1/2", "Normal"), "Drawn");
});
test("the board knows better than the words", () =>
  assert.equal(
    ended("0-1", "Normal", "white", "1. f3 e5 2. g4 Qh4#"),
    "Lost by checkmate",
  ));
test("a game without a result has not ended", () =>
  assert.equal(ended("*", ""), ""));
