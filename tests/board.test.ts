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

test("arrows grow towards their head and a knight's flows around its corner", () => {
  const points = (d: string) =>
    [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)(?=[A-Z ]|$)/g)].map((m) => [
      +m[1],
      +m[2],
    ]);
  // Straight up the board: thin at the tail, wider before the head.
  const up = points(arrow([1.5, 7.5], [1.5, 3.5]));
  const wide = (from: number, to: number) =>
    Math.max(
      ...up
        .filter(([, y]) => y > from && y < to)
        .map(([x]) => Math.abs(x - 1.5)),
    );
  assert.ok(wide(7, 7.4) < 0.07);
  assert.ok(wide(3.5, 4) > 0.2);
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
    const all = points(arrow([4, 4], [4 + dx, 4 + dy])),
      near = (x: number, y: number) =>
        Math.min(...all.map((p) => Math.hypot(p[0] - x, p[1] - y)));
    assert.ok(near(4 + dx, 4 + dy) < 0.05, "ends on its square");
    // The long leg first: it comes by the corner without a sharp turn.
    const [x, y] = Math.abs(dx) > Math.abs(dy) ? [4 + dx, 4] : [4, 4 + dy];
    assert.ok(near(x, y) < 0.4 && near(x, y) > 0.05);
  }
});
