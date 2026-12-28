// Every game a connected account ever played, fetched from the newest month
// back to the first one. It can stop at any point, also in the middle of a
// day's work or with the app, and goes on where it was.
import type { Fetched, Older } from "./online";
import type { Study } from "./store";
import { take, type Account } from "./sync";
const DAY = 86400000;
/** Games worked through before the window gets a turn. */
const PART = 20;
/** Sets an account up for it, or lets it go on after a pause. */
export function begin(a: Account, now = Date.now()): Account {
  if (a.past) return { ...a, past: { ...a.past, paused: undefined } };
  // All that is newer than the oldest game seen is here already. A day more
  // covers every time zone.
  const from = Math.min(now, a.oldest ?? now) + DAY;
  return { ...a, past: { from, at: from, came: 0 } };
}
export const halted = (a: Account): Account =>
  a.past ? { ...a, past: { ...a.past, paused: true } } : a;
/** Whether there is still something to fetch, and nobody has paused it. */
export const digging = (a: Account) =>
  !!a.past && !a.past.paused && !a.past.done;
/** How much of the way back is done, from 0 to 1. */
export function shareOf({ past }: Account) {
  if (!past) return 0;
  if (past.done) return 1;
  const all = past.from - (past.to ?? past.from);
  return all > 0 ? Math.max(0, Math.min(1, (past.from - past.at) / all)) : 0;
}
/** "March 2019", the month it has come to. */
export const reached = ({ past }: Account) =>
  past && past.at < past.from
    ? new Date(past.at).toLocaleDateString("en", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : "";
/**
 * One step back: a month of Chess.com, or a page of Lichess. The account is
 * read again after every wait, because it can be changed in the meantime.
 */
export async function dig(desk: {
  account: () => Account | undefined;
  items: () => Study[];
  dropped: () => Set<string>;
  ask: (a: Account, at: number) => Promise<Older>;
  keep: (a: Account, added: Study[]) => void;
  /** Called between small parts of the work. */
  breathe: () => Promise<void>;
}): Promise<"more" | "done" | "stopped"> {
  const a = desk.account();
  if (!a?.past || !digging(a)) return "stopped";
  const page = await desk.ask(a, a.past.at),
    dropped = desk.dropped(),
    made = new Map<string, Study>();
  let seen = a;
  for (let i = 0; i < page.games.length; i += PART) {
    const part: Fetched[] = page.games.slice(i, i + PART),
      { added, account } = take(
        desk.items(),
        seen,
        part,
        Date.now(),
        dropped,
        Infinity,
        true,
      );
    seen = account;
    for (const s of added) made.set(s.source!.id, s);
    await desk.breathe();
  }
  const now = desk.account();
  if (!now?.past) return "stopped";
  // Another kind of game was switched on or off: this part is read once more.
  if (now.speeds.join() !== a.speeds.join()) return "more";
  // A check for new games may have brought some of them in the meantime.
  const have = new Set(
      desk
        .items()
        .filter((s) => s.source?.site === a.site)
        .map((s) => s.source!.id),
    ),
    added = [...made.values()].filter((s) => !have.has(s.source!.id)),
    oldest = Math.min(now.oldest ?? Infinity, seen.oldest ?? Infinity);
  desk.keep(
    {
      ...now,
      newest: now.newest ?? seen.newest,
      oldest: Number.isFinite(oldest) ? oldest : undefined,
      checked: Date.now(),
      past: {
        ...now.past,
        at: page.at,
        to: page.to,
        came: now.past.came + added.length,
        done: page.done || undefined,
      },
    },
    added,
  );
  return page.done ? "done" : now.past.paused ? "stopped" : "more";
}
