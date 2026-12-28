// The student against the opponents of the same games, and the games that
// turned around: won positions that got away and lost ones that were saved.
import type { Mine } from "./games";
import { thinks } from "./pace";
import { labels, sideAccuracy } from "./review";
import { few, mean, phased } from "./trends";
import { phases } from "./progress";
/** One number of both sides, always from the same games. */
export type Pair = { me: number; foe: number; games: number };
const own = (g: Mine, white: boolean) =>
  g.rows.filter((r) => r.white === white && !r.forced).length;
/** Games in which both sides made enough moves to be judged. */
export const matched = (games: Mine[]) =>
  games.filter((g) => own(g, true) >= 5 && own(g, false) >= 5);
function pair(list: [number, number][]): Pair | undefined {
  if (list.length < few) return;
  return {
    me: mean(list.map((x) => x[0]))!,
    foe: mean(list.map((x) => x[1]))!,
    games: list.length,
  };
}
/** The share of the starting time each side had left at its last move. */
function left(g: Mine): [number, number] | undefined {
  const last = [true, false].map((mine) => {
    const t = thinks(g).findLast((t) => t.mine === mine);
    return t && g.clocks[t.i];
  });
  return last[0] === undefined || last[1] === undefined
    ? undefined
    : [last[0] / g.base!, last[1] / g.base!];
}
export function duel(games: Mine[]) {
  const list = matched(games);
  if (list.length < few) return;
  // A bot moves at a pace of its own, which says nothing about time.
  const clocks = list.filter((g) => !g.bot),
    spent = clocks.flatMap((g): [number, number][] => {
      const [me, foe] = [true, false].map((mine) =>
        mean(thinks(g).flatMap((t) => (t.mine === mine ? t.spent : []))),
      );
      return me === undefined || foe === undefined ? [] : [[me, foe]];
    });
  const count = (label: string, mine: boolean) =>
    list.reduce(
      (s, g) =>
        s +
        g.rows.filter(
          (r) => r.label === label && (r.white === g.white) === mine,
        ).length,
      0,
    ) / list.length;
  return {
    games: list.length,
    accuracy: pair(
      list.map((g) => [
        sideAccuracy(g.rows, g.white),
        sideAccuracy(g.rows, !g.white),
      ]),
    )!,
    phases: phases.flatMap((name, i) => {
      const both = pair(
        list.flatMap((g): [number, number][] => {
          const [me, foe] = [phased(g)[i], phased(g, !g.white)[i]];
          return me === undefined || foe === undefined ? [] : [[me, foe]];
        }),
      );
      return both ? [{ name, ...both }] : [];
    }),
    labels: labels.map((name) => ({
      name,
      me: count(name, true),
      foe: count(name, false),
    })),
    /** Seconds per move, every game counting the same. */
    spent: pair(spent),
    /** Share of the clock left at the end. */
    left: pair(clocks.flatMap((g) => [left(g)].flatMap((x) => (x ? [x] : [])))),
  };
}
/**
 * A position counts as won when the side to move wins about 85 of 100 such
 * games, some six pawns up, and as lost the other way round. "Letting wins go"
 * begins at the same mark.
 */
export const WON = 0.85;
export type Turn = {
  g: Mine;
  /** The half-move that was the student's to play. */
  i: number;
  /** A won position that was won, or a lost one that was not lost. */
  good: boolean;
};
/** Won and lost positions of finished games, oldest first. */
export function turns(games: Mine[]) {
  const won: Turn[] = [],
    lost: Turn[] = [];
  for (const g of games) {
    if (g.score === undefined) continue;
    const mine = g.rows.filter((r) => r.white === g.white && !r.uncertain),
      up = mine.filter((r) => r.b >= WON),
      down = mine.filter((r) => r.b <= 1 - WON);
    // The last time it was won is where a win got away. A win is shown where
    // it began.
    if (up.length) {
      const good = g.score === 1;
      won.push({ g, good, i: (good ? up[0] : up.at(-1)!).i });
    }
    if (down.length)
      lost.push({
        g,
        good: g.score > 0,
        i: down.reduce((a, r) => (r.b < a.b ? r : a)).i,
      });
  }
  return { won, lost };
}
