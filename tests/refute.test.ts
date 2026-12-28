import test from "node:test";
import assert from "node:assert/strict";
import { mainTrace, parseGames, play, position, sans } from "../src/game";
import { refute, readingTime } from "../src/refute";
import { talk } from "../src/talk";
import type { Row } from "../src/review";
import { season } from "./season";
const bare = (san: string) => san.replace(/[+#]/g, "");
test("the answer is on the board, and the better move stays unsaid", () => {
  let tried = 0,
    shown = 0,
    said = 0;
  for (const s of season()) {
    const { history, nodes } = mainTrace(parseGames(s.pgn)[0]);
    for (const r of s.report!.rows) {
      // A third of them is enough to see that it holds.
      if (r.loss <= 0.02 || r.i % 3) continue;
      const p = history[r.i],
        [best] = sans(p, r.best.pv);
      for (const actual of [r.actual, r.second]) {
        if (!actual || actual.pv[0] === r.best.pv[0]) continue;
        const { why } = talk({
            p,
            r: { ...r, actual, threat: undefined, acceptance: undefined },
            prev: nodes[r.i - 1]?.data.san,
            you: p.turn,
            mode: "short",
          }),
          { moves, text } = refute(p, { best: r.best, actual }, why),
          words = (text.match(/[\w=+#-]+/g) || []).map(bare);
        tried++;
        assert.ok(!words.includes(bare(best)), best + ": " + text);
        assert.doesNotMatch(text, /\[\[|wrong one|for the taking|take back on/);
        assert.equal(moves[0], actual.pv[0]);
        const q = p.clone();
        play(q, moves[0]);
        if (moves[1]) {
          shown++;
          const reply = play(q, moves[1]);
          if (words.includes(bare(reply))) said++;
          else assert.equal(bare(reply), bare(best), text);
        }
      }
    }
  }
  assert.ok(tried > 300 && shown > tried * 0.95, tried + " " + shown);
  assert.ok(said > shown * 0.97, said + " of " + shown);
});
test("a mate says so, and a last move has no answer", () => {
  const line = (...pv: string[]) => ({ pv }) as Row["best"],
    p = position(
      "rnbqkbnr/pppp1ppp/4p3/8/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2",
    );
  const lost = refute(
    p,
    { best: line("e2e4"), actual: line("g2g4", "d8h4") },
    "You move your g-pawn up.",
  );
  assert.deepEqual(lost.moves, ["g2g4", "d8h4"]);
  assert.match(lost.text, /Qh4# is checkmate\.$/);
  const last = refute(p, { best: line("e2e4"), actual: line("g2g4") }, "");
  assert.deepEqual(last, { moves: ["g2g4"], text: "" });
  assert.ok(readingTime("x".repeat(400)) <= 7000);
  assert.ok(readingTime("They answer Nb5.") >= 2000);
});
