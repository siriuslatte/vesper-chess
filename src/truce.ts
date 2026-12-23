// Whether an opponent agrees to a draw. It goes by what its own search made of
// the position, by how much play is left, and by its character. Nothing here
// is left to chance: the same offer in the same position gets the same answer,
// so a lost game cannot be saved by asking again and again.
import type { Chess } from "chessops/chess";
import { equalsIgnoreMoves } from "chessops/chess";
import { heavy } from "./banter";
import { begun, viewMatch, type Match } from "./match";
import type { Rival } from "./rivals";

/** Half-moves an opponent wants to hear nothing more after it said no. */
export const pause = 10;
export type Answer =
  | "agree"
  /** It stands better. */
  | "refuse"
  /** The game is level, but there is a lot left in it. */
  | "playOn"
  /** The game has hardly begun. */
  | "tooSoon";
type Style = Rival["style"];
/**
 * How far behind an opponent has to be before half a point sounds good, in
 * centipawns, and how few pieces have to be left for a level game to look
 * finished to it. All pieces together are worth 62 at the start, a rook each
 * is 10.
 */
const nature: Record<Style, { behind: number; pieces: number }> = {
  collector: { behind: 120, pieces: 18 },
  builder: { behind: 60, pieces: 26 },
  trickster: { behind: 140, pieces: 16 },
  racer: { behind: 120, pieces: 16 },
  guardian: { behind: 40, pieces: 32 },
  gambiteer: { behind: 170, pieces: 12 },
  squeezer: { behind: 60, pieces: 10 },
  hunter: { behind: 180, pieces: 10 },
  strategist: { behind: 70, pieces: 20 },
  calculator: { behind: 90, pieces: 16 },
};
/** From where on an opponent feels that it stands better, in centipawns. */
const better = (b: Rival) =>
  100 - 50 * Math.max(0, Math.min(1, (b.elo - 450) / 2050));
/** Nothing has happened for fifteen moves, or the pieces only go back and forth. */
const stuck = (p: Chess, history: Chess[]) =>
  p.halfmoves >= 30 ||
  history.filter((h) => equalsIgnoreMoves(p, h)).length >= 2;

/** The player may offer a draw now. */
export const mayOffer = (m: Match) =>
  !m.end &&
  begun(m) &&
  (m.refused === undefined || m.moves.length - m.refused >= pause);

/**
 * The answer to an offer. `view` is how the opponent sees the position, in
 * centipawns from its side, and missing when it has not looked yet.
 */
export function answer(bot: Rival, m: Match, view?: number): Answer {
  const { p, history } = viewMatch(m),
    { behind, pieces } = nature[bot.style],
    left = heavy(p),
    early = m.moves.length < 30 && left > 40;
  if (view === undefined) return early ? "tooSoon" : "playOn";
  if (view >= better(bot)) return "refuse";
  // In the opening it only gives up what is as good as lost.
  if (view <= -(early ? Math.max(300, behind) : behind)) return "agree";
  if (early) return "tooSoon";
  return left <= pieces || stuck(p, history) ? "agree" : "playOn";
}
