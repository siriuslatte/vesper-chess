// Chess accounts the student has connected, and what came in from them.
// An account is only a user name on a site. No password is ever asked for:
// the sites hand out finished games of any player to anyone.
import { INITIAL_FEN, parseGames } from "./game";
import {
  sites,
  speeds,
  type Fetched,
  type Range,
  type Site,
  type Speed,
} from "./online";
import type { Study } from "./store";
/** From one moment to another, without the two. */
type Stretch = { since: number; until: number };
export type Account = {
  site: Site;
  /** As the site writes it. */
  name: string;
  /** Kinds of games to bring in. */
  speeds: Speed[];
  /** When the newest and the oldest game seen so far ended. */
  newest?: number;
  oldest?: number;
  /** Where games between those two may still be missing, the newest first. */
  gaps?: Stretch[];
  /** When the site last answered. */
  checked?: number;
  /** The way back through every older game, once it was asked for. */
  past?: Past;
};
export type Past = {
  /** Where it began, how far it has come and where the first game lies. */
  from: number;
  at: number;
  to?: number;
  /** Games that came in. */
  came: number;
  paused?: boolean;
  done?: boolean;
};
export const siteName: Record<Site, string> = {
  "chess.com": "Chess.com",
  lichess: "Lichess",
};
export const speedName: Record<Speed, string> = {
  bullet: "Bullet",
  blitz: "Blitz",
  rapid: "Rapid",
  daily: "Daily",
};
/** A user name as both sites allow them. */
export const validName = (name: string) => /^[A-Za-z0-9_-]{2,30}$/.test(name);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const sameAccount = (
  a: Pick<Account, "site" | "name">,
  b: Pick<Account, "site" | "name">,
) => a.site === b.site && same(a.name, b.name);
const moment = (x: unknown) =>
  typeof x === "number" && Number.isFinite(x) && x > 0 ? x : undefined;
function pastOf(x?: Partial<Past>): Past | undefined {
  const from = moment(x?.from),
    at = moment(x?.at);
  if (!x || !from || !at) return;
  return {
    from,
    at,
    to: moment(x.to),
    came: moment(x.came) ?? 0,
    paused: x.paused === true || undefined,
    done: x.done === true || undefined,
  };
}
/** All that lies between the marks, to be looked through once more. */
const between = (newest?: number, oldest?: number): Stretch[] =>
  newest && oldest ? [{ since: oldest - 1, until: newest + 1 }] : [];
/** Whatever was saved, as far as it still makes sense. */
export function readAccounts(text: string | null): Account[] {
  const out: Account[] = [];
  try {
    for (const a of JSON.parse(text || "[]") as Partial<Account>[])
      if (
        a &&
        sites.includes(a.site as Site) &&
        typeof a.name === "string" &&
        validName(a.name) &&
        !out.some((x) => sameAccount(x, a as Account))
      ) {
        const newest = moment(a.newest),
          oldest = moment(a.oldest),
          past = pastOf(a.past);
        out.push({
          site: a.site as Site,
          name: a.name,
          speeds: Array.isArray(a.speeds)
            ? speeds.filter((k) => a.speeds!.includes(k))
            : [...speeds],
          newest,
          oldest,
          // Up to version 1.7.1 games could be missed without a note of it.
          gaps: Array.isArray(a.gaps)
            ? a.gaps.filter((g) => moment(g?.since) && moment(g?.until))
            : between(newest, oldest),
          checked: moment(a.checked),
          ...(past && { past }),
        });
      }
  } catch {}
  return out;
}
/**
 * Who played and every move, without clocks, comments or numbering. The same
 * game gives the same text whichever way it reached the library.
 */
export function fingerprint(pgn: string) {
  const name = (k: string) =>
    (pgn.match(new RegExp("\\[" + k + ' "([^"]*)"'))?.[1] || "").toLowerCase();
  const moves = pgn
    .replace(/\[[^\]\n]*\]\s*\n/g, "")
    .replace(/\{[^}]*\}|\([^)]*\)|\$\d+/g, " ")
    .replace(/\d+\.+|1-0|0-1|1\/2-1\/2|\*|[?!]/g, " ")
    .trim()
    .split(/\s+/)
    .join(" ");
  const fen = pgn.match(/\[FEN "([^"]*)"/)?.[1];
  return (
    name("White") +
    "|" +
    name("Black") +
    "|" +
    moves +
    (fen && fen !== INITIAL_FEN ? "|" + fen : "")
  );
}
const prints = new WeakMap<Study, { of: string; is: string }>();
/** The same for a saved game, worked out once. */
export function fingerprintOf(s: Study) {
  let known = prints.get(s);
  if (known?.of !== s.original)
    prints.set(s, (known = { of: s.original, is: fingerprint(s.original) }));
  return known!.is;
}
/** Turns a kind of game on or off. What was skipped of it so far comes in. */
export const switched = (a: Account, k: Speed): Account =>
  a.speeds.includes(k)
    ? { ...a, speeds: a.speeds.filter((s) => s !== k) }
    : {
        ...a,
        speeds: speeds.filter((s) => s === k || a.speeds.includes(s)),
        gaps: between(a.newest, a.oldest),
      };
/**
 * Games the library does not have yet, as studies, and the account once it
 * has seen them. A game that was pasted in by hand earlier is not added
 * twice: it has the same players and the same moves.
 */
export function take(
  items: Study[],
  a: Account,
  games: Fetched[],
  now = Date.now(),
  /** Games that were deleted, as site and id. They stay out. */
  dropped?: Set<string>,
  /** Games to add. The ones after them count as not seen. */
  most = Infinity,
  /** Old games. They wait with their review until they are opened. */
  quiet = false,
): { added: Study[]; account: Account } {
  const known = new Set(
      items.filter((s) => s.source?.site === a.site).map((s) => s.source!.id),
    ),
    pasted = new Set(
      items
        .filter((s) => !s.source && !s.example && !s.match)
        .map(fingerprintOf),
    ),
    added: Study[] = [],
    times: number[] = [];
  for (const g of games) {
    if (added.length >= most) break;
    times.push(g.when);
    if (!g.speed || !a.speeds.includes(g.speed) || known.has(g.id)) continue;
    if (dropped?.has(a.site + ":" + g.id)) continue;
    known.add(g.id);
    if (pasted.has(fingerprint(g.pgn))) continue;
    try {
      // Variants and broken records are left out.
      if (parseGames(g.pgn).length !== 1) continue;
    } catch {
      continue;
    }
    added.push({
      id: crypto.randomUUID(),
      original: g.pgn,
      pgn: g.pgn,
      saved: [],
      attempts: [],
      date: g.when,
      source: {
        site: a.site,
        id: g.id,
        ...(g.theirs && { accuracy: g.theirs }),
      },
      own: same(g.white, a.name)
        ? "White"
        : same(g.black, a.name)
          ? "Black"
          : undefined,
      ...(quiet && { quiet }),
    });
  }
  const low = Math.min(a.oldest || Infinity, ...times);
  return {
    added,
    account: {
      ...a,
      newest: Math.max(a.newest || 0, ...times) || undefined,
      oldest: Number.isFinite(low) ? low : undefined,
      checked: now,
    },
  };
}
/** What to ask a site for: everything new, or a page of older games. */
export function rangeFor(a: Account, older = false): Range {
  return older && a.oldest
    ? { until: a.oldest, max: 20 }
    : a.newest
      ? { since: a.newest, max: 50 }
      : { max: 20 };
}
/** What may still be missing, now that these games came for that range. */
function unseen(a: Account, { since, until, max }: Range, games: Fetched[]) {
  const gaps = a.gaps || [];
  if (since === undefined) return gaps;
  // A full answer holds the newest games, and there can be more before them.
  // The last one is asked for again, in case another ended in its second.
  const low = Math.min(...games.map((g) => g.when)) + 1,
    rest =
      games.length >= max && low < (until ?? Infinity)
        ? [{ since, until: low }]
        : [];
  if (until === undefined) return [...rest, ...gaps];
  // It is not there any more when a kind was switched on in the meantime.
  return gaps.flatMap((g) =>
    g.since === since && g.until === until ? rest : [g],
  );
}
/** How often one check asks a site. The rest waits for the next check. */
const PAGES = 4;
/**
 * One check of an account: what is new and then what is missing, or a page of
 * older games. The account is read again after every answer, because it can be
 * changed in the meantime. Returns whether it stopped before it found an older
 * game to add.
 */
export async function look(
  desk: {
    account: () => Account | undefined;
    items: () => Study[];
    dropped: () => Set<string>;
    ask: (a: Account, range: Range) => Promise<Fetched[]>;
    keep: (a: Account, added: Study[]) => void;
  },
  older = false,
) {
  let a = desk.account(),
    range = a && rangeFor(a, older),
    count = 0,
    more = false;
  for (let page = 0; a && range && page < PAGES; page++) {
    const games = await desk.ask(a, range);
    a = desk.account();
    if (!a) break;
    const { added, account } = take(
      desk.items(),
      a,
      games,
      Date.now(),
      desk.dropped(),
      older ? 20 : undefined,
      // Once all games are here, a gap means a kind that was switched on: it
      // can hold years of them.
      !!a.past && range.until !== undefined,
    );
    account.gaps = unseen(a, range, games);
    desk.keep(account, added);
    count += added.length;
    // Older games of other kinds are passed over until some can be added.
    const { gaps, oldest } = account;
    more = older && !count && !!oldest && oldest < (range.until ?? Infinity);
    range = older
      ? more
        ? { until: oldest, max: 100 }
        : undefined
      : gaps[0] && { ...gaps[0], max: 100 };
    a = account;
  }
  return more;
}
/** "5 minutes ago", for the last time a site was asked. */
export function ago(then: number, now = Date.now()) {
  const minutes = Math.round((now - then) / 60000);
  return minutes < 1
    ? "just now"
    : minutes < 60
      ? minutes + (minutes === 1 ? " minute ago" : " minutes ago")
      : minutes < 1440
        ? Math.round(minutes / 60) + (minutes < 90 ? " hour ago" : " hours ago")
        : Math.round(minutes / 1440) +
          (minutes < 2160 ? " day ago" : " days ago");
}
/** A failed request, in words for the student. */
export function trouble(e: unknown, site: Site) {
  const text = String(e);
  return /Not found/.test(text)
    ? "There is no " + siteName[site] + " player with that name."
    : /Waiting for the server|answered 429/.test(text)
      ? siteName[site] + " asked for a break. Try again in a minute."
      : /answered \d+/.test(text)
        ? siteName[site] + " did not answer. Try again later."
        : "No connection to " + siteName[site] + ".";
}
