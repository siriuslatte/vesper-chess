// What the library shows of a game, and which games it shows.
import type { Chess } from "chessops/chess";
import { mainTrace, type RecordGame } from "./game";
import { gameOf, ownRows, sideOf } from "./mistakes";
import type { Speed } from "./online";
import { opening, sideAccuracy, type Row } from "./review";
import type { Study } from "./store";
import { dayOf } from "./tactics";
import { familyOf } from "./training";
export type Card = {
  s: Study;
  g: RecordGame;
  /** The last position and the move that led to it, found when asked for. */
  readonly p: Chess;
  readonly last?: string;
  moves: number;
  /** "Italian Game: Two Knights Defense", and "Italian Game" for the family. */
  opening: string;
  family: string;
  white: string;
  black: string;
  elo: [string, string];
  result: string;
  /** The student's side and how it went, when that is known. */
  mine?: "white" | "black";
  outcome?: "won" | "lost" | "drawn";
  speed?: Speed;
  from: "chess.com" | "lichess" | "bot" | "file";
  state: "reviewed" | "part" | "open";
  /** Accuracy of White and Black once the review is complete. */
  /** Of White or Black. It takes some work, so it waits until asked. */
  accuracy?: (white: boolean) => number;
  /** Everything a search can find, in lower case. */
  text: string;
};
const tag = (g: RecordGame, k: string) => {
  const v = g.headers.get(k) || "";
  return v === "?" ? "" : v;
};
/** When a game was played, with the year if that is long ago or not known. */
export function playedOn(c: Card, known = false) {
  // Only a pasted game needs its tag. The others know when they were played,
  // and their tag may be the day in another time zone.
  const date = c.s.match || c.s.source ? "" : c.g.headers.get("Date") || "";
  const d = /^\d{4}\.\d\d\.\d\d$/.test(date)
    ? new Date(date.replaceAll(".", "-") + "T12:00")
    : new Date(c.s.date);
  return d.toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: known || Date.now() - d.getTime() < 3e10 ? undefined : "numeric",
  });
}
/** Bullet, blitz, rapid or daily, from the clock a game was played with. */
export function speedOf(control: string): Speed | undefined {
  if (control.includes("/")) return "daily";
  const [base, plus = "0"] = control.split("+");
  if (!/^\d+$/.test(base) || !/^\d+$/.test(plus)) return;
  const time = +base + 40 * +plus;
  return time < 180 ? "bullet" : time < 600 ? "blitz" : "rapid";
}
const kept = new Map<
  string,
  { pgn: string; rows?: Row[]; me: string; own: Study["own"]; card: Card }
>();
/** Reads a game once, and again only when it, its review or its side changed. */
export function describe(s: Study, book: string, me: string): Card {
  const rows = s.report?.rows,
    own = rows && ownRows(s, rows),
    old = kept.get(s.id);
  if (
    old &&
    old.pgn === s.pgn &&
    old.rows === rows &&
    old.me === me &&
    old.own === s.own
  ) {
    old.card.s = s;
    return old.card;
  }
  const g = gameOf(s),
    white = tag(g, "White") || "White",
    black = tag(g, "Black") || "Black",
    result = tag(g, "Result"),
    mine = sideOf(s, me),
    name = opening(g, book).name.replace(/^\w\d\d · /, ""),
    done = !!s.report?.complete;
  // Playing a game through takes the most time, and only the games on screen
  // need it.
  let end: { p: Chess; last?: string } | undefined;
  const ending = () => {
    if (!end) {
      const { p, root } = mainTrace(g);
      end = { p, last: root.moves.at(-1) };
    }
    return end;
  };
  const card: Card = {
    s,
    g,
    get p() {
      return ending().p;
    },
    get last() {
      return ending().last;
    },
    moves: Math.ceil([...g.moves.mainline()].length / 2),
    opening: name,
    family: familyOf(name),
    white,
    black,
    elo: [tag(g, "WhiteElo"), tag(g, "BlackElo")],
    result,
    mine,
    outcome: !mine
      ? undefined
      : result === "1/2-1/2"
        ? "drawn"
        : result === "1-0" || result === "0-1"
          ? (result === "1-0") === (mine === "white")
            ? "won"
            : "lost"
          : undefined,
    speed: speedOf(tag(g, "TimeControl")),
    from: s.match ? "bot" : s.source ? s.source.site : "file",
    state: done ? "reviewed" : s.report ? "part" : "open",
    accuracy:
      done && [true, false].every((w) => own?.some((r) => r.white === w))
        ? (white) => sideAccuracy(own!, white)
        : undefined,
    text: [white, black, name, tag(g, "Event"), tag(g, "Date"), result]
      .join(" ")
      .toLowerCase(),
  };
  kept.set(s.id, { pgn: s.pgn, rows, me, own: s.own, card });
  return card;
}
export type View = {
  tab: "new" | "all" | "archive";
  text: string;
  /** An opening family, or "any". */
  opening: string;
  from: "any" | Card["from"];
  outcome: "any" | "won" | "lost" | "drawn";
  side: "any" | "white" | "black";
  speed: "any" | Speed;
  state: "any" | "reviewed" | "open";
  sort: "newest" | "oldest" | "best" | "worst";
};
export const everything: View = {
  tab: "all",
  text: "",
  opening: "any",
  from: "any",
  outcome: "any",
  side: "any",
  speed: "any",
  state: "any",
  sort: "newest",
};
/** How many filters are set, apart from the tab and the order. */
export const narrowed = (v: View) =>
  +!!v.text.trim() +
  +(v.opening !== "any") +
  +(v.from !== "any") +
  +(v.outcome !== "any") +
  +(v.side !== "any") +
  +(v.speed !== "any") +
  +(v.state !== "any");
/** The student's own accuracy, or the mean of both sides. */
export const mark = (c: Card) =>
  !c.accuracy
    ? undefined
    : c.mine
      ? c.accuracy(c.mine === "white")
      : (c.accuracy(true) + c.accuracy(false)) / 2;
/** The games of one tab that pass every filter, in the chosen order. */
export function shelf(cards: Card[], v: View): Card[] {
  const words = v.text.toLowerCase().split(/\s+/).filter(Boolean);
  const list = cards.filter(
    (c) =>
      (v.tab === "archive"
        ? c.s.archived
        : !c.s.archived && (v.tab === "all" || c.s.fresh)) &&
      (v.opening === "any" || c.family === v.opening) &&
      (v.from === "any" || c.from === v.from) &&
      (v.outcome === "any" || c.outcome === v.outcome) &&
      (v.side === "any" || c.mine === v.side) &&
      (v.speed === "any" || c.speed === v.speed) &&
      (v.state === "any" ||
        (c.state === "reviewed") === (v.state === "reviewed")) &&
      words.every((w) => c.text.includes(w)),
  );
  const byDate = (a: Card, b: Card) => b.s.date - a.s.date;
  if (v.sort === "newest") return list.sort(byDate);
  if (v.sort === "oldest") return list.sort((a, b) => -byDate(a, b));
  // Games without a review have no accuracy and go last.
  const sign = v.sort === "best" ? -1 : 1;
  return list.sort((a, b) => {
    const [x, y] = [mark(a), mark(b)];
    return x === undefined || y === undefined
      ? +(x === undefined) - +(y === undefined) || byDate(a, b)
      : sign * (x - y) || byDate(a, b);
  });
}
const tally = () => ({ games: 0, won: 0, drawn: 0, lost: 0 });
/** How many games, and how many of them went which way. */
export type Tally = ReturnType<typeof tally>;
function count(t: Tally, c: Card) {
  t.games++;
  if (c.outcome) t[c.outcome]++;
  return t;
}
export type Summary = Tally & {
  /** The student's average, and the games it comes from. */
  accuracy?: number;
  reviewed: number;
  /** The student's accuracy in the latest reviewed games, oldest first. */
  trend: number[];
  /** The openings played most, whatever opening is chosen. */
  openings: (Tally & { name: string })[];
};
/** What the games that pass the filters add up to. */
export function summary(cards: Card[], v: View, most = 4): Summary {
  // The chosen opening stays one among the others, to choose again.
  const all = shelf(cards, { ...v, opening: "any", sort: "oldest" }),
    list =
      v.opening === "any" ? all : all.filter((c) => c.family === v.opening),
    marks = list.filter((c) => c.mine).flatMap((c) => mark(c) ?? []),
    families = new Map<string, Tally>();
  for (const c of all)
    if (c.family)
      families.set(c.family, count(families.get(c.family) || tally(), c));
  const openings = [...families]
    .map(([name, t]) => ({ name, ...t }))
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
  const top = openings.slice(0, most),
    chosen = openings.find((o) => o.name === v.opening);
  if (chosen && !top.includes(chosen)) top[top.length - 1] = chosen;
  return {
    ...list.reduce(count, tally()),
    accuracy: marks.length
      ? marks.reduce((s, x) => s + x, 0) / marks.length
      : undefined,
    reviewed: marks.length,
    trend: marks.slice(-30),
    openings: top,
  };
}
export type Group = Tally & { title: string; cards: Card[] };
const none = (cards: Card[]): Group[] =>
  cards.length ? [{ ...tally(), title: "", cards }] : [];
/**
 * Headings for a list in order of time: days, months or years, the closest
 * ones that still hold a few games each. A short list and other orders have
 * no headings.
 */
export function grouped(list: Card[], v: View, now = Date.now()): Group[] {
  if (list.length < 9 || (v.sort !== "newest" && v.sort !== "oldest"))
    return none(list);
  const days = list.map((c) => dayOf(c.s.date));
  // "2026-03-08" down to its day, month or year.
  const cut = [10, 7, 4].find(
    (n) => list.length / new Set(days.map((d) => d.slice(0, n))).size >= 3,
  );
  if (!cut) return none(list);
  const thisYear = new Date(now).getFullYear(),
    out = new Map<string, Group>();
  list.forEach((c, i) => {
    const key = days[i].slice(0, cut);
    let g = out.get(key);
    if (!g) {
      const d = new Date(c.s.date),
        year = d.getFullYear();
      const title = d.toLocaleDateString("en", {
        day: cut === 10 ? "numeric" : undefined,
        month: cut === 4 ? undefined : "long",
        year: cut > 4 && year === thisYear ? undefined : "numeric",
      });
      out.set(key, (g = { ...tally(), title, cards: [] }));
    }
    count(g, c);
    g.cards.push(c);
  });
  return [...out.values()];
}
