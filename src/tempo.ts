// How long an opponent takes over a move, so that it feels like a person: the
// opening comes from memory, a recapture needs no thought, a turning point
// does, and a low clock makes everybody hurry. Nobody waits longer than
// `LONGEST` for a move, search included.
import { parseSquare } from "chessops/util";
import { exchange, loose } from "./explain";
import { legal } from "./game";
import { chance } from "./human";
import { clocks, viewMatch, type Match } from "./match";
import type { Rival } from "./rivals";
import type { Mood } from "./shared";

export const LONGEST = 2000;
/** Some are quick by nature, others want to be sure. */
const temper: Record<Rival["style"], number> = {
  collector: 0.8,
  builder: 1.05,
  trickster: 0.85,
  racer: 0.65,
  guardian: 1.2,
  gambiteer: 0.75,
  squeezer: 1.1,
  hunter: 0.9,
  strategist: 1.25,
  calculator: 1.15,
  echo: 1,
};
/**
 * Milliseconds from the student's move to the answer. `m` is the game before
 * the answer, `left` the time on the opponent's clock. Without a mood the move
 * came from its opening knowledge.
 */
export function tempo(
  bot: Rival,
  m: Match,
  move: string,
  left: number,
  mood?: Mood,
  before?: Mood,
  rand = Math.random,
) {
  const { p } = viewMatch(m),
    last = m.moves.at(-1),
    between = (a: number, b: number) => a + rand() * (b - a);
  // Something hangs, there is a check, or the game has just turned.
  const sharp = () =>
    p.isCheck() ||
    loose(p, p.turn).some((x) => x.gain >= 3) ||
    [...p.board[p.turn === "white" ? "black" : "white"]].some(
      (s) => exchange(p, s) >= 3,
    ) ||
    (!!mood &&
      !!before &&
      Math.abs(chance(mood.top) - chance(before.picked)) >= 0.12);
  let time: number;
  if (legal(p).length === 1) time = between(300, 550);
  else if (!mood) time = between(300, 750);
  else if (
    last &&
    last.slice(2, 4) === move.slice(2, 4) &&
    p.board.get(parseSquare(move.slice(2, 4))!)
  )
    time = between(400, 750);
  else if (sharp()) time = between(1200, 1900);
  else time = between(650, 1200);
  time *= temper[bot.style];
  const { seconds } = clocks[m.clock];
  if (seconds) {
    if (left < 3500) return 60;
    if (left < seconds * 100) time *= 0.5;
    time = Math.min(time, left / 60);
  }
  return Math.round(Math.min(LONGEST, time));
}
