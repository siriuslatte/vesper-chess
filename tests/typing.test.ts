import test from "node:test";
import assert from "node:assert/strict";
import { INITIAL_FEN, legal, position, sans } from "../src/game";
import { planned, premoves } from "../src/premove";
import { begins, read, typable } from "../src/typing";
import { season } from "./season";
const at = (fen: string) => {
  const p = position(fen);
  return (text: string) => read(text, p.board, legal(p));
};
/** The move that is played while someone types, and how much it took. */
function entered(
  text: string,
  look: (text: string) => ReturnType<typeof read>,
) {
  for (let n = 1; n <= text.length; n++) {
    const { now } = look(text.slice(0, n));
    if (now) return [now, text.slice(0, n)];
  }
}
test("moves as written and from square to square", () => {
  const start = at(INITIAL_FEN);
  for (const [text, uci] of [
    ["e4", "e2e4"],
    ["Nf3", "g1f3"],
    ["nf3", "g1f3"],
    ["Ngf3", "g1f3"],
    ["g1f3", "g1f3"],
    ["e2-e4", "e2e4"],
    ["f4", "f2f4"],
    ["f3", "f2f3"],
    ["E4", "e2e4"],
    ["b3", "b2b3"],
  ])
    assert.deepEqual(entered(text, start), [uci, text], text);
  // Half a move waits, and what is no move says so.
  assert.deepEqual(start("f"), { names: [], fits: true, enter: undefined });
  for (const text of ["Ne4", "Re", "Qx", "e5", "h1h2"])
    assert.equal(start(text).fits, false, text);
  // Enter plays the only move that is left.
  assert.equal(start("Na").enter, "b1a3");
  assert.equal(start("N").enter, undefined);
});
test("captures, with a pawn or a bishop on the b-file", () => {
  const both = at("4k3/8/8/8/2n5/1P1B4/8/4K3 w - - 0 1"),
    bishop = at("4k3/8/8/8/2n5/3B4/8/4K3 w - - 0 1");
  assert.equal(both("Bxc4").now, "d3c4");
  // A small b may be either, so nothing moves by itself.
  const either = both("bxc4");
  assert.equal(either.now, undefined);
  assert.equal(either.pause, undefined);
  assert.equal(either.enter, "b3c4");
  assert.deepEqual(either.names.sort(), ["Bxc4", "bxc4"]);
  assert.equal(bishop("bxc4").now, "d3c4");
  assert.equal(both("b4").now, "b3b4");
  // En passant is written like any capture.
  const past = at("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
  assert.equal(past("exd6").now, "e5d6");
  assert.equal(past("ed6").now, "e5d6");
});
test("two pieces for one square", () => {
  const knights = at("4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1"),
    asked = knights("Nd2");
  assert.equal(asked.now, undefined);
  assert.equal(asked.enter, undefined);
  assert.deepEqual(asked.names.sort(), ["Nbd2", "Nfd2"]);
  assert.equal(knights("Nbd2").now, "b1d2");
  assert.equal(knights("Nd2f").now, "f3d2");
  const rooks = at("4k3/8/8/R7/8/8/8/R3K3 w - - 0 1");
  assert.deepEqual(rooks("Ra3").names.sort(), ["R1a3", "R5a3"]);
  assert.equal(rooks("R5a3").now, "a5a3");
  assert.equal(rooks("Ra35").now, "a5a3");
});
test("castling waits for the long side", () => {
  const p = at("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  for (const text of ["O-O", "0-0", "oo"]) {
    assert.equal(p(text).now, undefined);
    assert.equal(p(text).pause, "e1g1");
  }
  assert.equal(p("O-O-O").now, "e1c1");
  assert.equal(p("e1g1").now, "e1g1");
  // Someone who writes the long one where only the short one is legal must
  // not get the short one.
  const short = at("4k3/8/8/8/8/8/8/4K2R w K - 0 1");
  assert.equal(short("O-O").now, undefined);
  assert.equal(short("O-O").pause, "e1g1");
  assert.equal(short("O-O-O").fits, false);
});
test("a pawn on the last rank asks what it becomes", () => {
  const p = at("3r3k/4P3/8/8/8/8/8/4K3 w - - 0 1");
  assert.equal(p("e8").promotions?.length, 4);
  assert.equal(p("e8").now, undefined);
  assert.equal(p("e8=Q").now, "e7e8q");
  assert.equal(p("e7e8n").now, "e7e8n");
  assert.equal(p("exd8R").now, "e7d8r");
  assert.equal(p("ed8").promotions?.length, 4);
});
test("premoves are read from the board as planned", () => {
  const p = position(
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
    ),
    plan = planned(p, ["g1f3"]);
  const look = (text: string) =>
    read(text, plan.board, premoves(plan, "white"));
  assert.equal(look("Bc4").now, "f1c4");
  assert.equal(look("Ng5").now, "f3g5");
  // It can only become a queen, but "=Q" may still follow.
  const last = position("7k/8/4P3/8/8/8/8/4K3 b - - 0 1"),
    next = planned(last, ["e6e7"]);
  assert.equal(read("e8", next.board, premoves(next, "white")).pause, "e7e8q");
});
test("every move of thirty games can be typed as it is written", () => {
  let count = 0;
  for (const s of season()) {
    const p = position(INITIAL_FEN);
    for (const r of s.report!.rows) {
      const uci = r.actual.pv[0],
        [san] = sans(p, [uci]),
        moves = legal(p);
      for (const text of [san, uci]) {
        assert.ok([...text].every((c) => typable.test(c)));
        assert.ok(begins.test(text[0]));
        const look = (x: string) => read(x, p.board, moves),
          got = entered(text, look);
        // It is played on the way, or stands there when all is typed.
        assert.equal(got ? got[0] : look(text).enter, uci, san);
      }
      p.play({
        from: "abcdefgh".indexOf(uci[0]) + 8 * (+uci[1] - 1),
        to: "abcdefgh".indexOf(uci[2]) + 8 * (+uci[3] - 1),
        ...(uci[4] ? { promotion: "queen" as const } : {}),
      });
      count++;
    }
  }
  assert.ok(count > 1500);
});
