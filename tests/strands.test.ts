import test from "node:test";
import assert from "node:assert/strict";
import { branch, makePgn, parseGames, trace } from "../src/game";
import { startOf, strands } from "../src/strands";
import { written } from "../src/notation";
const start = { turn: "white", fullmoves: 1 } as const;
/** Every line as it is printed, with a dash for each step it stands in. */
const printed = (pgn: string) =>
  [...strands(parseGames(pgn)[0])].flatMap(([ply, list]) =>
    list.map(
      (s) =>
        ply +
        " " +
        "-".repeat(s.depth) +
        written(
          startOf(start, s.from),
          s.moves.map((m) => m.san),
        ),
    ),
  );
test("lines stand below the move they replace, lines of lines below them", () => {
  assert.deepEqual(
    printed(
      "1. e4 (1. d4 d5 2. c4) (1. c4) 1... e5 (1... c5 2. Nf3 (2. Nc3 Nc6 (2... d6)) 2... d6 3. d4) 2. Nf3 *",
    ),
    [
      "0 1. d4 d5 2. c4",
      "0 1. c4",
      "1 1... c5 2. Nf3 d6 3. d4",
      "1 -2. Nc3 Nc6",
      "1 --2... d6",
    ],
  );
  assert.deepEqual(printed("1. e4 e5 *"), []);
});
test("every path leads to its move", () => {
  const g = parseGames(
    "1. e4 e5 (1... c5 2. Nf3 (2. Nc3 Nc6) 2... d6) 2. Nf3 (2. f4 exf4) *",
  )[0];
  let seen = 0;
  for (const list of strands(g).values())
    for (const s of list)
      s.moves.forEach(({ san, path }, i) => {
        assert.equal(trace(g, path).nodes.at(-1)!.data.san, san);
        assert.equal(path.length, s.from + i + 1);
        seen++;
      });
  assert.equal(seen, 7);
});
test("a line after the last move does not repeat that move", () => {
  // The way keeping.ts notes a move after the end of a finished game.
  const pgn = "1. e4 e5 2. Nf3 Nc6 ( 2... Nc6 3. Bb5 a6 ) 1-0";
  assert.deepEqual(printed(pgn), ["3 3. Bb5 a6"]);
  const g = parseGames(pgn)[0],
    [[, [line]]] = strands(g);
  assert.equal(trace(g, line.moves[0].path).nodes.at(-1)!.data.san, "Bb5");
});
test("a new move of the student shows up, also after saving", () => {
  const g = parseGames("1. e4 e5 2. Nf3 *")[0];
  branch(g, branch(g, [0], "c7c5"), "g1f3");
  assert.deepEqual(printed(makePgn(g)), ["1 1... c5 2. Nf3"]);
});
test("numbers hold when Black began", () => {
  const black = { turn: "black", fullmoves: 20 } as const;
  assert.deepEqual(startOf(black, 0), black);
  assert.deepEqual(startOf(black, 1), { turn: "white", fullmoves: 21 });
  assert.deepEqual(startOf(black, 2), { turn: "black", fullmoves: 21 });
});
