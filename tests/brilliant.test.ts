// Brilliant moves: a piece offered where it moved to, or left to be taken
// elsewhere, against trades and threats that only look like offers.
import test from "node:test";
import assert from "node:assert/strict";
import type { Chess } from "chessops/chess";
import { explain } from "../src/explain";
import {
  legal,
  mainTrace,
  parseGames,
  play,
  position,
  replay,
  sans,
  terminal,
} from "../src/game";
import { acceptance, facts, given, review, type Row } from "../src/review";
import { defaults, presets, type Info } from "../src/shared";
/** The position after some moves, and the one before the last of them. */
function after(pgn: string) {
  const { history } = mainTrace(parseGames(pgn + " *")[0]);
  return { p: history.at(-1)!, earlier: history.at(-2)! };
}
/** A line as a player writes it, in the notation of the engine. */
function line(p: Chess, moves: string) {
  const q = p.clone();
  return moves.split(" ").map((san) => {
    const m = legal(q).find((m) => sans(q, [m])[0] === san);
    assert.ok(m, san + " is not legal");
    play(q, m);
    return m;
  });
}
const trap = "1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6",
  fischer =
    "1. Nf3 Nf6 2. c4 g6 3. Nc3 Bg7 4. d4 O-O 5. Bf4 d5 6. Qb3 dxc4 7. Qxc4 c6 8. e4 Nbd7 9. Rd1 Nb6 10. Qc5 Bg4 11. Bg5 Na4 12. Qa3 Nxc3 13. bxc3 Nxe4 14. Bxe7 Qb6 15. Bc4 Nxc3 16. Bc5 Rfe8+ 17. Kf1",
  rubinstein =
    "1. d4 d5 2. Nf3 e6 3. e3 c5 4. c4 Nc6 5. Nc3 Nf6 6. dxc5 Bxc5 7. a3 a6 8. b4 Bd6 9. Bb2 O-O 10. Qd2 Qe7 11. Bd3 dxc4 12. Bxc4 b5 13. Bd3 Rd8 14. Qe2 Bb7 15. O-O Ne5 16. Nxe5 Bxe5 17. f4 Bc7 18. e4 Rac8 19. e5 Bb6+ 20. Kh1 Ng4 21. Be4 Qh4 22. g3";
test("a queen left to be taken is a sacrifice", () => {
  for (const [pgn, moves, square] of [
    // Légal's mate.
    [trap, "Nxe5 Bxd1 Bxf7+ Ke7 Nd5#", "d1"],
    // Byrne against Fischer, New York 1956.
    [fischer, "Be6 Bxb6 Bxc4+ Kg1 Ne2+", "b6"],
    // Rotlewi against Rubinstein, Lodz 1907.
    [rubinstein, "Rxc3 gxh4 Rd2 Qxd2 Bxe4+", "h4"],
  ]) {
    const { p, earlier } = after(pgn),
      pv = line(p, moves);
    assert.equal(facts(p, pv, earlier).sac, true, moves);
    assert.equal(pv[1].slice(2, 4), square);
  }
});
test("an offer the engine declines is found on the board", () => {
  const { p, earlier } = after(trap),
    // Black does better to take the knight, and the engine shows that.
    pv = line(p, "Nxe5 dxe5 Qxg4 Nf6 Qe2");
  assert.equal(facts(p, pv, earlier).sac, true);
  // The knight is taken there, but the queen is the larger offer.
  assert.equal(acceptance(p, pv[0], pv[1], earlier), "g4d1");
  assert.equal(acceptance(p, pv[0], "g4d1", earlier), undefined);
});
test("an offer in a short first line gets a deeper look", async () => {
  // The rook is all there is to take, and the king would take back.
  const fen = "8/5ppk/7p/8/8/8/2n2PPP/4RK2 w - - 0 1",
    asked = async (move: string, pv: string[]) => {
      const budgets: number[] = [];
      await review(
        parseGames('[FEN "' + fen + '"]\n\n1. ' + move + " *")[0],
        new Set(),
        { ...defaults, preset: "Balanced" },
        async ({ budget }) => {
          budgets.push(budget);
          const line = { depth: 12, tb: 0, nodes: budget };
          return {
            lines: [
              { ...line, pv, cp: 60 },
              { ...line, pv: ["f2f3", "c2e1"], cp: 50 },
            ],
            info: {} as Info,
            cached: false,
          };
        },
        () => {},
      );
      return [...new Set(budgets)];
    };
  // The first look breaks off when the rook is taken.
  assert.deepEqual(await asked("h3", ["h2h3", "c2e1"]), presets.Balanced.sf);
  assert.deepEqual(await asked("Re7", ["e1e7", "h7g6"]), [
    presets.Balanced.sf[0],
  ]);
});
test("nothing is offered by a move that ends the game", async () => {
  // An engine that thinks the moves of the game are the only good ones, and
  // refuses a position without a future like ours.
  const reviewed = (fen: string, moves: string) => {
    const game = parseGames('[FEN "' + fen + '"]\n\n' + moves)[0],
      { root } = mainTrace(game);
    return review(
      game,
      new Set(),
      { ...defaults, preset: "Max" },
      async (q) => {
        const { p, history } = replay(q.root),
          best = root.moves[q.root.moves.length],
          rest = legal(p).filter((m) => m !== best);
        if (!q.continuation) assert.equal(terminal(p, history), "");
        return {
          lines: (q.only ? [q.only] : [best, ...rest].filter(Boolean))
            .slice(0, q.pv)
            .map((m) => ({
              pv: [m],
              cp: m === best ? 0 : -900,
              depth: 12,
              tb: 0,
              nodes: 1000,
            })),
          info: {} as Info,
          cached: false,
        };
      },
      () => {},
    );
  };
  // The knight gives itself up for the last pawn, and nobody can win.
  const [last] = await reviewed(
    "8/8/8/5K2/8/8/pk6/2N5 w - - 0 60",
    "60. Nxa2 1/2-1/2",
  );
  assert.equal(last.label, "Great");
  assert.equal(last.acceptance, undefined);
  assert.doesNotMatch(last.tags.join(), /sacrifice/);
  // The rook can be taken every time, until the game is a draw.
  const rows = await reviewed(
    "6k1/8/4p3/8/8/8/6PP/3R2K1 w - - 0 1",
    "1. Rd5 Kh8 2. Rd1 Kg8 3. Rd5 Kh8 4. Rd1 Kg8 5. Rd5 1/2-1/2",
  );
  assert.equal(rows[0].label, "Brilliant");
  assert.deepEqual(rows[0].acceptance, ["d1d5", "e6d5"]);
  assert.notEqual(rows[8].label, "Brilliant");
  assert.equal(rows[8].acceptance, undefined);
});
test("the piece that moves is on offer when it can be taken", () => {
  const p = position("2kr3r/pp1n1ppp/2p5/5q2/2B2B2/5Q2/8/6K1 w - - 0 1");
  assert.equal(facts(p, line(p, "Qxc6+ bxc6 Ba6#")).sac, true);
  assert.equal(acceptance(p, "f3c6"), "b7c6");
  // Winning the pawn back on that square does not undo the offer.
  const greek = position(
    "r1bq1rk1/ppp2ppp/2n1p3/3pP3/3P4/3B1N2/PPP2PPP/R2QK2R w KQ - 0 1",
  );
  assert.equal(facts(greek, line(greek, "Bxh7+ Kxh7 Ng5+")).sac, true);
  // It is a sacrifice whether or not the other side takes.
  assert.equal(facts(greek, line(greek, "Bxh7+ Kh8 Ng5")).sac, true);
  // A bishop for a knight is a trade.
  assert.equal(
    facts(position("4k3/2p5/3n4/8/8/8/8/2B1K3 w - - 0 1"), [
      "c1a3",
      "e8d7",
      "a3d6",
    ]).sac,
    false,
  );
  const swap = position("4k3/2p5/3n4/8/5B2/8/8/4K3 w - - 0 1");
  assert.equal(facts(swap, line(swap, "Bxd6 cxd6 Kd2")).sac, false);
});
test("a way out of check offers nothing", () => {
  // The queen steps in between and can be taken, as the check demands.
  const p = position("4k2r/8/8/8/8/8/3Q1PPP/r5K1 w k - 0 1");
  assert.equal(facts(p, line(p, "Qd1 Rxd1#")).sac, false);
});
test("a move that wins as much as it leaves is a trade", () => {
  const p = position("6k1/5ppp/8/2r5/4N1b1/8/5PPP/3R2K1 w - - 0 1");
  assert.equal(facts(p, line(p, "Nxc5 Bxd1 h3 Kf8 Kh2")).sac, false);
  assert.equal(acceptance(p, "e4c5"), undefined);
  // Without the rook on c5 the same move gives one away.
  const gift = position("6k1/5ppp/8/2p5/4N1b1/8/5PPP/3R2K1 w - - 0 1");
  assert.equal(
    facts(gift, line(gift, "Nxc5 Bxd1 h3 Kf8 Kh2")).sac,
    true,
    "the check itself works",
  );
});
test("a piece that is lost in any case is no sacrifice", () => {
  // The knight attacks one rook, or both of them at once.
  const one = position("8/5ppk/7p/8/8/8/2n2PPP/4R1K1 w - - 0 1"),
    both = position("8/5ppk/7p/8/8/8/2n2PPP/R3R1K1 w - - 0 1");
  assert.equal(acceptance(one, "h2h3"), "c2e1");
  assert.equal(acceptance(both, "h2h3"), undefined);
});
test("a piece is offered once, not on every move it stays there", () => {
  const board = "rn1qkbnr/1pp2p1p/p2p2p1/4N3/2B1P1b1/2N5/PPPP1PPP/R1BQK2R",
    p = position(board + " w KQkq - 0 1"),
    pv = line(p, "h3 Bxd1 Bxf7+ Ke7 Nd5#");
  assert.equal(facts(p, pv).sac, true);
  assert.equal(facts(p, pv, position(board + " b KQkq - 0 1")).sac, false);
});
test("a rook left while another rook is attacked is a trade", () => {
  // Black can take on a1, and the bishop then takes on b7.
  const both = position("6k1/1r3pbp/6p1/8/8/8/4B2P/R5K1 w - - 0 1"),
    one = position("6k1/3r1pbp/6p1/8/8/8/4B2P/R5K1 w - - 0 1");
  assert.equal(facts(both, line(both, "Bf3 Bxa1 Bxb7")).sac, false);
  assert.equal(facts(one, line(one, "Bf3 Bxa1 h3")).sac, true);
});
test("a capture that is not legal takes nothing", () => {
  // The knight can take the rook, unless it is pinned to its king.
  const free = position("4k3/4n3/8/3R4/8/8/P7/5RK1 w - - 0 1"),
    pinned = position("4k3/4n3/8/3R4/8/8/P7/4R1K1 w - - 0 1");
  assert.equal(acceptance(free, "a2a3"), "e7d5");
  assert.equal(acceptance(pinned, "a2a3"), undefined);
  // The bishop can take the rook, but not while its king is in check.
  const p = position("4k3/8/8/8/1b6/8/3R4/1Q4K1 w - - 0 1");
  assert.equal(acceptance(p, "g1h1"), "b4d2");
  assert.equal(acceptance(p, "b1e4"), undefined);
});
test("a pawn that promotes costs no more than a pawn", () => {
  // The rook behind it can be taken, but the new queen is worth more.
  const behind = position("8/P4ppk/7p/8/8/2b5/5PPP/R5K1 w - - 0 1");
  assert.equal(acceptance(behind, "a7a8q"), undefined);
  assert.equal(acceptance(behind, "h2h3"), "c3a1");
  // The new queen itself is taken.
  const taken = position("8/Pb3ppk/7p/8/8/8/5PPP/6K1 w - - 0 1");
  assert.equal(acceptance(taken, "a7a8q"), undefined);
  assert.equal(facts(taken, line(taken, "a8=Q Bxa8 h3 Kg8 Kh2")).sac, false);
});
test("the coach names the piece that is offered and marks its square", () => {
  const { p } = after(trap),
    pv = line(p, "Nxe5 Bxd1 Bxf7+ Ke7 Nd5#"),
    row = {
      i: 8,
      white: true,
      engine: "sf",
      label: "Brilliant",
      best: { pv, cp: null, mate: 3 },
      actual: { pv, cp: null, mate: 3 },
      loss: 0,
      gap: 0.3,
      a: 1,
      b: 1,
      tags: [],
      marks: [],
    } as unknown as Row;
  assert.equal(given(row), "d1");
  const { why } = explain(p, row, "g6", undefined, undefined, "white");
  assert.match(why, /^You leave your queen on d1 to be taken\./);
  assert.match(why, /After Bxd1, Bxf7\+ forces mate\./);
  assert.equal(given({ ...row, label: "Best" }), undefined);
  // When the engine declines, the line that takes says what was offered.
  const declined = {
    ...row,
    actual: { ...row.actual, pv: line(p, "Nxe5 dxe5 Qxg4") },
    acceptance: pv,
  };
  assert.equal(given(declined), "d1");
  // Without that line, nothing is said to stand where nothing stands.
  const vague = { ...declined, acceptance: undefined };
  vague.actual.pv = line(p, "Nxe5 Nf6 Qxg4");
  assert.match(
    explain(p, vague, "g6", undefined, undefined, "white").why,
    /^You offer your knight for a pawn\. After Nf6, Qxg4 /,
  );
});
