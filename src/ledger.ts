// Every kind of mistake over a stretch of games: how often each one comes up
// and whether that changes.
import type { Mine } from "./games";
import { costly } from "./mistakes";
import { asPlayed, few } from "./trends";
import {
  cases,
  kinds,
  looked,
  usual,
  type Case,
  type Kind,
  type Weakness,
} from "./weakness";
/** Games with a review that say something about the student. */
export const judged = (games: Mine[]) =>
  games.filter(
    (g) => g.rows.filter((r) => r.white === g.white && !r.forced).length >= 5,
  );
/**
 * Looks for the causes in these games, for some milliseconds at most. The
 * answer says whether all of them are known. A game takes about one, so a
 * library of hundreds is read in several goes, with the page alive in between.
 */
export function study(games: Mine[], budget: number) {
  const end = performance.now() + budget;
  let some = false;
  for (const g of games) {
    if (looked(asPlayed(g))) continue;
    // At least one, or a slow PC would never get to the end.
    if (some && performance.now() > end) return false;
    cases(asPlayed(g));
    some = true;
  }
  return true;
}
/** How often something happened per game, in slices of as many games each. */
export function sliced(counts: number[], most = 12) {
  const n = Math.max(1, Math.min(most, Math.floor(counts.length / 2)));
  return Array.from({ length: n }, (_, i) => {
    const part = counts.slice(
      Math.round((i * counts.length) / n),
      Math.round(((i + 1) * counts.length) / n),
    );
    return part.reduce((s, x) => s + x, 0) / (part.length || 1);
  });
}
/**
 * The newer half of the games against the older one. These are counts of rare
 * events, and many kinds are compared at once, so it takes twenty games and a
 * difference of two and a half standard deviations: seven to none, not four.
 */
export function drift(counts: number[]): Weakness["trend"] {
  if (counts.length < 20) return;
  // An odd game in the middle belongs to neither half.
  const half = Math.floor(counts.length / 2),
    add = (list: number[]) => list.reduce((s, x) => s + x, 0),
    was = add(counts.slice(0, half)),
    now = add(counts.slice(-half));
  if ((now - was) ** 2 <= 6.25 * (now + was)) return;
  return now < was ? "better" : "worse";
}
export type Line = Weakness & { slices: number[] };
export function ledger(games: Mine[]) {
  const list = judged(games);
  if (list.length < few) return;
  const found = list.map((g) => cases(asPlayed(g)));
  const lines = (Object.keys(kinds) as Kind[]).flatMap((kind): Line[] => {
    const counts = found.map((c) => c.filter((x) => x.kind === kind).length),
      own: Case[] = found.flat().filter((c) => c.kind === kind);
    return own.length
      ? [
          {
            kind,
            name: kinds[kind],
            // The latest first, as everywhere.
            cases: own.reverse(),
            counts,
            slices: sliced(counts),
            trend: drift(counts),
            theme: usual(own),
          },
        ]
      : [];
  });
  // What the board does not explain is counted too, or the list would look
  // like all there is.
  const rest = list.map(
    (g, i) =>
      g.rows.filter((r) => r.white === g.white && costly(r)).length -
      found[i].length,
  );
  return {
    games: list,
    lines: lines.sort((a, b) => b.cases.length - a.cases.length),
    never: (Object.keys(kinds) as Kind[]).filter(
      (k) => !lines.some((l) => l.kind === k),
    ),
    rest: {
      count: rest.reduce((s, x) => s + x, 0),
      slices: sliced(rest),
      trend: drift(rest),
    },
  };
}
