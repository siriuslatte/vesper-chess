// Accuracy and game rating on the scale players know from Chess.com.
//
// Every move gets points from a table: how good the position was, and how much
// of it the move gave away. Good moves earn about 100, blunders go below zero,
// and the accuracy is the plain average. The numbers in accuracy.json come from
// scripts/fit-accuracy.ts, which compares public games with the accuracies
// Chess.com published for them.
import table from "./accuracy.json";
/** A move as the side that played it sees it. Scores are in centipawns. */
export type Judged = {
  before: number;
  after: number;
  ply: number;
  forced: boolean;
};
type Score = { cp?: number; mate?: number };
const MATE = 30000;
/** One number for any score. Mates are far outside the range of the others. */
export const flat = (l: Score) =>
  l.mate !== undefined
    ? Math.sign(l.mate) * (MATE - Math.min(99, Math.abs(l.mate)))
    : Math.max(-9999, Math.min(9999, l.cp || 0));
const mating = (x: number) => Math.abs(x) > 20000;
export const CURVE = 0.0028;
export const win = (x: number) =>
  mating(x) ? +(x > 0) : 1 / (1 + Math.exp(-CURVE * x));
export const stands = [
  0, 0.015, 0.04, 0.08, 0.15, 0.25, 0.36, 0.46, 0.54, 0.64, 0.75, 0.85, 0.92,
  0.96, 0.985, 1,
];
export const drops = [
  0, 0.003, 0.008, 0.015, 0.025, 0.035, 0.05, 0.065, 0.08, 0.1, 0.125, 0.16,
  0.2, 0.27, 0.36, 0.5, 0.75,
];
/** The two nearest table lines and the share of each. */
function between(lines: number[], x: number): [number, number][] {
  const i = lines.findIndex((v) => v >= x);
  if (i < 0) return [[lines.length - 1, 1]];
  if (!i) return [[0, 1]];
  const t = (x - lines[i - 1]) / (lines[i] - lines[i - 1]);
  return [
    [i - 1, 1 - t],
    [i, t],
  ];
}
/** What each number of the table counts for in this set of moves. */
export function shares(moves: Judged[]) {
  const size = stands.length * drops.length,
    out: number[] = Array(size + 7).fill(0);
  // A move without an alternative says nothing about the player.
  const own = moves.filter((m) => !m.forced);
  for (const m of own) {
    const x = win(m.before),
      loss = Math.max(0, x - win(m.after));
    for (const [i, a] of between(stands, x))
      for (const [j, b] of between(drops, loss))
        out[i * drops.length + j] += (a * b) / own.length;
    const mate = m.before > 20000,
      mated = m.before < -20000;
    [
      mate && m.after < 20000, // Lost the mate.
      m.after < -20000 && !mated, // Walked into one.
      mate && m.after > 20000, // Kept it.
      mated,
      m.after >= MATE - 1, // Gave checkmate.
      m.ply < 16,
      m.ply > 60,
    ].forEach((hit, i) => hit && (out[size + i] += 1 / own.length));
  }
  return out;
}
export const total = (parts: number[], points: number[]) =>
  Math.max(
    0,
    Math.min(
      100,
      parts.reduce((s, x, i) => s + x * points[i], 0),
    ),
  );
type Move = {
  best: Score;
  actual: Score;
  i: number;
  white: boolean;
  forced?: boolean;
  label?: string;
};
type Pick<T> = (r: T) => boolean;
/**
 * Accuracy of some moves of a game, usually one side. It needs the whole game,
 * because a move is worth what the next position turns out to be worth. The
 * table was learned that way.
 */
export function accuracy<T extends Move>(game: T[], pick: Pick<T>) {
  const next = new Map(game.map((r) => [r.i, r]));
  const moves = game.filter(pick).map((r) => {
    const reply = next.get(r.i + 1);
    return {
      before: flat(r.best),
      after: r.actual.mate === 1 || !reply ? flat(r.actual) : -flat(reply.best),
      ply: r.i,
      forced: !!r.forced,
    };
  });
  return moves.every((m) => m.forced)
    ? 100
    : total(shares(moves), table.points);
}
export const average = <T extends Move>(game: T[], pick: Pick<T>) =>
  game.some(pick) ? accuracy(game, pick).toFixed(1) : "—";
/** The rating at which this accuracy is usual, over many games. */
export function usualAt(x: number) {
  const { levels } = table,
    i = levels.findIndex(([a]) => a >= x);
  if (i < 1) return levels.at(i)![1];
  const [[a, low], [b, high]] = [levels[i - 1], levels[i]];
  return low + ((x - a) / (b - a)) * (high - low);
}
/** Where the estimate starts for a player nothing is known about. */
export const MIDDLE = 1000;
/**
 * How far one game moves the estimate toward the rating its accuracy points
 * at, by the number of moves the player had a choice in. Measured on 6,000
 * players of reviewed games, see scripts/measure-rating.ts: about a third for
 * a short game and half for a long one.
 */
export const weight = (moves: number) => Math.min(0.55, 0.32 + 0.003 * moves);
/**
 * The level a player showed in one game. A single game says less than it
 * seems to: players who scored 85 to 90 in a game were rated about 1,550 on
 * average, while that accuracy is only usual over many games at 2,300. So the
 * estimate starts from the player's own rating, when the game states it, and
 * moves toward the rating that fits the accuracy by weight().
 */
export function rated<T extends Move>(
  game: T[],
  pick: Pick<T>,
  known?: number,
) {
  // Moves from the book are known, not found, and say nothing about a level.
  const own = game.filter(
    (r) => pick(r) && !r.forced && r.label !== "Book",
  ).length;
  if (own < 5) return "—";
  const from = known && known > 0 ? Math.min(3200, known) : MIDDLE,
    level = from + weight(own) * (usualAt(accuracy(game, pick)) - from);
  return String(Math.max(100, Math.round(level / 50) * 50));
}
