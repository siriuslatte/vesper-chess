// Which sound belongs to a change on a board, and when a clock runs low.
import type { Board } from "chessops/board";
import type { Chess } from "chessops/chess";
import { makeBoardFen, makePiece } from "chessops/fen";
import { play, sq } from "./game";
import { clocks } from "./match";
import type { Sound } from "./tones";
type Grid = Map<number, string>;
const white = (k: string) => k === k.toUpperCase();
export const pieces = (b: Board): Grid =>
  new Map([...b].map(([n, piece]) => [n, makePiece(piece)]));
/**
 * A step forward sounds like the move that was made. A step back, or a jump to
 * another position, is one soft knock.
 */
export function heard(
  before: Grid,
  now: Grid,
  last?: string,
  check = false,
): { kind: Sound; soft?: boolean } {
  const named = (g: Grid) =>
      new Map<string, string>([...g].map(([n, k]) => [sq(n), k])),
    was = named(before),
    is = named(now),
    changed = new Set(
      [...was.keys(), ...is.keys()].filter((s) => was.get(s) !== is.get(s)),
    );
  const from = last?.slice(0, 2) || "",
    to = last?.slice(2, 4) || "",
    left = was.get(from),
    came = is.get(to),
    taken = was.get(to);
  const promoted =
    !!last?.[4] &&
    left?.toLowerCase() === "p" &&
    came?.toLowerCase() === last[4];
  const jump = { kind: "move", soft: true } as const;
  if (
    !left ||
    !came ||
    is.has(from) ||
    (left !== came && !promoted) ||
    white(left) !== white(came) ||
    (taken && white(taken) === white(left))
  )
    return jump;
  const files = Math.abs(from.charCodeAt(0) - to.charCodeAt(0)),
    // Two squares change, a third en passant, and four when castling.
    castled = left.toLowerCase() === "k" && files === 2,
    passing = left.toLowerCase() === "p" && files === 1 && !taken;
  if (changed.size !== (castled ? 4 : passing ? 3 : 2)) return jump;
  return {
    kind: check
      ? "check"
      : promoted
        ? "promote"
        : castled
          ? "castle"
          : taken || passing
            ? "capture"
            : "move",
  };
}
/** The sound of a move that is played in a position. */
export function soundOf(p: Chess, m: string): Sound {
  const after = p.clone();
  play(after, m);
  return heard(pieces(p.board), pieces(after.board), m, after.isCheck()).kind;
}
/**
 * Follows one board and gives the sound of each change on it. With premoves
 * the board shows more than has happened, so `real` is what is compared.
 */
export function listener() {
  let shown = "",
    was: Grid | undefined;
  return (grid: Board, real: Board, last?: string, check = false) => {
    const before = was,
      changed = shown !== makeBoardFen(grid);
    shown = makeBoardFen(grid);
    was = pieces(real);
    if (before && changed) return heard(before, was, last, check);
  };
}
/** Milliseconds under which a clock is low: ten seconds, or in bullet a tenth. */
export function lowTime(clock: number) {
  const { seconds } = clocks[clock];
  return seconds && seconds < 180 ? seconds * 100 : seconds ? 10000 : 0;
}
