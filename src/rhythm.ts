// How the student plays right after a loss and late in the evening. It needs
// the moment a game was played, and a library knows that only for some games.
import type { Mine } from "./games";
import { mean } from "./trends";
const MINUTE = 60000,
  HOUR = 60 * MINUTE;
export type Moment = { start: number; end: number };
/** How long the clocks of a game ran, as far as they say. */
function length(g: Mine) {
  if (!g.base) return 0;
  const last = [0, 1].map((side) =>
    g.clocks.findLast((c, i) => i % 2 === side && c !== undefined),
  );
  if (last[0] === undefined || last[1] === undefined) return 0;
  const added = (g.plus || 0) * g.sans.length;
  return Math.max(0, 2 * g.base + added - last[0] - last[1]) * 1000;
}
/**
 * When a game was played. Accounts and the bot room save the moment it ended.
 * A pasted game carries the time it was added, which says nothing, so it
 * counts only when its file names the second it began. Daily games go on for
 * days and have no hour.
 */
export function moment(g: Mine, now = Date.now()): Moment | undefined {
  if (g.speed === "daily") return;
  const known = !!(g.s.source || g.s.match),
    end = known ? g.date : g.began && g.began + length(g);
  if (!end || end <= 0 || end > now + HOUR) return;
  const start =
    g.began && g.began <= end && end - g.began < 6 * HOUR
      ? g.began
      : end - length(g);
  return { start, end };
}
/** Fewer games than this on either side, and nothing is said. */
export const LEAST = 8;
/** The next game belongs to the same sitting when it starts this soon. */
const SITTING = HOUR;
/** From ten at night until four in the morning, on the clock of this PC. */
export const late = (time: number) => {
  const hour = new Date(time).getHours();
  return hour >= 22 || hour < 4;
};
export type Contrast = {
  /** Accuracy after a loss, or late, and in the games it is held against. */
  here: number;
  there: number;
  games: [number, number];
  /** The kind of games it is about, never two kinds mixed. */
  speed: Mine["speed"];
  bots: boolean;
  /** Clearly higher or lower. Undefined when it may well be chance. */
  way?: "up" | "down";
};
/**
 * Two groups of accuracies. A difference counts from 2.2 standard errors
 * (Welch) and two points on, which chance alone reaches less than once in twenty times.
 */
export function weigh(a: number[], b: number[]) {
  const [x, y] = [mean(a)!, mean(b)!],
    spread = (list: number[], m: number) =>
      list.reduce((s, v) => s + (v - m) ** 2, 0) /
      (list.length - 1) /
      list.length,
    error = Math.sqrt(spread(a, x) + spread(b, y)),
    by = x - y;
  return {
    here: x,
    there: y,
    way:
      Math.abs(by) >= 2 && Math.abs(by) >= 2.2 * error
        ? by > 0
          ? ("up" as const)
          : ("down" as const)
        : undefined,
  };
}
/**
 * Splits the games in two and compares them inside the one kind that has the
 * most to say: blitz is played less accurately than rapid at any hour.
 */
function contrast(list: { g: Mine; here: boolean }[]): Contrast | undefined {
  const pools = new Map<string, { g: Mine; here: boolean }[]>();
  for (const x of list) {
    const key = x.g.speed + ":" + !!x.g.bot;
    pools.set(key, [...(pools.get(key) || []), x]);
  }
  const least = (pool: { here: boolean }[]) =>
      Math.min(
        ...[true, false].map((h) => pool.filter((x) => x.here === h).length),
      ),
    [best] = [...pools.values()].sort((a, b) => least(b) - least(a));
  if (!best || least(best) < LEAST) return;
  const marks = (here: boolean) =>
      best.filter((x) => x.here === here).map((x) => x.g.accuracy!),
    [a, b] = [marks(true), marks(false)];
  return {
    ...weigh(a, b),
    games: [a.length, b.length],
    speed: best[0].g.speed,
    bots: !!best[0].g.bot,
  };
}
export function rhythm(games: Mine[], now = Date.now()) {
  const timed = games
    .flatMap((g) => {
      const at = moment(g, now);
      return at ? [{ g, ...at }] : [];
    })
    .sort((a, b) => a.end - b.end);
  return {
    /** The game after a loss, against the one after a win or a draw. */
    loss: contrast(
      timed.flatMap(({ g, start }, i) => {
        const old = timed[i - 1];
        return !old ||
          old.g.score === undefined ||
          start - old.end > SITTING ||
          g.accuracy === undefined
          ? []
          : [{ g, here: old.g.score === 0 }];
      }),
    ),
    late: contrast(
      timed.flatMap(({ g, start }) =>
        g.accuracy === undefined ? [] : [{ g, here: late(start) }],
      ),
    ),
  };
}
/** What the coach makes of it. */
export function inWords(kind: "loss" | "late", c: Contrast) {
  const by = Math.round(Math.abs(c.here - c.there)),
    when = kind === "loss" ? "after a loss" : "after ten at night",
    points = by + " points";
  if (c.way === "down")
    return kind === "loss"
      ? "Right " +
          when +
          " you play " +
          points +
          " less accurately. Take a short break first."
      : "You play " +
          points +
          " less accurately " +
          when +
          ". Save the serious games for earlier.";
  if (c.way === "up")
    return kind === "loss"
      ? "You play " +
          points +
          " more accurately right " +
          when +
          ". You shake it off well."
      : "You play " + points + " more accurately " + when + ". Night owl.";
  return kind === "loss"
    ? "I see no clear difference after a loss."
    : "I see no clear difference late at night.";
}
