// The student's own games, read once for every page that looks back at them:
// the opening, the clock after each move, the result and what the review said.
import { mainTrace, type RecordGame } from "./game";
import { costly, statedRating, takenUp } from "./mistakes";
import type { Speed } from "./online";
import { played, type Target } from "./progress";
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
  /** The moves as written and as from-to squares. */
  sans: string[];
  ucis: string[];
  /** The game began from the usual position. */
  standard: boolean;
  speed?: Speed;
  /** Seconds on the clock at the start and added after each move. */
  base?: number;
  plus?: number;
  /** Seconds left to the player who moved, for each half-move that says so. */
  clocks: (number | undefined)[];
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
    pgn: string;
    rows?: Row[];
    me: string;
    game: Omit<Mine, "s" | "accuracy" | "rating">;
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
/** Every game where the student's side is known, oldest first. */
export function mine(items: Study[], me: string, book: string): Mine[] {
  const seen = new Map(played(items, me).map((p) => [p.id, p])),
    out: Mine[] = [];
  for (const s of items) {
    if (s.example || takenUp(s)) continue;
    const old = kept.get(s.id),
      rows = s.report?.complete ? s.report.rows : undefined;
    let game = old?.game;
    if (!old || old.pgn !== s.pgn || old.rows !== rows || old.me !== me) {
      try {
        const card = describe(s, book, me);
        if (!card.mine || !card.moves) continue;
        const { nodes, root } = mainTrace(card.g),
          white = card.mine === "white",
          clock = controlOf(card.g),
          end =
            card.g.headers.get("Termination") ||
            card.g.headers.get("VesperFinish");
        game = {
          id: s.id,
          date: playedAt(s, card.g.headers.get("Date")),
          white,
          name: white ? card.white : card.black,
          foe: white ? card.black : card.white,
          bot: s.match?.bot,
          elo: statedRating(s, card.mine),
          foeElo: statedRating(s, white ? "black" : "white"),
          opening: card.opening,
          family: familyOf(card.opening),
          sans: nodes.map((n) => n.data.san),
          ucis: root.moves,
          standard: !card.g.headers.get("FEN") || !!card.opening,
          speed: card.speed,
          base: clock?.base,
          plus: clock?.plus,
          clocks: clocksOf(nodes),
          score: card.outcome && { won: 1, lost: 0, drawn: 0.5 }[card.outcome],
          end: end || undefined,
          rows: rows || [],
        };
      } catch {
        continue;
      }
      kept.set(s.id, { pgn: s.pgn, rows, me, game });
    }
    const review = seen.get(s.id);
    out.push({
      ...game!,
      s,
      // Worked out when a page asks for them.
      get accuracy() {
        return review?.accuracy;
      },
      get rating() {
        return review?.rating;
      },
    });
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
};
