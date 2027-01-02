// What each side has taken, and how far ahead that puts it.
import type { Chess } from "chessops/chess";
import { Man } from "./figures";

const letter = { pawn: "P", knight: "N", bishop: "B", rook: "R", queen: "Q" };
const worth = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9 };
/**
 * The pieces one side has taken since the start, and its lead in material.
 * With `net` only those the other side did not take as well.
 */
export function spoils(p: Chess, white: boolean, start: Chess, net = false) {
  const taken: string[] = [];
  let lead = 0;
  for (const role of Object.keys(worth) as (keyof typeof worth)[]) {
    const count = (own: boolean, at = p) =>
        at.board[own === white ? "white" : "black"]
          .intersect(at.board[role])
          .size(),
      gone = (own: boolean) => count(own, start) - count(own);
    for (let n = gone(false) - (net ? gone(true) : 0); n > 0; n--)
      taken.push((white ? "b" : "w") + letter[role]);
    lead += (count(true) - count(false)) * worth[role];
  }
  return { taken, lead };
}
/** Small pieces in a row, equal ones closer together. */
export const Taken = ({ list }: { list: string[] }) =>
  list.length > 0 && (
    <span className="taken">
      {list.map((k, i) => (
        <Man key={i} k={k} className={k === list[i - 1] ? "same" : ""} />
      ))}
    </span>
  );
