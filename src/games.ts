// The student's own games, read once for every page that looks back at them:
// the opening, the clock after each move, the result and what the review said.
import type { ReactNode } from "react";
import { mainTrace, type RecordGame } from "./game";
import { costly, statedRating, takenUp } from "./mistakes";
import type { Speed } from "./online";
import { played, type Played, type Target } from "./progress";
import type { Row } from "./review";
import { describe } from "./shelf";
import type { Study } from "./store";
import type { Theme } from "./art";
import { familyOf, type Side } from "./training";
export type Mine = {
  s: Study;
  id: string;
  /** When it was played, or added when nothing says more. In milliseconds. */
  date: number;
  white: boolean;
  /** The name the student played under. */
  name?: string;
  /** The other player, and the bot's id when it was one. */
  foe: string;
  bot?: string;
  /** Ratings the game states. */
  elo?: number;
  foeElo?: number;
  /** "Italian Game: Two Knights Defense", and "Italian Game" for the family. */
  opening: string;
  family: string;
  /** The moves as written and as from-to squares. Found when asked for. */
  readonly sans: string[];
  readonly ucis: string[];
  /** The game began from the usual position. */
  standard: boolean;
  speed?: Speed;
  /** Seconds on the clock at the start and added after each move. */
  base?: number;
  plus?: number;
  /** Seconds left to the player who moved, for each half-move that says so. */
  readonly clocks: (number | undefined)[];
  /** When it began, when its file says so to the second. In milliseconds. */
  began?: number;
  /** 1 for a win, 0 for a loss, 0.5 for a draw. */
  score?: number;
  /** How it ended, when the game says so, such as "Time forfeit". */
  end?: string;
  /** From the review. Without a finished one there are no rows. */
  rows: Row[];
  readonly accuracy?: number;
  /** The level shown in this one game, when it has enough moves to say. */
  readonly rating?: number;
};
const kept = new Map<
  string,
  {
    s: Study;
    pgn: string;
    rows?: Row[];
    me: string;
    own: Study["own"];
    game: Mine;
  }
>();
/** Seconds on a clock as games write it, "0:03:00" or "1:02.5". */
export function seconds(clk: string) {
  const parts = clk.split(":").map(Number);
  return parts.some((n) => !Number.isFinite(n))
    ? undefined
    : parts.reduce((s, n) => s * 60 + n, 0);
}
/** The time control of a game in seconds, when it has a clock. */
export function controlOf(g: RecordGame) {
  const m = (g.headers.get("TimeControl") || "").match(/^(\d+)(?:\+(\d+))?$/);
  return m ? { base: +m[1], plus: +(m[2] || 0) } : undefined;
}
/** "1–0" for the "1-0" of a game file. */
export const outcome = (result: string) =>
  result.replaceAll("1/2", "½").replace("-", "–");
/** "Nov 22, 2026" for "2026.11.22", or as much of the date as is known. */
export const dated = (date: string) =>
  /^\d{4}\.\d\d\.\d\d$/.test(date)
    ? new Date(date.replaceAll(".", "-") + "T12:00").toLocaleDateString("en", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : date.replaceAll(".??", "");
/** What a game file says about its game, in words instead of tag names. */
export function facts(g: RecordGame) {
  const time = controlOf(g);
  return [...g.headers]
    .filter(([, v]) => !/^[?.\s-]*$/.test(v))
    .map(([k, v]): [string, string] => [
      k
        .replace(/Elo$/, "Rating")
        // "TimeControl" is "Time control", and "UTCDate" keeps its capitals.
        .replace(/([a-z])([A-Z])|([A-Z])(?=[A-Z][a-z])/g, "$1$3 $2")
        .replace(/ [A-Z](?=[a-z])/g, (c) => c.toLowerCase()),
      k === "TimeControl" && time
        ? (time.base % 60 ? time.base + " s" : time.base / 60 + " min") +
          (time.plus ? " + " + time.plus + " s" : "")
        : k === "Result"
          ? outcome(v)
          : /Date$/.test(k)
            ? dated(v)
            : v,
    ]);
}
/** What the clock showed after each move. */
export const clocksOf = (nodes: { data: { comments?: string[] } }[]) =>
  nodes.map((n) => {
    const clk = n.data.comments?.join(" ").match(/\[%clk\s+([\d.:]+)\]/)?.[1];
    return clk ? seconds(clk) : undefined;
  });
/**
 * The day a pasted game names as its own, at noon, unless that is after it was
 * pasted. Other games know the moment they were played.
 */
function playedAt(s: Study, tag = "") {
  const [, y, m, d] = tag.match(/^(\d{4})\.(\d\d)\.(\d\d)$/) || [];
  if (!y || s.source || s.match) return s.date;
  const day = new Date(+y, +m - 1, +d, 12);
  // There is no February 30.
  return day.getMonth() === +m - 1 ? Math.min(day.getTime(), s.date) : s.date;
}
/** The moment a game file names as its start, in world time. */
function beganAt(g: RecordGame) {
  const [day, time] = ["UTCDate", "UTCTime"].map((k) => g.headers.get(k) || "");
  if (!/^\d{4}\.\d\d\.\d\d$/.test(day) || !/^\d\d:\d\d:\d\d$/.test(time))
    return;
  return Date.parse(day.replaceAll(".", "-") + "T" + time + "Z") || undefined;
}
/** Something worked out the first time it is asked for. */
function once<T>(find: () => T) {
  let found: { value: T } | undefined;
  return () => (found ??= { value: find() }).value;
}
/**
 * One game. The moves, the clocks and what the review adds up to take some
 * work, and most pages need them for a few games only.
 */
function read(
  s: Study,
  me: string,
  book: string,
  rows?: Row[],
  review?: Played,
): Mine | undefined {
  const card = describe(s, book, me);
  if (!card.mine || !card.moves) return;
  const { g } = card,
    white = card.mine === "white",
    clock = controlOf(g),
    nodes = once(() => [...g.moves.mainlineNodes()]),
    sans = once(() => nodes().map((n) => n.data.san)),
    ucis = once(() => mainTrace(g).root.moves),
    clocks = once(() => clocksOf(nodes()));
  return {
    s,
    id: s.id,
    date: playedAt(s, g.headers.get("Date")),
    began: beganAt(g),
    white,
    name: white ? card.white : card.black,
    foe: white ? card.black : card.white,
    bot: s.match?.bot,
    elo: statedRating(s, card.mine),
    foeElo: statedRating(s, white ? "black" : "white"),
    opening: card.opening,
    family: familyOf(card.opening),
    get sans() {
      return sans();
    },
    get ucis() {
      return ucis();
    },
    get clocks() {
      return clocks();
    },
    standard: !g.headers.get("FEN") || !!card.opening,
    speed: card.speed,
    base: clock?.base,
    plus: clock?.plus,
    score: card.outcome && { won: 1, lost: 0, drawn: 0.5 }[card.outcome],
    end:
      g.headers.get("Termination") ||
      g.headers.get("VesperFinish") ||
      undefined,
    rows: rows || [],
    get accuracy() {
      return review?.accuracy;
    },
    get rating() {
      return review?.rating;
    },
  };
}
/** Every game where the student's side is known, oldest first. */
export function mine(items: Study[], me: string, book: string): Mine[] {
  const seen = new Map(played(items, me).map((p) => [p.id, p])),
    out: Mine[] = [];
  for (const s of items) {
    if (s.example || takenUp(s)) continue;
    const old = kept.get(s.id),
      rows = s.report?.complete ? s.report.rows : undefined;
    // The same game gives the same object, so what the pages worked out about
    // it is still known the next time Progress opens.
    if (
      old &&
      old.s === s &&
      old.pgn === s.pgn &&
      old.rows === rows &&
      old.me === me &&
      old.own === s.own
    ) {
      out.push(old.game);
      continue;
    }
    try {
      const game = read(s, me, book, rows, seen.get(s.id));
      if (!game) continue;
      kept.set(s.id, { s, pgn: s.pgn, rows, me, own: s.own, game });
      out.push(game);
    } catch {}
  }
  return out.sort((a, b) => a.date - b.date);
}
/** The ids slips() gives the exercises, from all games and not just the newest. */
export const exercisesIn = (games: Mine[]) =>
  new Set(
    games.flatMap((g) =>
      g.rows
        .filter((r) => r.white === g.white && costly(r))
        .map((r) => g.id + ":" + r.i),
    ),
  );
/** What every page of the Progress room gets. */
export type PageProps = {
  /** Oldest first. Games without a finished review have no rows. */
  games: Mine[];
  items: Study[];
  me: string;
  theme: Theme;
  /** The list of named openings. */
  book: string;
  /** Opens a room with something to do in it. */
  go: (to: Target) => void;
  /** Opens a game, at the position after `ply` half-moves when given. */
  open: (id: string, ply?: number) => void;
  /** Opens the opening trainer on a line. */
  train: (line: { sans: string[]; side: Side }) => void;
  /** The row that leads to the other pages. It stands on top of the panel. */
  topics: ReactNode;
};
