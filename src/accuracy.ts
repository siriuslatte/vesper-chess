// Accuracy and game rating on the scale players know from Chess.com.
//
// A small network gives every move points: from how good the position was,
// what the move gave away, whether it was the engine's own choice, and how
// closely the engine had looked. The accuracy is their average, with a small
// correction for the whole game. It learned from public games with the
// accuracies Chess.com published for them, see scripts/train-accuracy.py.
import saved from "./accuracy.json";
import { kindsOf, levels, type Terms } from "./level";
import scale from "./rating.json";
import { presets } from "./shared";
/** A move as the side that played it sees it. Scores are in centipawns. */
export type Judged = {
  before: number;
  after: number;
  ply: number;
  forced: boolean;
  /** Known opening theory. */
  book: boolean;
  /** It was the engine's first choice. Older reviews do not always say. */
  found?: boolean;
  /** How many positions the engine read for these scores. */
  nodes: number;
};
type Score = { cp?: number; mate?: number };
type Line = Score & { pv?: string[] };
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
const held = (x: number) => Math.max(-1500, Math.min(1500, x)) / 500;
/** What the network is told about a move. */
export function facts(m: Judged) {
  const x = win(m.before),
    z = win(m.after),
    loss = Math.max(0, x - z);
  return [
    x,
    z,
    loss,
    Math.sqrt(loss),
    held(m.before),
    held(m.after),
    +(m.before > 20000),
    +(m.before < -20000),
    +(m.after > 20000),
    +(m.after < -20000),
    +(m.after >= MATE - 1),
    m.ply / 60,
    +(m.ply < 16),
    +!!m.found,
    +(m.found === undefined),
    m.found ? loss : 0,
    +m.book,
    // It learned from searches of these sizes.
    Math.log(Math.max(1e4, Math.min(1e6, m.nodes)) / 1e5),
  ];
}
type Layer = { w: Float32Array; b: Float32Array; out: Float32Array };
const [first, second, points, whole, last] = [
  saved.first,
  saved.second,
  saved.points,
  saved.whole,
  saved.last,
].map(({ w, b }): Layer => ({
  w: Float32Array.from(w),
  b: Float32Array.from(b),
  out: new Float32Array(b.length),
}));
/** w · x + b, and nothing below zero where the network cuts it off. */
function layer({ w, b, out }: Layer, x: Float32Array, cut = false) {
  const n = x.length;
  // Whatever is zero counts for nothing, and with the cuts that is half.
  out.set(b);
  for (let c = 0; c < n; c++) {
    const v = x[c];
    if (v)
      for (let r = 0, k = c; r < out.length; r++, k += n) out[r] += w[k] * v;
  }
  if (cut) for (let r = 0; r < out.length; r++) if (out[r] < 0) out[r] = 0;
  return out;
}
/** The accuracy of some moves, usually those of one player in one game. */
export function measure(moves: Judged[]) {
  // A move without an alternative says nothing about the player.
  const own = moves.filter((m) => !m.forced);
  if (!own.length) return 100;
  const sum = new Float64Array(points.b.length);
  for (const m of own) {
    const v = layer(
      points,
      layer(second, layer(first, Float32Array.from(facts(m)), true), true),
    );
    for (let i = 0; i < v.length; i++)
      sum[i] += (i ? Math.tanh(v[i]) : 80 + 30 * v[i]) / own.length;
  }
  const [average, ...mood] = sum,
    [more] = layer(
      last,
      layer(whole, Float32Array.of(...mood, (average - 80) / 20), true),
    );
  return Math.max(0, Math.min(100, average + 10 * more));
}
type Move = {
  best: Line;
  actual: Line;
  i: number;
  white: boolean;
  forced?: boolean;
  label?: string;
  engine?: string;
  budget?: number;
  /** An earlier, quicker look at the same move. */
  first?: { best: Score; actual: Score; found?: boolean };
};
type Pick<T> = (r: T) => boolean;
const sizes = Object.values(presets).map((p) => p.sf);
/**
 * How many positions stand behind the scores of a move. The quick look does
 * not say, but every preset pairs it with a deeper one.
 */
function nodesOf(r: Move, quick: boolean) {
  if (r.engine === "lc" || !r.budget) return 200000;
  return (quick && sizes.find((s) => s[1] === r.budget)?.[0]) || r.budget;
}
/**
 * The moves of some rows as the network reads them: by the scores of the first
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
      { best, actual } = deep ? r : quick(r),
      first = !deep && r.first;
    return {
      before: flat(best),
      after:
        actual.mate === 1 || !reply
          ? flat(actual)
          : -flat((deep ? reply : quick(reply)).best),
      ply: r.i,
      forced: !!r.forced,
      book: r.label === "Book",
      found: first
        ? first.found
        : r.best.pv && r.best.pv[0] === r.actual.pv?.[0],
      nodes: nodesOf(r, !!first),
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
 * network learned it that way.
 */
export function accuracy<T extends Move>(game: T[], pick: Pick<T>) {
  return mean(looks(game, pick).map(measure));
}
const played = new WeakMap<object, (number | undefined)[]>();
/** The accuracy of White or Black in a whole game, worked out only once. */
export function sideAccuracy<T extends Move>(game: T[], white: boolean) {
  const both = played.get(game) || [];
  played.set(game, both);
  return (both[+white] ??= accuracy(game, (r) => r.white === white));
}
export const average = <T extends Move>(game: T[], pick: Pick<T>) =>
  game.some(pick) ? accuracy(game, pick).toFixed(1) : "—";
/** The game rating needs the moves too. The played one opens its line. */
type Moved = Move & { actual: Score & { pv: string[] } };
/** The rule behind the game rating, and what stands in for missing ratings. */
export type Rule = {
  base: number;
  ratings: number;
  height: number;
  middle: number;
  width: number;
};
/**
 * Chess.com's game rating, as public reviews show it: it starts from the
 * average rating of the two players, and the accuracy moves it up or down.
 * scripts/fit-rating.ts found the numbers.
 */
export const byRatings = (
  r: Rule,
  own: number,
  other: number,
  accuracy: number,
) =>
  r.base +
  r.ratings * ((own + other) / 2) +
  r.height * Math.tanh((accuracy - r.middle) / r.width);
/** The columns the rating a game implies is worked out from, by two levels. */
export const hints = (own: number, other: number, accuracy: number) => [
  1,
  (own + other) / 2000,
  ((own + other) / 2000) ** 2,
  (own - other) / 1000,
  accuracy / 100,
];
const kept = new WeakMap<object, [number, number] | null>();
/**
 * The game rating of White and Black, before rounding.
 *
 * It needs the ratings of both players, as on Chess.com. For a player without
 * one the game has to say it: the network of level.ts knows how strong the
 * players of such games usually are, from millions of public games.
 */
function shown<T extends Moved>(game: T[], terms: Terms) {
  const reached = [true, false].map((white) => sideAccuracy(game, white)),
    stated = [0, 1].map((side) => terms.ratings?.[side]);
  if (!stated[0] || !stated[1]) {
    const kinds = kindsOf(
      terms.fen,
      game.map((r) => r.actual.pv[0]),
    );
    if (!kinds) return null;
    // The two looks a review takes at a move are averaged, as for the accuracy.
    const both = looks(game, () => true).map((x) => levels(x, kinds, terms)),
      first = game[0].white ? 0 : 1,
      level = [0, 1].map((side) =>
        mean(both.map((l) => l[(side + first) % 2])),
      );
    for (const side of [0, 1])
      stated[side] ||= Math.max(
        100,
        hints(level[side], level[1 - side], reached[side]).reduce(
          (s, v, i) => s + v * scale.hints[i],
          0,
        ),
      );
  }
  return [0, 1].map((side) =>
    byRatings(scale.rule, stated[side]!, stated[1 - side]!, reached[side]),
  ) as [number, number];
}
/** The rating a player played at in one game, or nothing after a few moves. */
export function rated<T extends Moved>(
  game: T[],
  white: boolean,
  terms: () => Terms,
): number | undefined {
  // Moves from the book are known, not found, and say nothing about a level.
  const own = game.filter(
    (r) => r.white === white && !r.forced && r.label !== "Book",
  ).length;
  if (own < 5) return;
  let both = kept.get(game);
  if (both === undefined) kept.set(game, (both = shown(game, terms())));
  if (!both) return;
  const value = both[white ? 0 : 1];
  return Math.max(100, Math.min(3600, Math.round(value / 50) * 50));
}
