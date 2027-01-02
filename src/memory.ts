// What the coach remembers of earlier games: how often the same thing went
// wrong, and the boards it happened on. Everything is counted from reviews, and
// only games before the one on the board count.
import {
  trick,
  cases,
  said,
  weaknesses,
  type Case,
  type Kind,
} from "./weakness";
import type { Chess } from "chessops/chess";
import type { Played } from "./progress";
import type { Row } from "./review";
export type Memory = {
  text: string;
  /** The latest times, from different games. */
  cases: Case[];
  /** It went well this time. */
  good?: boolean;
};
/** A game as far as the memory needs it. */
export type Now = Pick<Played, "id" | "date" | "white" | "rows" | "fen"> & {
  /** The first move the two played themselves, in a game taken up later. */
  from?: number;
};
/** What the student did in it, without the moves from before it was taken up. */
const own = (now: Now) =>
  cases(now as Played).filter((c) => c.i >= (now.from ?? 0));
const WEEK = 7 * 864e5,
  LAST = 20;
const nth =
  " first second third fourth fifth sixth seventh eighth ninth tenth".split(
    " ",
  );
const which = (n: number) => nth[n] || n + "th";
export const things: Partial<Record<Kind, string>> = {
  hung: "piece left hanging",
  trade: "trade that cost too much",
  mated: "mate you walked into",
  forked: "fork you walked into",
  pinned: "pin you walked into",
  skewered: "skewer you walked into",
  mate: "mate that got away",
  free: "free piece left on the board",
  fork: "fork you missed",
  pin: "pin you missed",
  skewer: "skewer you missed",
  king: "time a pawn move opened your king",
};
/** The games before this one, the latest last. */
export const before = (games: Played[], now: Now) =>
  games.filter((g) => g.id !== now.id && g.date <= now.date).slice(-LAST);
/** The latest cases, one of each game. */
const boards = (list: Case[], most = 3) =>
  list
    .filter((c, i) => list.findIndex((x) => x.game === c.game) === i)
    .slice(0, most);
/** "You left a piece hanging in 4 of the 20 games before this one." */
function often(kind: Kind, past: Played[]) {
  const hits = past.map((g) => cases(g).some((c) => c.kind === kind)),
    n = hits.filter(Boolean).length,
    ago = past.length - hits.lastIndexOf(true);
  if (!n) return "";
  if (n > 1)
    return `You ${said[kind]} in ${n} of the ${past.length} games before this one.`;
  return ago === 1
    ? `You ${said[kind]} in the game before this one, too.`
    : `The last time you ${said[kind]} was ${ago} games ago.`;
}
/** What comes to mind at a move of the student. */
export function remember(
  games: Played[],
  now: Now,
  r: Row,
  p: Chess,
  /** Advice that counts the same slips in this game already. */
  counted = false,
  today = Date.now(),
): Memory | undefined {
  if (r.white !== now.white) return;
  const past = before(games, now);
  if (!past.length) return;
  const all = past.flatMap(cases).reverse(),
    here = own(now),
    slip = here.find((c) => c.i === r.i);
  if (slip) {
    const same = all.filter((c) => c.kind === slip.kind),
      since = new Set(
        past.filter((g) => now.date - g.date < WEEK).map((g) => g.id),
      ),
      recent = same.filter((c) => since.has(c.game)),
      earlier = here.filter((c) => c.kind === slip.kind && c.i < r.i),
      thing = things[slip.kind];
    if (!same.length)
      return past.length >= 10
        ? {
            text: `That’s rare for you: it didn’t happen once in the ${past.length} games before this one.`,
            cases: [],
          }
        : undefined;
    if (thing && recent.length && !counted) {
      // "That's the third knight", when it was a knight each time.
      const role = (c: Case) => c.p.board.getRole(square(c.marks[0])),
        mine = role(slip),
        alike = [...recent, ...earlier].filter((c) => role(c) === mine),
        named = slip.kind === "hung" && mine && alike.length >= 2,
        n = (named ? alike : [...recent, ...earlier]).length + 1;
      return {
        text:
          `That’s the ${which(n)} ${named ? mine + " left hanging" : thing} ` +
          (today - now.date < WEEK ? "this week." : "within a week."),
        cases: boards(named ? alike.filter((c) => c.game !== now.id) : recent),
      };
    }
    return { text: often(slip.kind, past), cases: boards(same) };
  }
  // The same chance as before, and this time it was taken.
  if (r.best.pv[0] !== r.actual.pv[0] || r.forced || r.label === "Book") return;
  const kind = trick(p, r.actual.pv)?.kind;
  if (!kind) return;
  const same = all.filter((c) => c.kind === kind),
    text = often(kind, past).replace(", too", "");
  if (!same.length) return;
  return {
    text: text + " This time you saw it.",
    cases: boards(same),
    good: true,
  };
}
const square = (s: string) => s.charCodeAt(0) - 97 + 8 * (+s[1] - 1);
/** The thing that went wrong most before, and how it went in this game. */
export function growth(games: Played[], now: Now): string {
  const past = before(games, now),
    w = weaknesses(past).find((x) => things[x.kind]);
  if (
    !w ||
    now.rows.filter((r) => r.white === now.white && r.i >= (now.from ?? 0))
      .length < 20
  )
    return "";
  // Something that goes wrong now and then says little when it does not.
  if (past.filter((g) => cases(g).some((c) => c.kind === w.kind)).length < 3)
    return "";
  const n = own(now).filter((c) => c.kind === w.kind).length,
    was = often(w.kind, past);
  if (!was) return "";
  return n ? was + " It happened again here." : was + " Not once in this one.";
}
