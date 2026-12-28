import test from "node:test";
import assert from "node:assert/strict";
import { ask, forked, unguarded } from "../src/hints";
import {
  legal,
  mainTrace,
  makeFen,
  parseGames,
  position,
  replay,
  sq,
} from "../src/game";
import type { Puzzle } from "../src/online";
import { after, at, other, passed, pins } from "../src/sense";
import { walk } from "../src/walk";
import { season } from "./season";
/** Lines of three moves out of the sample games, as puzzles. */
const puzzles: Puzzle[] = season().flatMap((s) => {
  const { root } = mainTrace(parseGames(s.pgn)[0]),
    rows = s.report!.rows;
  return rows.flatMap((r) => {
    const pv = rows[r.i + 1]?.best.pv.slice(0, 3) || [];
    if (r.loss < 0.05 || pv.length < 3) return [];
    const { p } = replay({ fen: root.fen, moves: root.moves.slice(0, r.i) });
    return {
      id: s.id + r.i,
      fen: makeFen(p.toSetup()),
      moves: [root.moves[r.i], ...pv],
      rating: 1200,
      themes: ["short", "fork"],
    };
  });
});
test("every question of a hint has its answer on the board", () => {
  const kinds = new Set<string>();
  assert.ok(puzzles.length > 100);
  for (const x of puzzles) {
    const p = after(position(x.fen), x.moves[0]),
      line = x.moves.slice(1),
      h = ask(p, line),
      foe = other(p.turn),
      moves = legal(p),
      squares = h.marks.map((m) => at(m));
    kinds.add(h.kind);
    assert.match(h.text, /^[A-Z].*\?$/);
    assert.doesNotMatch(h.text, /undefined|NaN/);
    assert.ok(h.marks.length);
    const where = x.fen + " " + x.moves.join(" ") + ": " + h.text;
    // The question alone does not give the move away.
    assert.doesNotMatch(h.text, /\b[a-h][1-8]\b/, where);
    const takes = (m: string) =>
      p.board[foe].has(at(m, true)) ||
      (p.board.getRole(at(m)) === "pawn" && m[0] !== m[2]);
    if (h.kind === "loose") {
      const free = unguarded(p, foe).map(sq) as string[];
      assert.ok(free.includes(h.marks[0]), where);
      if (/^Which/.test(h.text)) assert.equal(free.length, 1, where);
    } else if (h.kind === "pin")
      assert.ok(
        pins(p, foe).some((z) => z.to === "king" && z.s === squares[0]),
        where,
      );
    else if (h.kind === "fork") {
      assert.ok(squares.length > 1, where);
      assert.deepEqual(forked(p, line[0]), squares, where);
    } else if (h.kind === "pawn")
      assert.ok(passed(p, p.turn).includes(squares[0]), where);
    else if (h.kind === "quiet") {
      assert.match(h.text, /^No check and no capture/);
      assert.ok(!takes(line[0]), where);
      assert.ok(!after(p, line[0]).isCheck(), where);
    } else if (/exactly one check/.test(h.text))
      assert.equal(
        new Set(
          moves.filter((m) => after(p, m).isCheck()).map((m) => m.slice(0, 4)),
        ).size,
        1,
        where,
      );
    else if (/only one thing/.test(h.text))
      assert.equal(
        new Set(moves.filter(takes).map((m) => m.slice(0, 4))).size,
        1,
        where,
      );
  }
  for (const k of ["loose", "check", "capture", "quiet", "threat"])
    assert.ok(kinds.has(k), k);
});
test("the questions people ask themselves", () => {
  const of = (fen: string, ...line: string[]) => ask(position(fen), line);
  // A free knight, and then one with a guard.
  assert.deepEqual(of("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1", "d1d5"), {
    kind: "loose",
    text: "Which of their pieces has no guard?",
    marks: ["d5"],
  });
  assert.equal(
    of("4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1", "d1d5").kind,
    "capture",
  );
  assert.equal(of("6k1/5ppp/8/8/8/8/8/3RK3 w - - 0 1", "d1d8").kind, "mate");
  assert.deepEqual(of("4k3/8/8/8/8/8/P7/4K3 w - - 0 1", "a2a4"), {
    kind: "pawn",
    text: "Which of your pawns has no enemy pawn in its way?",
    marks: ["a2"],
  });
  // A pawn taken in passing is a capture as well.
  assert.equal(
    of("4k3/5p2/8/3pP3/8/8/8/4K3 w - d6 0 1", "e5d6").kind,
    "capture",
  );
});
test("a walk goes through the whole puzzle with an arrow for each move", () => {
  for (const x of puzzles) {
    const list = walk(x);
    assert.equal(list.length, x.moves.length + 1);
    list.forEach((s, i) => {
      assert.equal(s.at, i);
      assert.equal(s.arrow?.move, x.moves[i]);
      if (s.arrow) assert.equal(s.arrow.tone, i % 2 ? "best" : "threat");
      assert.match(s.text, /^[A-Z].*\.$/i, s.text);
      assert.doesNotMatch(s.text, /undefined|NaN|\.\.|[{}]/, s.text);
    });
  }
});
test("the walk says what was won, and calls no trade a sacrifice", () => {
  const told = (fen: string, moves: string, themes: string[] = []) =>
    walk({ id: "x", fen, moves: moves.split(" "), rating: 1200, themes }).map(
      (s) => s.text,
    );
  const fork = told(
    "2q5/kp4p1/p6p/P1b5/3n2P1/8/3BQP1P/R5K1 w - - 0 29",
    "e2c4 d4f3 g1g2 f3d2",
    ["endgame", "fork", "short"],
  );
  assert.equal(fork[0], "They played Qc4.");
  assert.match(fork[3], /^Nxd2 wins their bishop/);
  assert.equal(
    fork[4],
    "That wins a piece. Fork: One piece attacks two targets at once.",
  );
  // Taking back wins nothing.
  assert.equal(
    told("3r2k1/5ppp/8/3r4/8/8/5PPP/3R2K1 w - - 0 1", "d1d5 d8d5").at(-1),
    "That is the whole line.",
  );
  const mate = told("6k1/5ppp/8/8/8/8/r7/3RK3 b - - 0 1", "a2b2 d1d8");
  assert.equal(mate[2], "And that is checkmate.");
  // A rook given for a pawn is an offer. A bishop for a knight is not.
  assert.match(
    told("6k1/5p1p/8/8/8/8/1q4PP/5R1K b - - 0 1", "b2a2 f1f7 g8f7")[1],
    /They may take the rook/,
  );
  assert.doesNotMatch(
    told(
      "r1b1kb1r/1p1p1ppp/2n1pn2/qBP5/4P3/p1N1B3/PPP2PPP/R2QK1NR b KQkq - 0 7",
      "h7h6 b5c6 b7c6",
    )[1],
    /may take/,
  );
});
