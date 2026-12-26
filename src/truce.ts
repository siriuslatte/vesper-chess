// Whether an opponent agrees to a draw, offers one, or gives up. It goes by what its own search made of
// the position, by how much play is left, and by its character. Nothing here
// is left to chance: the same offer in the same position gets the same answer,
// so a lost game cannot be saved by asking again and again.
import type { Chess } from "chessops/chess";
import { equalsIgnoreMoves } from "chessops/chess";
import { heavy } from "./banter";
import { material } from "./explain";
import { begun, clocks, timeLeft, viewMatch, type Match } from "./match";
import type { Rival } from "./rivals";
import type { Mood } from "./shared";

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
const nature: Record<
  Style,
  {
    behind: number;
    pieces: number;
    /** Extra turns it fights on in a lost game before it resigns. */
    grit?: number;
  }
> = {
  collector: { behind: 120, pieces: 18 },
  builder: { behind: 60, pieces: 26 },
  trickster: { behind: 140, pieces: 16, grit: 2 },
  racer: { behind: 120, pieces: 16 },
  guardian: { behind: 40, pieces: 32 },
  gambiteer: { behind: 170, pieces: 12, grit: 2 },
  squeezer: { behind: 60, pieces: 10 },
  hunter: { behind: 180, pieces: 10, grit: 1 },
  strategist: { behind: 70, pieces: 20 },
  calculator: { behind: 90, pieces: 16 },
  echo: { behind: 80, pieces: 16 },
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

/** What an opponent saw on its last turns, this one first, or nothing. */
function lately(m: Match, moods: Map<number, Mood>, turns: number) {
  const seen = Array.from({ length: turns }, (_, i) =>
    moods.get(m.moves.length - 2 * i),
  );
  return seen.every((x) => x) ? (seen as Mood[]) : undefined;
}
/**
 * Whether an opponent whose turn it is gives up. Beginners never do, since
 * people at that level play until mate. The better a player is, the sooner a
 * position counts as lost, but it has to look lost for several turns in a row.
 */
export function surrenders(bot: Rival, m: Match, moods: Map<number, Mood>) {
  // Somebody who takes a position to an opponent wants to play it out.
  if (m.end || m.from !== undefined || bot.elo < 1000) return false;
  const { elo } = bot,
    [turns, lost] =
      elo >= 2000 ? [3, -700] : elo >= 1500 ? [4, -850] : [5, -1000],
    seen = lately(m, moods, turns + (nature[bot.style].grit ?? 0));
  if (!seen || seen.some((x) => x.top > lost)) return false;
  // Nobody resigns when the other side is about to run out of time.
  if (clocks[m.clock].seconds && timeLeft(m, m.side, 0) < 20000) return false;
  const me = m.side === "White" ? "black" : "white";
  return seen[0].top <= -1400 || material(viewMatch(m).p, me) <= -4;
}
/** Half-moves between two offers of an opponent. */
const again = 40;
/**
 * Whether an opponent offers a draw with the move it is about to make: late in
 * the game, when it has been level for a while and it would say yes itself.
 */
export function proposes(bot: Rival, m: Match, moods: Map<number, Mood>) {
  const n = m.moves.length;
  if (
    m.end ||
    bot.elo < 1000 ||
    n < 60 ||
    (m.asked !== undefined && n - m.asked < again) ||
    (m.refused !== undefined && n - m.refused < pause)
  )
    return false;
  const seen = lately(m, moods, 3);
  return (
    !!seen &&
    seen.every((x) => Math.abs(x.top) <= 50) &&
    answer(bot, m, seen[0].top) === "agree"
  );
}
/** The opponent has offered a draw, and the player has not moved since. */
export const offered = (m: Match) =>
  !m.end && m.asked !== undefined && m.asked === m.moves.length;
