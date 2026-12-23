// Puzzle rush: as many puzzles as possible before the time is up or the third
// one goes wrong. They start easy and get harder with every solved one.
import type { Puzzle } from "./online";
import { unfold } from "./tactics";
export const ways = [
  { id: "three", name: "3 minutes", limit: 180000 },
  { id: "five", name: "5 minutes", limit: 300000 },
  { id: "survival", name: "Survival", limit: 0 },
] as const;
export type Way = (typeof ways)[number]["id"];
export const wayOf = (id: Way) => ways.find((w) => w.id === id)!;
/** Mistakes a run can take. The last of them ends it. */
export const LIVES = 3;
const START = 500,
  // One request brings puzzles up to 60 points around a level.
  STEP = 120,
  TOP = 3000;
/** How hard the next puzzle should be after so many solved ones. */
export const level = (solved: number) => Math.min(TOP, START + 40 * solved);
/** Levels to ask for lie a step apart, so one answer serves a few puzzles. */
const rungOf = (solved: number) =>
  START + STEP * Math.round((level(solved) - START) / STEP);
type Seen = { has(id: string): boolean };
/**
 * Puzzles fetched ahead of the player. What a run leaves over waits here for
 * the next one, so most runs need no request at all.
 */
export class Stock {
  private list: Puzzle[] = [];
  private asked = new Map<number, number>();
  private asking?: Promise<number | undefined>;
  private rest = 0;
  /** Until when the service is known to have nothing at the level. */
  private thin = 0;
  constructor(
    private get: (level: number) => Promise<Puzzle[]>,
    private now = Date.now,
  ) {}
  /** The best puzzle in stock for this point of a run, taken out of it. */
  next(solved: number, seen: Seen, any = false): Puzzle | undefined {
    const at = level(solved);
    // A puzzle that few have played may be far from what its rating says.
    const off = (p: Puzzle) =>
      Math.abs(p.rating - at) + Math.max(0, (p.rd || 0) - 100);
    this.list = this.list.filter((p) => !seen.has(p.id));
    const best = this.list.reduce<Puzzle | undefined>(
      (a, p) => (a && off(a) <= off(p) ? a : p),
      undefined,
    );
    // A much easier one would only inflate the score.
    if (!best || (!any && Math.abs(best.rating - at) > 1.5 * STEP)) return;
    this.list = this.list.filter((p) => p !== best);
    return best;
  }
  /** The next level that runs short, a few puzzles before it is needed. */
  private short(solved: number, seen: Seen) {
    if (this.now() < this.rest) return;
    for (let i = 0; i < 3; i++) {
      const rung = rungOf(solved) + i * STEP;
      if (rung > TOP + STEP / 2) return;
      const left = this.list.filter(
        (p) => Math.abs(p.rating - rung) <= STEP / 2 && !seen.has(p.id),
      ).length;
      // An answer with too few of them is not asked for again right away.
      if (left < 4 && this.now() - (this.asked.get(rung) ?? -1e9) > 5000)
        return rung;
    }
  }
  /**
   * Gets what will be needed next, one request at a time. Tells which level
   * was filled, or nothing when there was no need or no answer.
   */
  fill(solved: number, seen: Seen, urgent = false) {
    if (this.asking) return this.asking;
    const rung = urgent ? rungOf(solved) : this.short(solved, seen);
    if (rung === undefined) return Promise.resolve(undefined);
    this.asked.set(rung, this.now());
    return (this.asking = this.get(rung)
      .then((list) => {
        const have = new Set(this.list.map((p) => p.id));
        this.list.push(...list.filter((p) => !have.has(p.id) && unfold(p)));
        this.rest = 0;
        return rung;
      })
      .catch(() => {
        // Without an answer the next try waits, unless the player does too.
        this.rest = this.now() + 15000;
        return undefined;
      })
      .finally(() => (this.asking = undefined)));
  }
  /** The next puzzle, waiting for it if it has to be fetched. */
  async take(solved: number, seen: Seen): Promise<Puzzle | undefined> {
    for (let tries = 0; tries < 3; tries++) {
      const ready = this.next(solved, seen);
      if (ready) return ready;
      const rung = await this.fill(solved, seen, true);
      if (rung === undefined && tries) return;
      const near = this.next(solved, seen);
      if (near) return near;
      // While the big set is slow, a single puzzle comes from elsewhere, and
      // it can be twice as hard as wanted. By the next request the set has
      // mostly answered. If not, the nearest puzzle will do, for a while.
      if (rung !== rungOf(solved) || (!tries && this.now() > this.thin))
        continue;
      const any = this.next(solved, seen, true);
      if (any) {
        this.thin = this.now() + 60000;
        return any;
      }
    }
  }
}
export type Done = {
  puzzle: Puzzle;
  ok: boolean;
  /** The move that was wrong, as written. */
  move?: string;
};
export type Run = {
  way: Way;
  done: Done[];
  /** The puzzle on the board. None while the next one is on its way. */
  now?: Puzzle;
  /** Time the player had before the clock last started. */
  used: number;
  /** When it last started. It stands still while a puzzle is loading. */
  since?: number;
  over?: "time" | "lives" | "left";
};
export const begin = (way: Way): Run => ({ way, done: [], used: 0 });
export const solved = (r: Run) => r.done.filter((d) => d.ok).length;
export const missed = (r: Run) => r.done.filter((d) => !d.ok).length;
/** Milliseconds played. A PC that slept does not make three minutes longer. */
export const elapsed = (r: Run, now = Date.now()) =>
  Math.min(
    wayOf(r.way).limit || Infinity,
    r.used + (r.since === undefined ? 0 : Math.max(0, now - r.since)),
  );
/** Milliseconds left. Nothing in a run without a clock. */
export function left(r: Run, now = Date.now()) {
  const { limit } = wayOf(r.way);
  return limit ? limit - elapsed(r, now) : undefined;
}
/** Puts a puzzle on the board and lets the clock run. */
export const deal = (r: Run, puzzle: Puzzle, now = Date.now()): Run => ({
  ...r,
  now: puzzle,
  since: r.since ?? now,
});
/** Stops the clock while there is nothing to solve. */
export const wait = (r: Run, now = Date.now()): Run => ({
  ...r,
  now: undefined,
  used: elapsed(r, now),
  since: undefined,
});
export const end = (
  r: Run,
  over: NonNullable<Run["over"]>,
  now = Date.now(),
): Run => ({ ...r, used: elapsed(r, now), since: undefined, over });
/** After the puzzle on the board went one way or the other. */
export function mark(
  r: Run,
  ok: boolean,
  move?: string,
  now = Date.now(),
): Run {
  if (!r.now || r.over) return r;
  const next = { ...r, done: [...r.done, { puzzle: r.now, ok, move }] };
  return missed(next) >= LIVES ? end(next, "lives", now) : next;
}
/** The hardest puzzle solved, 0 without one. */
export const peak = (r: Run) =>
  Math.max(0, ...r.done.filter((d) => d.ok).map((d) => d.puzzle.rating));
/** Seconds a puzzle took on average, once there are a few of them. */
export const pace = (r: Run) =>
  r.done.length > 2 ? elapsed(r) / 1000 / r.done.length : undefined;
/** What stays of a run. */
export type Past = {
  way: Way;
  score: number;
  missed: number;
  peak: number;
  date: number;
};
export const past = (r: Run, now = Date.now()): Past => ({
  way: r.way,
  score: solved(r),
  missed: missed(r),
  peak: peak(r),
  date: now,
});
export function readRuns(text: string | null): Past[] {
  try {
    const list = JSON.parse(text || "[]");
    if (!Array.isArray(list)) return [];
    const count = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
    return list.filter(
      (x) =>
        x &&
        ways.some((w) => w.id === x.way) &&
        [x.score, x.missed, x.peak, x.date].every(count),
    );
  } catch {
    return [];
  }
}
export const of = (runs: Past[], way: Way) => runs.filter((r) => r.way === way);
/** The highest score of one way to play. Nothing before the first run. */
export const best = (runs: Past[], way: Way) =>
  of(runs, way).length
    ? Math.max(...of(runs, way).map((r) => r.score))
    : undefined;
/** The runs with one more. The oldest go first, but never a personal best. */
export function remember(runs: Past[], run: Past, most = 200) {
  const all = [...runs, run],
    top = new Set(
      ways.map((w) =>
        of(all, w.id).reduce<Past | undefined>(
          (a, r) => (a && a.score >= r.score ? a : r),
          undefined,
        ),
      ),
    );
  return all.filter((r, i) => i >= all.length - most || top.has(r));
}
/** What the coach says after a run. `before` is the best one until then. */
export function comment(score: number, before?: number) {
  if (!score) return "Rough start. Shake it off and go again.";
  if (before === undefined)
    return score < 5
      ? "Now you know how it goes. Again?"
      : "That’s a mark to build on.";
  if (score > before) return "New best! You’ve never been this high.";
  if (score === before) return "You matched your best. One more next time.";
  if (before - score <= 2) return "So close to your best.";
  return score >= before / 2
    ? "Solid run. You have more in you."
    : "Not your day yet. Take your time on the easy ones.";
}
/** Time as a clock shows it, with tenths at the very end. */
export function clock(ms: number) {
  if (ms < 10000) return (Math.floor(ms / 100) / 10).toFixed(1);
  const s = Math.ceil(ms / 1000);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
