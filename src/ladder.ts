// The student's own rating against the bots, on the scale of their labels.
// It is Glicko (Glickman, 1999) with every game as a period of its own. Only
// games played alone and to the end by the first try count: no help from the
// coach, no take-backs, and no position taken over from another game.
import { takenUp } from "./mistakes";
import { kin, mirrorAt, rivalById, rivals, type Rival } from "./rivals";
import type { Study } from "./store";

const Q = Math.LN10 / 400,
  START = 1000,
  UNSURE = 350,
  /** How sure the strength of an opponent is taken to be. */
  LABEL = 80,
  /** What a game's worth of time adds to the doubt, so the rating can follow. */
  DRIFT = 22;
/** Fewer games say nothing at all, and up to `SETTLED` it is a first guess. */
export const ENOUGH = 3,
  SETTLED = 10;
export type Standing = {
  rating: number;
  /** One standard deviation. */
  doubt: number;
  games: number;
  provisional: boolean;
};
/** A game that says something about the student's strength. */
export const rated = (s: Study) =>
  !!s.match && !takenUp(s) && !s.match.coach && !s.match.backs;

/** One game more, against an opponent of this strength. */
export function after(
  { rating, doubt }: Pick<Standing, "rating" | "doubt">,
  elo: number,
  score: number,
) {
  const wide = Math.min(UNSURE, Math.hypot(doubt, DRIFT)),
    g = 1 / Math.sqrt(1 + (3 * Q * Q * LABEL * LABEL) / Math.PI ** 2),
    expected = 1 / (1 + 10 ** ((-g * (rating - elo)) / 400)),
    known = Q * Q * g * g * expected * (1 - expected),
    left = 1 / (1 / (wide * wide) + known);
  return {
    rating: rating + Q * left * g * (score - expected),
    doubt: Math.sqrt(left),
  };
}
/** Where the student stands, or nothing while there are too few games. */
export function standing(items: Study[]): Standing | undefined {
  let now = { rating: START, doubt: UNSURE },
    games = 0;
  for (const s of items.filter(rated).sort((a, b) => a.date - b.date)) {
    const { bot, side, result } = s.match!;
    let elo: number;
    try {
      elo = rivalById(bot).elo;
    } catch {
      // An opponent of another version.
      continue;
    }
    if (!["1-0", "0-1", "1/2-1/2"].includes(result)) continue;
    const score =
      result === "1/2-1/2" ? 0.5 : +((result === "1-0") === (side === "White"));
    now = after(now, elo, score);
    games++;
  }
  if (games < ENOUGH) return;
  return {
    rating: Math.max(100, Math.round(now.rating)),
    doubt: now.doubt,
    games,
    provisional: games < SETTLED || now.doubt > 130,
  };
}
/**
 * The level Echo plays at: the rating against the bots, and until that rests
 * on enough games partly the rating the student has elsewhere.
 */
export function levelOf(items: Study[], usual?: number) {
  const mine = standing(items);
  if (!mine) return usual ?? START;
  if (usual === undefined) return mine.rating;
  const trust = Math.min(1, mine.games / SETTLED);
  return Math.round(trust * mine.rating + (1 - trust) * usual);
}
/** The opponent at the student's level, as strong as the student is today. */
export const echoFor = (items: Study[], usual?: number) =>
  mirrorAt(levelOf(items, usual));
/** The opponent after the strongest one that was beaten. */
export function rung(items: Study[]): Rival | undefined {
  const beaten = new Set(
      items
        .filter(
          (s) =>
            s.match &&
            !takenUp(s) &&
            s.match.result === (s.match.side === "White" ? "1-0" : "0-1"),
        )
        .map((s) => kin(s.match!.bot)),
    ),
    top = rivals.findLastIndex((b) => beaten.has(b.id));
  return top < 0 ? undefined : rivals[top + 1];
}
