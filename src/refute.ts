// Why a move tried in practice fails: the answer to it on the board and a few
// words. It comes from the search that judged the move. The better move is
// still to be found, so nothing here may name it.
import type { Chess } from "chessops/chess";
import { sans } from "./game";
import type { Row } from "./review";
import { bits, plain } from "./talk";
export type Refutation = {
  /** The move that was tried and the answer to it, when there is one. */
  moves: string[];
  /** What the coach says, as plain text. */
  text: string;
};
const hints =
  /for the taking|with the wrong one|was to take back|had the chance to|there was a way to/;
const bare = (san: string) => san.replace(/[+#]/g, "");
/** The coach's sentences that do not lead to the better move. */
function spared(why: string, best: string) {
  return why.split(/(?<=[.!?])\s+/).filter((s) => {
    const parts = bits(s),
      words = plain(s).match(/[\w=+#-]+/g) || [];
    return (
      // Something about the better line, or that move in any other line.
      !parts.some((b) => b.of === "b") &&
      !words.some((w) => bare(w) === bare(best)) &&
      // What there was to win, and with what, leads straight to it.
      !hints.test(s)
    );
  });
}
export function refute(
  p: Chess,
  r: Pick<Row, "best" | "actual">,
  why: string,
): Refutation {
  const moves = r.actual.pv.slice(0, 2),
    [, reply] = sans(p, moves),
    [best] = sans(p, r.best.pv),
    said = spared(why, best);
  if (!reply) return { moves: moves.slice(0, 1), text: plain(said.join(" ")) };
  // The words belong to what the board shows.
  const named = said.some((s) =>
    bits(s).some((b) => b.of && b.of !== "b" && b.n === 1),
  );
  if (!named && bare(reply) !== bare(best)) {
    // The praise of the idea waits for its "but".
    const but = /^(I see the idea|It’s tempting)/.test(said.at(-1) || "");
    said.push(
      (but ? "But " : "") +
        (reply.endsWith("#")
          ? reply + " is checkmate."
          : (but ? "they" : "They") + " answer " + reply + "."),
    );
  }
  return { moves, text: plain(said.join(" ")) };
}
/** How long the answer stays on the board, with time to read the words. */
export const readingTime = (text: string) =>
  Math.min(7000, 1800 + 32 * text.length);
