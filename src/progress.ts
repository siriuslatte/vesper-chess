// What the student did each day, how the games are going, and what to train
// next. All of it is worked out from what is already saved on this computer.
import { accuracy, rated, sideAccuracy } from "./accuracy";
import { termsOf } from "./level";
import { lessons } from "./endings";
import { gameOf, sideOf, takenUp } from "./mistakes";
import { dayOf, themeOf, type Kept } from "./tactics";
import type { Book } from "./training";
import type { Row } from "./review";
import type { Study } from "./store";
import {
  invite,
  inWords,
  practice,
  weaknesses,
  type Weakness,
} from "./weakness";
export type Day = {
  puzzles: number;
  fixes: number;
  endgames: number;
  openings: number;
  /** Reviews of own games that were looked at. */
  reviews: number;
  /** Rounds of the other exercises: board vision, master games. */
  drills: number;
};
export type Log = Record<string, Day>;
const kinds = [
  "puzzles",
  "fixes",
  "endgames",
  "openings",
  "reviews",
  "drills",
] as const;
export const empty = (): Day => ({
  puzzles: 0,
  fixes: 0,
  endgames: 0,
  openings: 0,
  reviews: 0,
  drills: 0,
});
export function readLog(text: string | null): Log {
  const out: Log = {};
  try {
    for (const [day, v] of Object.entries(JSON.parse(text || "{}")))
      if (/^\d{4}-\d\d-\d\d$/.test(day) && v && typeof v === "object") {
        const d = empty();
        for (const k of kinds) {
          const n = (v as Record<string, unknown>)[k];
          if (typeof n === "number" && n > 0) d[k] = Math.round(n);
        }
        out[day] = d;
      }
  } catch {}
  return out;
}
/** The log with one more piece of work on today's line. */
export function noted(log: Log, kind: keyof Day, n = 1, now = Date.now()): Log {
  const day = dayOf(now),
    next = { ...log, [day]: { ...(log[day] || empty()) } };
  next[day][kind] += n;
  for (const old of Object.keys(next).sort().slice(0, -400)) delete next[old];
  return next;
}
/** Review dates of a set of exercises, as saved. */
export function loadBook(key: string): Book {
  try {
    const b = JSON.parse(localStorage.getItem(key) || "{}");
    return b && typeof b === "object" ? b : {};
  } catch {
    return {};
  }
}
/** Counts a finished exercise for today. */
export function note(kind: keyof Day, n = 1) {
  try {
    localStorage.setItem(
      "activity",
      JSON.stringify(noted(readLog(localStorage.getItem("activity")), kind, n)),
    );
  } catch {}
}
/** The day and the hour, all that Home has to know of the time. */
export const clock = (now = Date.now()) =>
  dayOf(now) + " " + new Date(now).getHours();
/** Tells the time every minute, and when the window comes back to the front. */
export function ticking(tell: (now: string) => void) {
  const look = () => tell(clock()),
    timer = setInterval(look, 60000);
  window.addEventListener("focus", look);
  return () => {
    clearInterval(timer);
    window.removeEventListener("focus", look);
  };
}
/** Days in a row with some training, counting back from today. */
export function streak(active: Iterable<string>, now = Date.now()) {
  const days = new Set(active),
    d = new Date(now);
  // Today can still happen, so a day without work does not break the run yet.
  if (!days.has(dayOf(d.getTime()))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayOf(d.getTime()))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
/** Every day on which something was trained, played or imported. */
export function activeDays(log: Log, items: Study[]) {
  const out = new Set(
    Object.entries(log)
      .filter(([, d]) => kinds.some((k) => d[k] > 0))
      .map(([day]) => day),
  );
  for (const s of items) if (!s.example) out.add(dayOf(s.date));
  return out;
}
export type Played = {
  id: string;
  date: number;
  white: boolean;
  /**
   * How well this one game was played, and the level it shows when it has
   * enough moves to say. Both take some work, so they are read only when
   * someone asks.
   */
  readonly accuracy: number;
  readonly rating?: number;
  /** 1 for a win, 0 for a loss, 0.5 for a draw. */
  score?: number;
  rows: Row[];
  /** The first position, when it is not the usual one. */
  fen?: string;
};
/** How a saved game was played. A bot's clock says nothing about its moves. */
export function termsFor(s: Study) {
  const terms = termsOf(gameOf(s));
  return s.match ? { fen: terms.fen, ratings: terms.ratings } : terms;
}
/** The student's own reviewed games, oldest first. */
export function played(items: Study[], me: string): Played[] {
  const out: Played[] = [];
  for (const s of items) {
    if (s.example || takenUp(s) || !s.report?.complete) continue;
    const side = sideOf(s, me);
    if (!side) continue;
    const white = side === "white",
      rows = s.report.rows,
      mine = (r: Row) => r.white === white;
    if (rows.filter((r) => mine(r) && !r.forced).length < 5) continue;
    const result =
      s.match?.result || s.pgn.match(/\[Result "([^"]+)"\]/)?.[1] || "";
    // The level takes far longer to work out than the accuracy, and most pages
    // show it for a few games only.
    out.push({
      id: s.id,
      date: s.date,
      white,
      get accuracy() {
        return sideAccuracy(rows, white);
      },
      get rating() {
        return rated(rows, white, () => termsFor(s));
      },
      score:
        result === "1/2-1/2"
          ? 0.5
          : result === "1-0"
            ? +white
            : result === "0-1"
              ? +!white
              : undefined,
      rows,
      fen: s.pgn.match(/\[FEN "([^"]+)"\]/)?.[1],
    });
  }
  return out.sort((a, b) => a.date - b.date);
}
const mean = (list: number[]) =>
  list.length ? list.reduce((s, x) => s + x, 0) / list.length : undefined;
/** Averages over the latest games. */
export function form(games: Played[], last = 10) {
  const recent = games.slice(-last);
  return {
    games: recent.length,
    accuracy: mean(recent.map((g) => g.accuracy)),
    rating: mean(recent.flatMap((g) => g.rating ?? [])),
  };
}
export const phases = ["Opening", "Middlegame", "Endgame"] as const;
/** Whether a side had enough moves of its own in a phase to judge them. */
export const lasted = (g: Pick<Played, "rows" | "white">, phase: string) =>
  g.rows.filter((r) => r.white === g.white && r.phase === phase && !r.forced)
    .length >= 4;
/** Accuracy in each part of the game, where enough games reached it. */
export function byPhase(games: Played[], last = 20) {
  return phases.map((phase) => {
    const list = games.slice(-last).flatMap((g) => {
      const mine = (r: Row) => r.white === g.white && r.phase === phase;
      return lasted(g, phase) ? [accuracy(g.rows, mine)] : [];
    });
    return { phase, games: list.length, accuracy: mean(list) };
  });
}
/** The pages of the Progress room. */
export type InsightTab =
  "trends" | "mistakes" | "duel" | "openings" | "time" | "week";
export type Target =
  | {
      room: "puzzles";
      mode: "rated" | "mistakes" | "again" | "rush" | "vision" | "guess";
      /** Just these mistakes, by the ids slips() gives them, due or not. */
      only?: string[];
    }
  | { room: "insights"; tab: InsightTab }
  | { room: "puzzles"; theme: string }
  | { room: "endgames"; lesson?: string }
  | { room: "openings" }
  | { room: "bots" }
  | { room: "review"; id: string }
  | { room: "library"; tab: "new" | "all" };
export type Advice = {
  title: string;
  text: string;
  cta: string;
  go: Target;
  /** The part of the game it is about, if it is about one. */
  phase?: string;
};
/** The one thing that would help most right now. */
export function advice(games: Played[], puzzles: Kept, slips: number): Advice {
  const recent = games.slice(-20),
    own = recent.flatMap((g) => g.rows.filter((r) => r.white === g.white));
  const [worst] = weaknesses(games);
  if (worst)
    return {
      title: worst.name,
      text: inWords(worst),
      cta: invite(worst),
      go: practice(worst),
    };
  if (recent.length >= 3) {
    const parts = byPhase(games).filter(
        (p) => p.games >= 3 && p.accuracy !== undefined,
      ),
      weak = [...parts].sort((a, b) => a.accuracy! - b.accuracy!)[0],
      rest = parts.filter((p) => p !== weak);
    if (
      weak &&
      rest.length &&
      rest.every((p) => p.accuracy! - weak.accuracy! >= 6)
    ) {
      const text =
        "Your " +
        weak.phase.toLowerCase() +
        " accuracy is " +
        Math.round(weak.accuracy!) +
        ", against " +
        rest
          .map(
            (p) => Math.round(p.accuracy!) + " in the " + p.phase.toLowerCase(),
          )
          .join(" and ") +
        ".";
      if (weak.phase === "Endgame")
        return {
          title: "Your endgames cost the most",
          phase: weak.phase,
          text,
          cta: "Train endgames",
          go: { room: "endgames" },
        };
      if (weak.phase === "Opening")
        return {
          title: "Your openings cost the most",
          phase: weak.phase,
          text,
          cta: "Train openings",
          go: { room: "openings" },
        };
      return {
        title: "Your middlegames cost the most",
        phase: weak.phase,
        text,
        cta: "Solve puzzles",
        go: { room: "puzzles", mode: "rated" },
      };
    }
    const blunders =
      own.filter((r) => r.label === "Blunder").length / recent.length;
    if (blunders >= 1.5)
      return {
        title: "Fewer blunders, more points",
        text:
          "About " +
          blunders.toFixed(1) +
          " blunders a game. Before you let go of a piece, look at what they can take.",
        cta: slips ? "Fix my mistakes" : "Hanging pieces",
        go: slips
          ? { room: "puzzles", mode: "mistakes" }
          : { room: "puzzles", theme: "hangingPiece" },
      };
  }
  const weakest = Object.entries(puzzles.themes)
    .map(([id, [won, lost]]) => ({ id, won, all: won + lost }))
    .filter((t) => t.all >= 6 && t.won / t.all < 0.5 && themeOf(t.id))
    .sort((a, b) => a.won / a.all - b.won / b.all)[0];
  if (weakest)
    return {
      title: themeOf(weakest.id)!.name + " needs work",
      text:
        "You solved " +
        weakest.won +
        " of " +
        weakest.all +
        " puzzles with this idea. " +
        themeOf(weakest.id)!.about,
      cta: "Train it",
      go: { room: "puzzles", theme: weakest.id },
    };
  if (slips)
    return {
      title: "Learn from your own games",
      text:
        slips +
        (slips === 1 ? " position" : " positions") +
        " from your games where a better move was there. These teach more than any puzzle.",
      cta: "Fix my mistakes",
      go: { room: "puzzles", mode: "mistakes" },
    };
  if (!games.length)
    return {
      title: "Show me a game",
      text: "Play a bot or import one of your games and review it. Then I can see where your points go.",
      cta: "Play a bot",
      go: { room: "bots" },
    };
  return {
    title: "No weak spot stands out",
    text: "Your games are even across the board. Keep the routine going and raise the level of your puzzles.",
    cta: "Solve puzzles",
    go: { room: "puzzles", mode: "rated" },
  };
}
export type Step = {
  id: string;
  title: string;
  done: number;
  goal: number;
  cta: string;
  go: Target;
};
/** Puzzles of the weak spot to solve in a day, without a mistake or a hint. */
export const DOSE = 5;
/** The theme a day's plan is about. It stays the same until the day is over. */
export type Aim = { day: string; theme: string };
export function readAim(text: string | null): Aim | undefined {
  try {
    const a = JSON.parse(text || "null");
    if (typeof a?.day === "string" && typeof a.theme === "string")
      return { day: a.day, theme: a.theme };
  } catch {}
}
/**
 * The puzzle theme of the day: the one that trains the problem that costs the
 * most. A review during the day may put another problem first, but a goal that
 * was begun stays. Problems of the opening and lost wins have no puzzles.
 */
export function aimOf(
  saved: Aim | undefined,
  day: string,
  problems: Pick<Weakness, "kind" | "theme">[],
  /** Puzzles were solved today already. */
  begun: boolean,
): Aim {
  if (saved?.day === day && (begun || saved.theme)) return saved;
  const w = problems.find((w) => w.kind !== "opening" && w.kind !== "won");
  return { day, theme: (w && themeOf(w.theme)?.id) || "" };
}
/** "hanging piece" and "rook endgame", as in "5 hanging piece puzzles". */
const spoken = (theme: string) =>
  (themeOf(theme)?.name || "")
    .toLowerCase()
    .replace(/^any /, "")
    .replace(/endgames$/, "endgame")
    .replace("x-ray", "X-ray");
/** Today's training, in the order that pays off most. */
export function plan(x: {
  today: Day;
  /** The theme of the weak spot, and its puzzles solved today. */
  aim?: { theme: string; solved: number };
  slips: number;
  lines: number;
  dueLines: number;
  endgame?: { id: string; title: string };
  /** Reviews that are ready and unseen: how many, and the newest of them. */
  news?: { count: number; id: string };
  /** The newest game of the student that has no review yet. */
  pending?: string;
}): Step[] {
  const { today } = x,
    out: Step[] = [
      x.aim?.theme
        ? {
            id: "puzzles",
            title: "Solve " + DOSE + " " + spoken(x.aim.theme) + " puzzles",
            done: Math.min(DOSE, x.aim.solved),
            goal: DOSE,
            cta: "Solve",
            go: { room: "puzzles", theme: x.aim.theme },
          }
        : {
            id: "puzzles",
            title: "Solve 10 puzzles",
            done: Math.min(10, today.puzzles),
            goal: 10,
            cta: "Solve",
            go: { room: "puzzles", mode: "rated" },
          },
    ];
  const fixes = Math.min(5, x.slips + today.fixes);
  if (fixes)
    out.push({
      id: "fixes",
      title:
        "Fix " +
        fixes +
        (fixes === 1 ? " mistake" : " mistakes") +
        " from your games",
      done: Math.min(fixes, today.fixes),
      goal: fixes,
      cta: "Practice",
      go: { room: "puzzles", mode: "mistakes" },
    });
  const reviews = Math.min(3, x.dueLines + today.openings);
  if (reviews || !x.lines)
    out.push({
      id: "openings",
      title: reviews
        ? "Review " +
          reviews +
          (reviews === 1 ? " opening line" : " opening lines")
        : "Learn your first opening line",
      done: Math.min(reviews || 1, today.openings),
      goal: reviews || 1,
      cta: reviews ? "Review" : "Choose one",
      go: { room: "openings" },
    });
  out.push({
    id: "endgames",
    title: x.endgame ? "Endgame: " + x.endgame.title : "Play an endgame",
    done: Math.min(1, today.endgames),
    goal: 1,
    cta: "Play",
    go: { room: "endgames", lesson: x.endgame?.id },
  });
  // Reviews that are ready come first, then a game that still needs one.
  const { news } = x,
    waiting = !today.reviews && x.pending;
  out.push({
    id: "game",
    title: news
      ? news.count === 1
        ? "Look at your new review"
        : "Look at your " + news.count + " new reviews"
      : waiting
        ? "Review your latest game"
        : "Play a game and review it",
    done: Math.min(1, today.reviews),
    goal: 1,
    cta: news ? "Open" : waiting ? "Review" : "Play",
    go: news
      ? { room: "review", id: news.id }
      : waiting
        ? { room: "review", id: waiting }
        : { room: "bots" },
  });
  return out;
}
/** Rough marks of candidate master strength, to measure progress against. */
export const master = {
  tactics: 2600,
  games: 2200,
  endgames: lessons.length,
  openings: 24,
};
