// What the library shows of a game, and which games it shows.
import type { Chess } from "chessops/chess";
import { mainTrace, parseGames, type RecordGame } from "./game";
import { ownRows, sideOf } from "./mistakes";
import type { Speed } from "./online";
import { accuracy, opening, type Row } from "./review";
import type { Study } from "./store";
export type Card = {
  s: Study;
  g: RecordGame;
  /** The last position and the move that led to it. */
  p: Chess;
  last?: string;
  moves: number;
  opening: string;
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
  accuracy?: [number, number];
  /** Everything a search can find, in lower case. */
  text: string;
};
const tag = (g: RecordGame, k: string) => {
  const v = g.headers.get(k) || "";
  return v === "?" ? "" : v;
};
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
  { pgn: string; rows?: Row[]; me: string; card: Card }
>();
/** Reads a game once, and again only when it or its review has changed. */
export function describe(s: Study, book: string, me: string): Card {
  const rows = s.report?.rows,
    own = rows && ownRows(s, rows),
    old = kept.get(s.id);
  if (old && old.pgn === s.pgn && old.rows === rows && old.me === me)
    return { ...old.card, s };
  const g = parseGames(s.pgn)[0],
    { history, root } = mainTrace(g),
    white = tag(g, "White") || "White",
    black = tag(g, "Black") || "Black",
    result = tag(g, "Result"),
    mine = sideOf(s, me),
    name = opening(g, book).name.replace(/^\w\d\d · /, ""),
    done = !!s.report?.complete;
  const card: Card = {
    s,
    g,
    p: history.at(-1)!,
    last: root.moves.at(-1),
    moves: Math.ceil(root.moves.length / 2),
    opening: name,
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
        ? [accuracy(own!, (r) => r.white), accuracy(own!, (r) => !r.white)]
        : undefined,
    text: [white, black, name, tag(g, "Event"), tag(g, "Date"), result]
      .join(" ")
      .toLowerCase(),
  };
  kept.set(s.id, { pgn: s.pgn, rows, me, card });
  return card;
}
export type View = {
  tab: "new" | "all" | "archive";
  text: string;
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
  +(v.from !== "any") +
  +(v.outcome !== "any") +
  +(v.side !== "any") +
  +(v.speed !== "any") +
  +(v.state !== "any");
/** The student's own accuracy, or the mean of both sides. */
const mark = (c: Card) =>
  !c.accuracy
    ? undefined
    : c.mine
      ? c.accuracy[c.mine === "white" ? 0 : 1]
      : (c.accuracy[0] + c.accuracy[1]) / 2;
/** The games of one tab that pass every filter, in the chosen order. */
export function shelf(cards: Card[], v: View): Card[] {
  const words = v.text.toLowerCase().split(/\s+/).filter(Boolean);
  const list = cards.filter(
    (c) =>
      (v.tab === "archive"
        ? c.s.archived
        : !c.s.archived && (v.tab === "all" || c.s.fresh)) &&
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
