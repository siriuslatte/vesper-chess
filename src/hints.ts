// A hint that asks before it tells: first a question whose answer lies on the
// board, then the piece it is about, then the move. Whatever a question takes
// for granted is checked in the position.
import type { Chess } from "chessops/chess";
import type { Color, Square } from "chessops/types";
import { attacks } from "chessops/attacks";
import { upper, worth } from "./explain";
import { legal, sq } from "./game";
import { after, at, count, other, passed, pins, threatOf } from "./sense";
export type Hint = {
  /** What to look for, to tell the questions apart. */
  kind:
    | "check"
    | "mate"
    | "loose"
    | "pin"
    | "fork"
    | "threat"
    | "pawn"
    | "capture"
    | "quiet";
  text: string;
  /** The answer on the board. */
  marks: string[];
};
/** Pieces of a side that no piece of its own guards. Pawns do not count. */
export const unguarded = (p: Chess, side: Color) =>
  [...p.board[side].diff(p.board.pawn).diff(p.board.king)].filter((s) =>
    p.kingAttackers(s, side, p.board.occupied).isEmpty(),
  );
/** Pieces of the other side that a move hits, each worth the trouble. */
export function forked(p: Chess, m: string): Square[] {
  const q = after(p, m),
    s = at(m, true),
    piece = q.board.get(s)!,
    foe = other(piece.color);
  if (piece.role === "king") return [];
  return [
    ...attacks(piece, s, q.board.occupied).intersect(q.board[foe]),
  ].filter((t) => {
    const role = q.board.getRole(t)!;
    return (
      role === "king" ||
      worth[role] > worth[piece.role] ||
      (role !== "pawn" && q.kingAttackers(t, foe, q.board.occupied).isEmpty())
    );
  });
}
/** Whether a move takes something, also a pawn that has just passed by. */
const captures = (p: Chess, m: string) =>
  p.board[other(p.turn)].has(at(m, true)) ||
  (p.board.getRole(at(m)) === "pawn" && m[0] !== m[2]);
/** The first question for the position, when `line` is what solves it. */
export function ask(p: Chess, line: string[]): Hint {
  const [move] = line,
    side = p.turn,
    foe = other(side),
    own = [move.slice(0, 2)],
    q = after(p, move),
    moves = legal(p),
    checks = new Set(
      moves.filter((m) => after(p, m).isCheck()).map((m) => m.slice(0, 4)),
    ).size,
    // Where the student takes something, now or with the next move.
    takes = [line[0], line[2]]
      .filter(Boolean)
      .map((m) => at(m, true))
      .filter((s) => p.board[foe].has(s));
  if (q.isCheckmate())
    return {
      kind: "mate",
      text: "Look at their king. Which of your pieces ends the game right now?",
      marks: own,
    };
  if (p.isCheck())
    return {
      kind: "check",
      text:
        moves.length === 1
          ? "You are in check, and only one move is legal. Can you find it?"
          : "You are in check. What are all your ways out?",
      marks: own,
    };
  const alone = unguarded(p, foe),
    prize = takes.find((s) => alone.includes(s));
  if (prize !== undefined)
    return {
      kind: "loose",
      text:
        alone.length === 1
          ? "Which of their pieces has no guard?"
          : upper(count(alone.length)) +
            " of their pieces have no guard. Which one can you get at?",
      marks: [sq(prize)],
    };
  const pinned = pins(p, foe).filter((x) => x.to === "king"),
    pin = pinned.find((x) => takes.includes(x.s)) || undefined;
  if (pin && new Set(pinned.map((x) => x.s)).size === 1)
    return {
      kind: "pin",
      text: "Which of their pieces is pinned to the king?",
      marks: [sq(pin.s)],
    };
  const hit = forked(p, move);
  if (hit.length > 1 && takes.some((s) => hit.includes(s)))
    return {
      kind: "fork",
      text: "Which of their pieces can you attack at the same time?",
      marks: hit.map(sq),
    };
  const free = passed(p, side);
  if (free.includes(at(move)))
    return {
      kind: "pawn",
      text:
        free.length === 1
          ? "Which of your pawns has no enemy pawn in its way?"
          : "You have " +
            count(free.length) +
            " passed pawns. Which one should run?",
      marks: own,
    };
  if (q.isCheck())
    return {
      kind: "check",
      text:
        checks === 1
          ? "You have exactly one check. What happens after it?"
          : "You have " +
            count(checks) +
            " different checks. Which one leads somewhere?",
      marks: own,
    };
  if (captures(p, move)) {
    const ways = new Set(
      moves.filter((m) => captures(p, m)).map((m) => m.slice(0, 4)),
    ).size;
    return {
      kind: "capture",
      text:
        ways === 1
          ? "There is only one thing you can take. What happens after that?"
          : "You can take in " +
            count(ways) +
            " ways. Which one holds up when they answer?",
      marks: own,
    };
  }
  const danger = threatOf(p, foe);
  if (danger && !stillThere(q, danger.uci, foe))
    return {
      kind: "threat",
      text: "What would they do if it were their move?",
      marks: danger.squares.length ? danger.squares.map(sq) : own,
    };
  return {
    kind: "quiet",
    text:
      "No check and no capture this time. " +
      (threatOf(q, side)
        ? "Which move makes a threat?"
        : p.board.getRole(at(move)) === "pawn"
          ? "Which of your pawns has something to do?"
          : "Which of your pieces could stand better?"),
    marks: own,
  };
}
/** Whether a side still has the same threat after a move against it. */
function stillThere(q: Chess, uci: string, side: Color) {
  const t = threatOf(q, side);
  return !!t && t.uci === uci;
}
