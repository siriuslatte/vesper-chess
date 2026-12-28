// How the student's games go over time: a stretch of them against the one
// before it, and where the points are lost.
import type { Mine } from "./games";
import { speeds, type Speed } from "./online";
import { byPhase, lasted, phases, type Played } from "./progress";
import { labels, sideAccuracy, type Row } from "./review";
import { siteName, speedName } from "./sync";
/** An average of fewer games than this says nothing. */
export const few = 3;
/** Two averages are compared only when both rest on this many games. */
export const enough = 5;
export const mean = (list: number[]) =>
  list.length ? list.reduce((s, x) => s + x, 0) / list.length : undefined;
/** An average, once there are enough games for one. */
const usual = (list: number[]) => (list.length < few ? undefined : mean(list));
const known = <T>(list: (T | undefined)[]) =>
  list.filter((x): x is T => x !== undefined);
export type Range = "30" | "90" | "all";
export const ranges: [Range, string][] = [
  ["30", "30 days"],
  ["90", "90 days"],
  ["all", "All"],
];
/**
 * When a range starts and when the equally long one before it did. Both are
 * whole days on the student's calendar, and today is the last of them.
 */
export function stretch(range: Range, now = Date.now()) {
  if (range === "all") return { from: -Infinity };
  const d = new Date(now),
    n = Number(range),
    back = (days: number) =>
      new Date(d.getFullYear(), d.getMonth(), d.getDate() - days).getTime();
  return { from: back(n - 1), before: back(2 * n - 1) };
}
/** The shortest range that has something to show. */
export function fitting(games: Mine[], now = Date.now()): Range {
  const full = (["30", "90"] as const).find((r) => {
    const { from } = stretch(r, now);
    return games.filter((g) => g.rows.length && g.date >= from).length >= 10;
  });
  return full || "all";
}
export type Choice = {
  side: "" | "white" | "black";
  speed: "" | Speed;
  family: string;
  foe: "" | "people" | "bots";
};
/** Everything, no filter set. */
export const whole: Choice = { side: "", speed: "", family: "", foe: "" };
const traits: { [K in keyof Choice]: (g: Mine) => Choice[K] } = {
  side: (g) => (g.white ? "white" : "black"),
  speed: (g) => g.speed || "",
  family: (g) => g.family,
  foe: (g) => (g.bot ? "bots" : "people"),
};
const keys = Object.keys(whole) as (keyof Choice)[];
export const narrow = (games: Mine[], c: Choice) =>
  games.filter((g) => keys.every((k) => !c[k] || traits[k](g) === c[k]));
export type Options = Record<keyof Choice, [string, string][]>;
/** What each filter can be set to. A filter without a choice has nothing. */
export function options(games: Mine[]): Options {
  const count = (k: keyof Choice) => {
    const out = new Map<string, number>();
    for (const g of games) {
      const v = traits[k](g);
      if (v) out.set(v, (out.get(v) || 0) + 1);
    }
    return out;
  };
  const listed = (k: keyof Choice, names: [string, string][]) => {
    const all = count(k),
      there = names.filter(([v]) => all.has(v));
    return there.length > 1 ? there : [];
  };
  const families = [...count("family")]
    .filter(([, n]) => n >= few)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name]): [string, string] => [name, name]);
  return {
    side: listed("side", [
      ["white", "White"],
      ["black", "Black"],
    ]),
    speed: listed(
      "speed",
      speeds.map((s) => [s, speedName[s]]),
    ),
    // One opening is a choice as soon as there are other games too.
    family: count("family").size > 1 ? families : [],
    foe: listed("foe", [
      ["people", "People"],
      ["bots", "Bots"],
    ]),
  };
}
/** Drops what is no longer offered, so no filter stays on out of sight. */
export function settle(c: Choice, offered: Options): Choice {
  const out = { ...c };
  for (const k of keys)
    if (!offered[k].some(([v]) => v === c[k])) (out[k] as string) = "";
  return out;
}
export type Sum = {
  games: number;
  won: number;
  drawn: number;
  lost: number;
  /** Share of the points, from 0 to 100. */
  score?: number;
  /** Games with a finished review, which the next numbers rest on. */
  reviewed: number;
  accuracy?: number;
  /** Per game. */
  blunders?: number;
};
const own = (g: Mine) => g.rows.filter((r) => r.white === g.white);
const has = (g: Mine) => g.accuracy !== undefined;
export function sum(games: Mine[]): Sum {
  const scores = known(games.map((g) => g.score)),
    count = (x: number) => scores.filter((s) => s === x).length,
    score = usual(scores),
    done = games.filter(has);
  return {
    games: games.length,
    won: count(1),
    drawn: count(0.5),
    lost: count(0),
    score: score === undefined ? undefined : 100 * score,
    reviewed: done.length,
    accuracy: usual(done.map((g) => g.accuracy!)),
    blunders: usual(
      done.map((g) => own(g).filter((r) => r.label === "Blunder").length),
    ),
  };
}
/** The average level the games showed. */
export const levelOf = (games: Mine[]) =>
  usual(known(games.map((g) => g.rating)));
/** The numbers of an earlier stretch that a later one can be held against. */
export function against(
  now: Sum,
  before?: Sum,
  /** Games both need. */
  least = enough,
): Partial<Sum> {
  if (!before) return {};
  const played = (s: Sum) => s.won + s.drawn + s.lost,
    both = (n: (s: Sum) => number) => n(now) >= least && n(before) >= least,
    judged = both((s) => s.reviewed);
  return {
    score: both(played) ? before.score : undefined,
    accuracy: judged ? before.accuracy : undefined,
    blunders: judged ? before.blunders : undefined,
  };
}
/**
 * The games of a range, and how they compare with the range before. `since`
 * is when the library begins, which can be long before the first of these.
 */
export function compared(
  games: Mine[],
  range: Range,
  now = Date.now(),
  since = games[0]?.date,
) {
  const { from, before } = stretch(range, now),
    list = games.filter((g) => g.date >= from),
    total = sum(list);
  const old =
    before === undefined
      ? undefined
      : sum(games.filter((g) => g.date >= before && g.date < from));
  return {
    list,
    sum: total,
    was: {
      ...against(total, old),
      // How many were played says something only if games were kept back then.
      games: old && since <= before! ? old.games : undefined,
    },
  };
}
/**
 * The stretch of time a chart of these games covers. A range runs up to
 * today, all games run up to the last of them.
 */
export function frame(list: Mine[], range: Range, now = Date.now()) {
  const last = list.at(-1)?.date ?? now,
    // A game from a clock that ran ahead still belongs on the chart.
    to = range === "all" ? last : Math.max(now, last);
  // Games of one evening do not fill the whole width.
  return { from: Math.min(list[0]?.date ?? to, to - 4 * 86400000), to };
}
/** One game as progress.ts reads it, from the other side when asked. */
export const asPlayed = (g: Mine, white = g.white): Played => ({
  id: g.id,
  date: g.date,
  white,
  // Worked out when it is read, like everywhere else.
  get accuracy() {
    return white === g.white ? g.accuracy! : sideAccuracy(g.rows, white);
  },
  score: g.score,
  rows: g.rows,
  fen: g.standard ? undefined : g.s.pgn.match(/\[FEN "([^"]+)"\]/)?.[1],
});
const kept = new WeakMap<Row[], (number | undefined)[][]>();
/** Accuracy of a side in each phase of a game that lasted long enough in it. */
export function phased(g: Mine, white = g.white) {
  const both = kept.get(g.rows) || [];
  kept.set(g.rows, both);
  return (both[+white] ??= byPhase([asPlayed(g, white)], 1).map(
    (p) => p.accuracy,
  ));
}
export type Part = { id: string; name: string; games: number; value?: number };
/**
 * Accuracy by phase, color and speed. Each only when there are two or more.
 * The phases take most of the time, so they can come a moment later: until
 * then their bars have no value.
 */
export function parts(games: Mine[], whole = true): Part[][] {
  const done = games.filter(has),
    marks = whole ? done.map((g) => phased(g)) : [];
  const by = (id: string, name: string, list: number[]): Part => ({
    id,
    name,
    games: list.length,
    value: usual(list),
  });
  const group = (names: [string, string][], pick: (g: Mine) => string) =>
    names.map(([id, name]) =>
      by(
        id,
        name,
        done.filter((g) => pick(g) === id).map((g) => g.accuracy!),
      ),
    );
  return [
    phases.map((name, i) =>
      whole
        ? by(name, name, known(marks.map((m) => m[i])))
        : { id: name, name, games: done.filter((g) => lasted(g, name)).length },
    ),
    group(
      [
        ["white", "White"],
        ["black", "Black"],
      ],
      traits.side,
    ),
    group(
      speeds.map((s) => [s, speedName[s]]),
      traits.speed,
    ),
  ]
    .map((list) => list.filter((p) => p.games))
    .filter((list) => list.length > 1);
}
/** How often each label comes up in a game, once there are enough games. */
export function labelled(games: Mine[]) {
  const done = games.filter(has);
  if (done.length < few) return [];
  const count = new Map<string, number>();
  for (const g of done)
    for (const r of own(g)) count.set(r.label, (count.get(r.label) || 0) + 1);
  return labels.map((name) => ({
    name,
    each: (count.get(name) || 0) / done.length,
  }));
}
export type Metric = "accuracy" | "rating" | "elo";
/** Ratings of one kind. Blitz and rapid are never one line. */
export type Pool = {
  id: string;
  name: string;
  /** The account they belong to. */
  player: string;
  games: number;
  /** The rating in the newest of the games, and in the oldest. */
  last: number;
  first: number;
};
/**
 * Lichess has a rating for slow games of their own, and other limits. These
 * are the seconds a game of 40 moves gives each side.
 */
const lichess: [number, string][] = [
  [30, "UltraBullet"],
  [180, "Bullet"],
  [480, "Blitz"],
  [1500, "Rapid"],
  [Infinity, "Classical"],
];
function kindOf(g: Mine) {
  if (g.s.source?.site !== "lichess" || g.base === undefined)
    return g.speed ? speedName[g.speed] : "Rated";
  const time = g.base + 40 * (g.plus || 0);
  return lichess.find(([limit]) => time < limit)![1];
}
/** The site, the kind of game and the account. Each has a rating of its own. */
const poolOf = (g: Mine) =>
  [g.s.source?.site || "", kindOf(g), (g.name || "").toLowerCase()].join(":");
/** Every kind of rating the games state, the most played first. */
export function pools(games: Mine[]): Pool[] {
  const out = new Map<string, Pool>();
  for (const g of games) {
    if (g.elo === undefined || g.bot) continue;
    const id = poolOf(g),
      old = out.get(id);
    if (old) Object.assign(old, { games: old.games + 1, last: g.elo });
    else
      out.set(id, {
        id,
        name: kindOf(g),
        player: g.name || "",
        games: 1,
        last: g.elo,
        first: g.elo,
      });
  }
  const list = [...out.values()].sort((a, b) => b.games - a.games),
    /** The accounts on each site. */
    sites = new Map<string, Set<string>>();
  for (const { id, player } of list) {
    const site = id.split(":")[0];
    sites.set(site, (sites.get(site) || new Set()).add(player.toLowerCase()));
  }
  for (const p of list) {
    const site = p.id.split(":")[0] as keyof typeof siteName;
    if (sites.size > 1 && siteName[site])
      p.name = siteName[site] + " " + p.name.toLowerCase();
    if (sites.get(site)!.size > 1) p.name += " · " + p.player;
  }
  return list;
}
/** What the rating of these pools is called. */
export function ratingName(list: Pool[]) {
  const sites = new Set(list.map((p) => p.id.split(":")[0])),
    [only] = sites;
  return sites.size === 1 && only in siteName
    ? siteName[only as keyof typeof siteName] + " rating"
    : "Site rating";
}
export type Spot = { g: Mine; at: number; value: number };
/** One point for every game that has the number. */
export const spots = (games: Mine[], metric: Metric, pool?: string): Spot[] =>
  games.flatMap((g) => {
    const value =
      metric !== "elo" ? g[metric] : poolOf(g) === pool ? g.elo : undefined;
    return value === undefined ? [] : [{ g, at: g.date, value }];
  });
/** The numbers the library has at all, so no switch leads to nothing. */
export const measured = (games: Mine[]): Metric[] =>
  (["accuracy", "rating", "elo"] as const).filter((m) =>
    games.some((g) => g[m] !== undefined && !(m === "elo" && g.bot)),
  );
/** Something counted in equal slices of a stretch, for the small columns. */
export function slices(
  games: Mine[],
  from: number,
  to: number,
  count: number,
  value: (list: Mine[]) => number,
) {
  const size = (to - from) / count || 1;
  return Array.from({ length: count }, (_, i) =>
    value(
      games.filter(
        (g) =>
          Math.max(
            0,
            Math.min(count - 1, Math.floor((g.date - from) / size)),
          ) === i,
      ),
    ),
  );
}
