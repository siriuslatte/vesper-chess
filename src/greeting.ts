// What the robot on Home says to the student. Every sentence is counted from
// saved games and training. Each day it picks another of those that are true.
import { things } from "./memory";
import { activeDays, streak, type Log, type Played } from "./progress";
import { legOf, steps } from "./road";
import type { Study } from "./store";
import { dayOf, type Kept } from "./tactics";
import { cases, said, type Weakness } from "./weakness";
const DAY = 864e5;
const numbers =
  "no one two three four five six seven eight nine ten eleven twelve".split(
    " ",
  );
const word = (n: number) => numbers[n] || String(n);
const upper = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Everything about the student that is true and worth a sentence now. */
export function truths(
  x: {
    /** Reviewed games, oldest first. */
    games: Played[];
    items: Study[];
    log: Log;
    kept: Kept;
    problems: Weakness[];
  },
  now = Date.now(),
): string[] {
  const { games, kept, log, problems } = x,
    today = dayOf(now),
    out: string[] = [];
  // Days in a row.
  const active = activeDays(log, x.items),
    run = streak(active, now);
  if (run >= 3)
    out.push(
      active.has(today)
        ? upper(word(run)) + " days in a row now. Keep it going tomorrow."
        : "You’ve been at it " +
            word(run) +
            " days in a row. Today would make it " +
            word(run + 1) +
            ".",
    );
  // The latest results, while they are fresh.
  const last = games.at(-1),
    fresh = last && now - last.date < 3 * DAY,
    scored = games.filter((g) => g.score !== undefined),
    row = (score: number) =>
      scored.length - 1 - scored.findLastIndex((g) => g.score !== score);
  if (fresh && last.score === 1 && row(1) >= 3)
    out.push(
      "You won your last " +
        word(row(1)) +
        " reviewed games. Keep playing like that.",
    );
  if (fresh && last.score === 0 && row(0) >= 3)
    out.push(
      "Your last " +
        word(row(0)) +
        " reviewed games were losses. Let’s look at one before you play again.",
    );
  const marks = games.slice(-20).map((g) => g.accuracy);
  if (
    fresh &&
    marks.length >= 10 &&
    marks.at(-1)! > Math.max(...marks.slice(0, -1))
  )
    out.push(
      "Your last game was your most accurate of the last " +
        marks.length +
        ", at " +
        marks.at(-1)!.toFixed(1) +
        ".",
    );
  // What goes wrong, and what no longer does.
  const recent = games.slice(-20),
    [worst] = problems;
  if (worst) {
    const n = recent.filter((g) =>
      cases(g).some((c) => c.kind === worst.kind),
    ).length;
    out.push(
      "You " +
        said[worst.kind] +
        " in " +
        n +
        " of your last " +
        recent.length +
        " reviewed games. Let’s work on that today.",
    );
  }
  for (const w of problems.slice(0, 3)) {
    const ten = w.counts.slice(-10).reduce((s, n) => s + n, 0),
      before = w.counts.slice(-20, -10).reduce((s, n) => s + n, 0);
    if (w.trend === "better" && ten)
      out.push(
        w.name +
          ": " +
          word(ten) +
          " in your last ten reviewed games, " +
          word(before) +
          " in the ten before. It’s getting better.",
      );
    let calm = 0;
    while (calm < w.counts.length && !w.counts.at(-1 - calm)) calm++;
    const thing = w.kind !== "king" && things[w.kind];
    if (thing && calm >= 5)
      out.push(
        "Not one " +
          thing +
          " in your last " +
          word(calm) +
          " reviewed games. That used to cost you.",
      );
  }
  // Puzzles.
  const days = Object.keys(kept.days).sort(),
    ago = days.filter((d) => d <= dayOf(now - 7 * DAY)).at(-1),
    up = ago ? kept.rating - kept.days[ago][0] : 0;
  if (up >= 20)
    out.push(
      "Your puzzle rating is " +
        kept.rating +
        ". That’s " +
        up +
        " more than a week ago.",
    );
  const { to, part } = legOf(kept.rating, Infinity, steps.rating);
  if (kept.played && part >= 0.7)
    out.push(
      to -
        kept.rating +
        (to - kept.rating === 1 ? " more point" : " more points") +
        " and your puzzle rating reaches " +
        to +
        ".",
    );
  const [, solved = 0] = kept.days[dayOf(now - DAY)] || [];
  if (solved >= 5)
    out.push("You solved " + solved + " puzzles yesterday. Ready for more?");
  return out;
}
/** Days since some first day, on the student's calendar. */
const dayNumber = (now: number) => Math.round(Date.parse(dayOf(now)) / DAY);
/** The greeting of the hour, and one true thing when there is one. */
export function greeting(facts: string[], now = Date.now()) {
  const hour = new Date(now).getHours(),
    hello =
      hour < 5
        ? "Still up?"
        : hour < 12
          ? "Good morning"
          : hour < 18
            ? "Good afternoon"
            : "Good evening";
  return {
    hello,
    fact: facts.length ? facts[dayNumber(now) % facts.length] : "",
  };
}
