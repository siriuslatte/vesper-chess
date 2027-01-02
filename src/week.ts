// One week of the student, Monday to Sunday: the games, the puzzles, the other
// training and the one thing to work on. All days are those of the calendar
// where the student is.
import type { Mine } from "./games";
import { costly, dueSlips, slips } from "./mistakes";
import {
  activeDays,
  advice,
  empty,
  loadBook,
  type Advice,
  type Day,
  type Log,
} from "./progress";
import type { Row } from "./review";
import type { Study } from "./store";
import { dayOf, type Kept } from "./tactics";
import { asPlayed, few, sum } from "./trends";
export type Week = {
  /** The first moment of its Monday, and of the Monday after it. */
  from: number;
  to: number;
  /** Its seven days as the log writes them. */
  days: string[];
};
/**
 * The week of a moment, or one some weeks away from it. Days are counted on
 * the calendar, because a day with a clock change is not 24 hours long.
 */
export function weekOf(time = Date.now(), away = 0): Week {
  const d = new Date(time),
    monday = d.getDate() - ((d.getDay() + 6) % 7) + 7 * away,
    at = (i: number) =>
      new Date(d.getFullYear(), d.getMonth(), monday + i).getTime();
  return {
    from: at(0),
    to: at(7),
    days: Array.from({ length: 7 }, (_, i) => dayOf(at(i))),
  };
}
const inside = (w: Week) => (g: { date: number }) =>
  g.date >= w.from && g.date < w.to;
/** "December 14 – 20", with the year and month where they are needed. */
export function spanOf(w: Week, now = Date.now()) {
  // Noon is on the day itself whatever the clocks do.
  const [a, b] = [w.days[0], w.days[6]].map((x) => new Date(x + "T12:00")),
    turn = a.getFullYear() !== b.getFullYear(),
    old = b.getFullYear() !== new Date(now).getFullYear();
  const text = (d: Date, month: boolean, year: boolean) =>
    (month ? d.toLocaleDateString("en", { month: "long" }) + " " : "") +
    d.getDate() +
    (year ? ", " + d.getFullYear() : "");
  return (
    text(a, true, turn) +
    " – " +
    text(b, a.getMonth() !== b.getMonth(), turn || old)
  );
}
/** The first day with a game or some training. */
export function beginning(games: Mine[], log: Log, kept: Kept) {
  const days = [
    ...games.slice(0, 1).map((g) => dayOf(g.date)),
    ...Object.keys(log),
    ...Object.keys(kept.days),
  ].sort();
  return days[0] ? new Date(days[0] + "T12:00").getTime() : undefined;
}
const own = (g: Mine) => g.rows.filter((r) => r.white === g.white);
/**
 * The game to be proud of: the most accurate one that was not lost, if there
 * is any. A handful of moves is easy to play well and does not count.
 */
export function bestOf(games: Mine[]) {
  const long = games.filter(
      (g) =>
        g.accuracy !== undefined &&
        own(g).filter((r) => !r.forced && r.label !== "Book").length >= 8,
    ),
    held = long.filter((g) => g.score !== 0);
  return (held.length ? held : long).reduce<Mine | undefined>(
    (best, g) => (best && best.accuracy! >= g.accuracy! ? best : g),
    undefined,
  );
}
/** The one move of the student that gave away the most. */
export function dearest(games: Mine[]) {
  let out: { g: Mine; row: Row } | undefined;
  // It is drawn on a board, so the move and the better one have to be there.
  const drawn = (g: Mine, row: Row) => !!g.ucis[row.i] && !!row.best.pv[0];
  for (const g of games)
    for (const row of own(g))
      if (costly(row) && drawn(g, row) && (!out || row.loss > out.row.loss))
        out = { g, row };
  return out;
}
/** The puzzles of a week, and what they did to the rating. */
export function puzzled(kept: Kept, w: Week) {
  const days = Object.keys(kept.days).sort(),
    before = days.filter((d) => d < w.days[0]).at(-1),
    here = days.filter((d) => d >= w.days[0] && d <= w.days[6]),
    add = (i: 1 | 2) => here.reduce((s, d) => s + kept.days[d][i], 0);
  const line = [...(before ? [before] : []), ...here].map(
    (d) => kept.days[d][0],
  );
  return {
    solved: add(1),
    failed: add(2),
    rating: line.at(-1),
    // Of the very first day only its end is known, so nothing moved yet.
    was: here.length && line.length > 1 ? line[0] : undefined,
    line,
    /** Whether there was ever a puzzle, in this week or another one. */
    ever: days.length > 0,
  };
}
export type WeekDay = {
  day: string;
  name: string;
  date: number;
  when: "past" | "today" | "ahead";
  games: Mine[];
  done: Day;
  /** Puzzles of the puzzle room. */
  solved: number;
  failed: number;
  trained: boolean;
};
export function recap(
  x: { games: Mine[]; items: Study[]; log: Log; kept: Kept },
  w: Week,
  now = Date.now(),
) {
  const games = x.games.filter(inside(w)),
    active = activeDays(x.log, x.items),
    today = dayOf(now),
    total = empty();
  const days = w.days.map((day): WeekDay => {
    const noon = new Date(day + "T12:00"),
      done = { ...empty(), ...x.log[day] },
      [, won = 0, lost = 0] = x.kept.days[day] || [];
    // The puzzle room keeps its own count, which older logs do not have.
    done.puzzles = Math.max(done.puzzles, won + lost);
    for (const k of Object.keys(total) as (keyof Day)[]) total[k] += done[k];
    return {
      day,
      name: noon.toLocaleDateString("en", { weekday: "short" }),
      date: noon.getDate(),
      when: day === today ? "today" : day < today ? "past" : "ahead",
      games: games.filter((g) => dayOf(g.date) === day),
      done,
      solved: won,
      failed: lost,
      trained: active.has(day) || won + lost > 0,
    };
  });
  return {
    games,
    sum: sum(games),
    days,
    total,
    trained: days.filter((d) => d.trained).length,
    best: bestOf(games),
    worst: dearest(games),
    puzzles: puzzled(x.kept, w),
    /** A game of the week that still needs a review, the newest one. */
    open: games.filter((g) => !g.rows.length).at(-1),
  };
}
/** This week and the ones before it, oldest first, for the columns. */
export const lately = (games: Mine[], w: Week, count = 6) =>
  Array.from({ length: count }, (_, i) => {
    const away = i - count + 1,
      week = weekOf(w.from, away),
      list = games.filter(inside(week));
    return { week, away, games: list, sum: sum(list) };
  });
/** What to do before the coach has seen a game. */
const warmup: Advice = {
  title: "Warm up with a checkmate",
  text: "One move ends the game. Find it.",
  cta: "Mate in 1",
  go: { room: "puzzles", theme: "mateIn1" },
};
/**
 * What to work on. A week with enough reviewed games speaks for itself, and
 * its own mistakes are the ones to practice. Any other week is read together
 * with the games before it.
 */
export function focus(
  x: { games: Mine[]; items: Study[]; kept: Kept; me: string },
  w: Week,
): Advice {
  const reviewed = x.games.filter(
      (g) => g.accuracy !== undefined && g.date < w.to,
    ),
    list = reviewed.filter(inside(w));
  if (!reviewed.length) {
    // The page itself asks for a game of the week, or for a first one.
    const open = x.games
        .filter((g) => !g.rows.length && g.date < w.from)
        .at(-1),
      tip = advice([], x.kept, 0);
    if (tip.go.room !== "bots") return tip;
    return open && !x.games.some(inside(w))
      ? {
          title: "Show me one of your games",
          text: "Review it, then I can see where your points go.",
          cta: "Review a game",
          go: { room: "review", id: open.id },
        }
      : warmup;
  }
  if (list.length < few) {
    const tip = advice(
      reviewed.map((g) => asPlayed(g)),
      x.kept,
      dueSlips(slips(x.items, x.me), loadBook("slips")).length,
    );
    // One or two games cannot show that there is no weak spot.
    return reviewed.length < few && "mode" in tip.go && tip.go.mode === "rated"
      ? warmup
      : tip;
  }
  const only = slips(
      list.map((g) => g.s),
      x.me,
    ).map((s) => s.id),
    tip = advice(
      list.map((g) => asPlayed(g)),
      x.kept,
      only.length,
    );
  // Those of one kind are already named. Otherwise they are all of this week.
  return "mode" in tip.go && tip.go.mode === "mistakes" && !tip.go.only
    ? { ...tip, go: { ...tip.go, only } }
    : tip;
}
