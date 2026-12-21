// Chess accounts the student has connected, and what came in from them.
// An account is only a user name on a site. No password is ever asked for:
// the sites hand out finished games of any player to anyone.
import { parseGames } from "./game";
import { sites, speeds, type Fetched, type Site, type Speed } from "./online";
import type { Study } from "./store";
export type Account = {
  site: Site;
  /** As the site writes it. */
  name: string;
  /** Kinds of games to bring in. */
  speeds: Speed[];
  /** When the newest and the oldest game seen so far ended. */
  newest?: number;
  oldest?: number;
  /** When the site last answered. */
  checked?: number;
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
      )
        out.push({
          site: a.site as Site,
          name: a.name,
          speeds: Array.isArray(a.speeds)
            ? speeds.filter((k) => a.speeds!.includes(k))
            : [...speeds],
          newest: moment(a.newest),
          oldest: moment(a.oldest),
          checked: moment(a.checked),
        });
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
  return name("White") + "|" + name("Black") + "|" + moves;
}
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
): { added: Study[]; account: Account } {
  const known = new Set(
      items.filter((s) => s.source?.site === a.site).map((s) => s.source!.id),
    ),
    pasted = new Set(
      items
        .filter((s) => !s.source && !s.example && !s.match)
        .map((s) => fingerprint(s.original)),
    ),
    added: Study[] = [];
  for (const g of games) {
    if (!a.speeds.includes(g.speed) || known.has(g.id)) continue;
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
    });
  }
  const times = games.map((g) => g.when),
    low = Math.min(a.oldest || Infinity, ...times);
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
export function rangeFor(a: Account, older = false) {
  return older && a.oldest
    ? { until: a.oldest, max: 20 }
    : a.newest
      ? { since: a.newest, max: 50 }
      : { max: 20 };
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
