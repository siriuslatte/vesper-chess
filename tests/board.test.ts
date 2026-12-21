import test from "node:test";
import assert from "node:assert/strict";
import { parseBoardFen, makePiece } from "chessops/fen";
import { parseSquare } from "chessops/util";
import { slides } from "../src/slides";
import { arrow } from "../src/arrow";
const squares = (fen: string) =>
  new Map(
    [...parseBoardFen(fen).unwrap()].map(
      ([n, p]) => [n, makePiece(p)] as const,
    ),
  );
const at = (s: string) => parseSquare(s)!;
test("moves, captures and castling slide from the right squares", () => {
  assert.deepEqual(
    slides(squares("8/8/8/8/8/8/4P3/8"), squares("8/8/8/8/4P3/8/8/8")),
    [{ from: at("e2"), to: at("e4") }],
  );
  assert.deepEqual(
    slides(squares("8/8/8/3p4/4P3/8/8/8"), squares("8/8/8/3P4/8/8/8/8")),
    [{ from: at("e4"), to: at("d5") }],
  );
  const castle = slides(
    squares("8/8/8/8/8/8/8/4K2R"),
    squares("8/8/8/8/8/8/8/5RK1"),
  );
  assert.deepEqual(
    castle.sort((a, b) => a.to - b.to),
    [
      { from: at("h1"), to: at("f1") },
      { from: at("e1"), to: at("g1") },
    ],
  );
});
test("long jumps do not animate", () => {
  assert.deepEqual(
    slides(
      squares("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"),
      squares("8/5k2/8/2q5/3n4/6PK/8/4R3"),
    ).length,
    0,
  );
});

test("knight arrows turn a corner and other arrows stay straight", () => {
  const points = (d: string) =>
    d
      .slice(1, -1)
      .split("L")
      .map((p) => p.split(" ").map(Number));
  // Straight arrows have seven points. The bend adds one on each side.
  assert.equal(points(arrow([0.5, 0.5], [4.5, 4.5])).length, 7);
  assert.equal(points(arrow([1.5, 7.5], [1.5, 5.5])).length, 7);
  for (const [dx, dy] of [
    [1, 2],
    [2, 1],
    [-1, 2],
    [-2, -1],
    [1, -2],
    [2, -1],
    [-1, -2],
    [-2, 1],
  ]) {
    const all = points(arrow([4, 4], [4 + dx, 4 + dy]));
    assert.equal(all.length, 9);
    const tip = all[4];
    assert.ok(Math.hypot(tip[0] - 4 - dx, tip[1] - 4 - dy) < 0.05);
    // The outline reaches the square two steps along the long leg.
    const corner = Math.abs(dx) > Math.abs(dy) ? [4 + dx, 4] : [4, 4 + dy];
    assert.ok(
      all.some((p) => Math.hypot(p[0] - corner[0], p[1] - corner[1]) < 0.15),
    );
  }
});
