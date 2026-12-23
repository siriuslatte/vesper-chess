// What the review screen shows of a game besides its moves: which key moves
// get an icon on the timeline, how the material went, and where a line leads.
import type { Chess } from "chessops/chess";
import { material } from "./explain";
import { play } from "./game";
import type { Row } from "./review";
/** The labels by how much they say about a game, the loudest first. */
const loud = [
  "Brilliant",
  "Blunder",
  "Miss",
  "Great",
  "Mistake",
  "Tricky",
  "Inaccuracy",
];
const rank = (r: Row) => {
  const at = loud.indexOf(r.label);
  return at < 0 ? loud.length : at;
};
/**
 * The key moves that get an icon, when two icons need `every` half-moves
 * between them. Where moves crowd, the louder one wins and the others stay
 * small marks.
 */
export function pins(keys: Row[], every: number) {
  const kept: Row[] = [];
  for (const r of [...keys].sort(
    (a, b) => rank(a) - rank(b) || b.loss - a.loss,
  ))
    if (kept.every((k) => Math.abs(k.i - r.i) >= every)) kept.push(r);
  return kept.sort((a, b) => a.i - b.i);
}
/** How many points White is ahead in each position. */
export const balance = (history: Chess[]) =>
  history.map((p) => material(p, "white"));
/**
 * The position a few moves down a line, or its end when that is mate, and how
 * many moves lead there.
 */
export function ahead(p: Chess, line: string[], moves = 5) {
  const q = p.clone(),
    far = mates(p, line) ? line.length : moves;
  let last: string | undefined,
    count = 0;
  for (const m of line.slice(0, far)) {
    try {
      play(q, m);
    } catch {
      break;
    }
    last = m;
    count++;
  }
  return { p: q, last, count };
}
/** Whether a line is short enough to look at and ends in mate. */
function mates(p: Chess, line: string[]) {
  if (line.length > 9) return false;
  const q = p.clone();
  try {
    for (const m of line) play(q, m);
  } catch {
    return false;
  }
  return q.isCheckmate();
}
/**
 * Three or six places of a game to look at, as numbers of half-moves: the
 * moves that say most about it, then stops along the way.
 */
export function places(keys: Row[], length: number, most = 6) {
  const count = Math.min(most, (keys.length || length / 4) < 6 ? 3 : 6),
    list = [...keys]
      .sort((a, b) => rank(a) - rank(b) || b.loss - a.loss)
      .slice(0, count)
      .map((r) => r.i + 1);
  for (let i = count; i && list.length < count; i--) {
    const stop = Math.round((length * i) / count);
    if (stop && !list.includes(stop)) list.push(stop);
  }
  return list.sort((a, b) => a - b);
}
/** "+3", "−1" or "0". */
export const signed = (n: number) =>
  (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
/** The number before the move at this place of a line, where one belongs. */
export function numberAt(p: Chess, i: number) {
  const ply = p.fullmoves * 2 + (p.turn === "white" ? 0 : 1) + i;
  return ply % 2 ? (i ? "" : (ply - 1) / 2 + "...") : ply / 2 + ".";
}
