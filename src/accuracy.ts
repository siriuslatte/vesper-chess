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
  /** Scores of an earlier, quicker look at the same move. */
  first?: { best: Score; actual: Score };
};
type Pick<T> = (r: T) => boolean;
/**
 * The moves of some rows as the table reads them: by the scores of the first
 * look, or by those of the deeper look where a move had two. What a move gave
 * away is the score before it less the score after it, so both must come
 * from searches of the same size: a move counts by its deeper look only when
 * the position after it had one as well.
 */
function judged<T extends Move>(
  game: T[],
  pick: Pick<T>,
  early = false,
): Judged[] {
  const quick = (r: T) => r.first || r,
    next = new Map(game.map((r) => [r.i, r]));
  return game.filter(pick).map((r) => {
    const reply = next.get(r.i + 1),
      deep = !early && (!reply || !r.first === !reply.first),
      { best, actual } = deep ? r : quick(r);
    return {
      before: flat(best),
      after:
        actual.mate === 1 || !reply
          ? flat(actual)
          : -flat((deep ? reply : quick(reply)).best),
      ply: r.i,
      forced: !!r.forced,
    };
  });
}
/**
 * Two searches of one position never agree exactly, and the accuracy of a
 * game moves by about two points with them. So a number is read from both
 * looks the review took, and the two are averaged.
 */
const looks = <T extends Move>(game: T[], pick: Pick<T>) =>
  [false, true].map((early) => judged(game, pick, early));
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
/**
 * Accuracy of some moves of a game, usually one side. It needs the whole game,
 * because a move is worth what the next position turns out to be worth. The
 * table was learned that way.
 */
export function accuracy<T extends Move>(game: T[], pick: Pick<T>) {
  const both = looks(game, pick);
  return both[0].every((m) => m.forced)
    ? 100
    : mean(both.map((moves) => total(shares(moves), table.points)));
}
export const average = <T extends Move>(game: T[], pick: Pick<T>) =>
  game.some(pick) ? accuracy(game, pick).toFixed(1) : "—";
// The game rating. scripts/fit-rating.ts learned all of its numbers from the
// games of 6,000 players whose real ratings are known.
const { level } = table;
/**
 * The rating of players whose games usually look like these moves. It reads
 * the same table of standings and losses as the accuracy does, with numbers
 * of its own: which moves a player gets right, and where, says far more
 * about their rating than the accuracy alone. A larger loss never counts for
 * more.
 */
export function levelOf(moves: Judged[]) {
  const own = moves.filter((m) => !m.forced).length;
  if (!own) return 0;
  const points = shares(moves).reduce((s, v, i) => s + v * level.points[i], 0);
  return Math.max(
    100,
    Math.min(3200, 1000 * (points + level.length * Math.log(own / 30))),
  );
}
/** What levelOf() says on average about players of a rating. */
export function usualFor(rating: number) {
  const at = level.usual,
    x = rating / 200 - 0.5,
    i = Math.max(0, Math.min(at.length - 2, Math.floor(x))),
    t = Math.max(0, Math.min(1, x - i));
  return at[i] + t * (at[i + 1] - at[i]);
}
/**
 * How much of what a game shows above or below the usual is the game, and not
 * chance: the two halves of a game agree more the longer it is.
 */
export const holds = (moves: number) => moves / (moves + level.steady);
/**
 * The Elo system rests on one assumption: a player's level differs from game
 * to game by about 200 points around their rating.
 */
export const SWING = 200;
/**
 * The level a player showed in one game.
 *
 * Of a player nothing is known about, it is the rating of the players whose
 * games usually look like this one. When the game states the player's rating,
 * the game is compared with the games of equally rated players instead: how
 * far it stands out among them, less the share of that which is chance, is
 * placed on the 200 points by which a player's level differs from game to
 * game. So a usual game shows the player's own rating, and their best game in
 * fifty about 400 more.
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
  const both = looks(game, pick),
    shown = mean(both.map(levelOf)),
    from = known && known > 0 ? Math.min(3200, known) : 0;
  const value = from
    ? from +
      (SWING / level.spread) *
        holds(both[0].filter((m) => !m.forced).length) *
        (shown - usualFor(from))
    : shown;
  return String(Math.max(100, Math.round(value / 50) * 50));
}
