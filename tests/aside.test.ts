// The coach beside a bot game: when he speaks, and that what he says is so.
import assert from "node:assert/strict";
import test from "node:test";
import { thrown, warning } from "../src/aside";
import { position } from "../src/game";
import type { Line } from "../src/shared";

const line = (
  score: { cp?: number; mate?: number },
  ...pv: string[]
): Line => ({
  pv,
  depth: 12,
  nodes: 1,
  tb: 0,
  ...score,
});
const warn = (fen: string, move: string, best: Line, reply: Line) =>
  warning(position(fen), move, best, reply, 1200, "Pip");
const start = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2";

test("he is silent unless a move is a real blunder", () => {
  const best = line({ cp: 40 }, "g1f3", "b8c6");
  assert.equal(warn(start, "g1f3", best, line({ cp: 600 }, "d7d5")), undefined);
  // An inaccuracy, and a mistake that is still no blunder.
  assert.equal(warn(start, "a2a3", best, line({ cp: 20 }, "g8f6")), undefined);
  assert.equal(warn(start, "f2f3", best, line({ cp: 90 }, "g8f6")), undefined);
  // In a lost position there is nothing left to save.
  assert.equal(
    warn(start, "a2a3", line({ cp: -900 }, "g1f3"), line({ cp: 1200 }, "g8f6")),
    undefined,
  );
  assert.ok(warn(start, "d1g4", best, line({ cp: 700 }, "d7d5", "g4d1")));
});
test("a piece that can be taken is named, with its square", () => {
  // The queen goes where the knight takes her.
  const fen =
      "rnbqkb1r/pppp1ppp/5n2/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 3",
    text = warn(
      fen,
      "d1g4",
      line({ cp: 30 }, "g1f3"),
      line({ cp: 900 }, "f6g4", "h2h3", "g4f6"),
    )!;
  assert.match(text, /queen/);
  assert.match(text, /g4/);
  // A bishop under attack that stays where it is.
  const left = warn(
    "rnbqkbnr/2pp1ppp/p7/1p2p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4",
    "a2a3",
    line({ cp: 40 }, "c4b3"),
    line({ cp: 350 }, "b5c4", "f3e5", "g8f6"),
  )!;
  assert.match(left, /bishop on c4/);
  // He never says the move that would have been right.
  assert.doesNotMatch(left, /b3/);
});
test("mate comes before everything else", () => {
  const fen = "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2";
  assert.match(
    warn(fen, "g2g4", line({ cp: -40 }, "e2e4"), line({ mate: 1 }, "d8h4"))!,
    /mate/,
  );
});
test("a won game is not given away by a stalemate", () => {
  const won = line({ mate: 1 }, "g4g7");
  assert.match(thrown("Stalemate", won, 1200, "Pip")!, /no legal move/);
  assert.match(thrown("Threefold repetition", won, 1200, "Pip")!, /third/);
  // A draw is no loss when there was nothing to win, and a mate never is.
  for (const cp of [0, 60, -500])
    assert.equal(
      thrown("Stalemate", line({ cp }, "g4g7"), 1200, "Pip"),
      undefined,
    );
  assert.equal(thrown("Checkmate", won, 1200, "Pip"), undefined);
});
test("one sentence, whatever the reason", () => {
  for (const text of [
    warn(
      start,
      "d1g4",
      line({ cp: 40 }, "g1f3"),
      line({ cp: 700 }, "d7d5", "g4d1"),
    ),
    warn(start, "a2a3", line({ cp: 900 }, "g1f3"), line({ cp: 0 }, "g8f6")),
  ]) {
    assert.ok(text);
    assert.equal(text.match(/[.?!](\s|$)/g)?.length, 1, text);
    assert.ok(!/g1|f3|Nf3/.test(text), text);
  }
});
