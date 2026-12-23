// Moves the player lines up while the opponent is still thinking. Nobody
// knows yet what the board will look like, so a premove follows how a piece
// moves, over anything that stands there now. Whether it is legal is only
// asked when its turn comes.
import { attacks, pawnAttacks } from "chessops/attacks";
import type { Board } from "chessops/board";
import type { Castles, Chess } from "chessops/chess";
import { SquareSet } from "chessops/squareSet";
import type { Color } from "chessops/types";
import { kingCastlesTo, parseSquare, rookCastlesTo } from "chessops/util";
import { sq } from "./game";

/** What a premove costs on the clock, in milliseconds. */
export const cost = 100;
/** The board as the player means it to be, and who may still castle on it. */
export type Plan = { board: Board; castles: Castles };

const flanks = ["a", "h"] as const;
/** The board once the moves lined up so far have been played. */
export function planned(p: Chess, moves: string[]): Plan {
  const board = p.board.clone(),
    castles = p.castles.clone();
  for (const move of moves) {
    const from = parseSquare(move.slice(0, 2))!,
      to = parseSquare(move.slice(2, 4))!,
      piece = board.take(from);
    if (!piece) continue;
    const { color, role } = piece,
      rook = flanks.find(
        (side) =>
          role === "king" &&
          castles.rook[color][side] !== undefined &&
          kingCastlesTo(color, side) === to,
      );
    if (rook) {
      board.take(castles.rook[color][rook]!);
      board.set(rookCastlesTo(color, rook), { role: "rook", color });
    }
    if (role === "king") castles.discardColor(color);
    castles.discardRook(from);
    board.set(to, move[4] ? { role: "queen", color } : piece);
  }
  return { board, castles };
}
/** Squares a piece reaches by the way it moves, on an otherwise empty board. */
function reach({ board, castles }: Plan, from: number) {
  const piece = board.get(from)!,
    { color, role } = piece;
  if (role === "pawn") {
    const up = color === "white" ? 8 : -8,
      home = color === "white" ? 1 : 6;
    let to = pawnAttacks(color, from).with(from + up);
    if (from >> 3 === home) to = to.with(from + 2 * up);
    return to;
  }
  let to = attacks(piece, from, SquareSet.empty());
  if (role === "king")
    for (const side of flanks)
      if (castles.rook[color][side] !== undefined)
        to = to.with(kingCastlesTo(color, side));
  return to;
}
/** Every move the player may line up next. A pawn on the last rank queens. */
export function premoves(plan: Plan, color: Color) {
  const out: string[] = [];
  for (const from of plan.board[color])
    for (const to of reach(plan, from)) {
      const queens =
        plan.board.getRole(from) === "pawn" && (to < 8 || to >= 56);
      out.push(sq(from) + sq(to) + (queens ? "q" : ""));
    }
  return out;
}
