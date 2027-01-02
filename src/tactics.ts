// What the puzzle trainer remembers: a rating, each day's work, how every
// theme is going, and the puzzles that went wrong, to try them again later.
// The puzzles themselves come from the internet, by way of stash.ts.
import type { Chess } from "chessops/chess";
import type { Puzzle } from "./online";
import { play, position } from "./game";
import { dayStart, grade, isDue, type Progress } from "./training";
export type Theme = { id: string; name: string; about: string };
export const groups: { title: string; list: Theme[] }[] = [
  {
    title: "Tactics",
    list: [
      {
        id: "fork",
        name: "Fork",
        about: "One piece attacks two targets at once.",
      },
      {
        id: "pin",
        name: "Pin",
        about: "A piece cannot move without exposing what stands behind it.",
      },
      {
        id: "skewer",
        name: "Skewer",
        about: "The valuable piece is in front and has to step aside.",
      },
      {
        id: "discoveredAttack",
        name: "Discovered attack",
        about: "One piece moves away and the one behind it attacks.",
      },
      {
        id: "doubleCheck",
        name: "Double check",
        about: "Two pieces give check at once, so the king has to move.",
      },
      {
        id: "hangingPiece",
        name: "Hanging piece",
        about: "Something is undefended. Take it.",
      },
      {
        id: "trappedPiece",
        name: "Trapped piece",
        about: "A piece has no safe square left.",
      },
      {
        id: "capturingDefender",
        name: "Remove the defender",
        about: "Take the piece that holds everything together.",
      },
      {
        id: "deflection",
        name: "Deflection",
        about: "Drag a defender away from its job.",
      },
      {
        id: "attraction",
        name: "Attraction",
        about: "Lure a piece onto the square where it gets hit.",
      },
      {
        id: "sacrifice",
        name: "Sacrifice",
        about: "Give material now to get more later.",
      },
      {
        id: "intermezzo",
        name: "In-between move",
        about: "Before the expected reply, a stronger move comes first.",
      },
      {
        id: "xRayAttack",
        name: "X-ray",
        about: "A piece attacks or defends through another one.",
      },
      {
        id: "interference",
        name: "Interference",
        about: "Put a piece between two that need each other.",
      },
      {
        id: "clearance",
        name: "Clearance",
        about: "Clear a square or a line for another piece.",
      },
    ],
  },
  {
    title: "Checkmates",
    list: [
      { id: "mateIn1", name: "Mate in 1", about: "One move ends the game." },
      {
        id: "mateIn2",
        name: "Mate in 2",
        about: "A forcing move, one reply, and mate.",
      },
      {
        id: "mateIn3",
        name: "Mate in 3",
        about: "See the whole mating net before the first move.",
      },
      {
        id: "mateIn4",
        name: "Mate in 4",
        about: "A long forced line. Calculate it to the end.",
      },
      {
        id: "backRankMate",
        name: "Back-rank mate",
        about: "The king is stuck behind its own pawns.",
      },
      {
        id: "smotheredMate",
        name: "Smothered mate",
        about: "A knight mates a king boxed in by its own pieces.",
      },
      {
        id: "kingsideAttack",
        name: "Kingside attack",
        about: "Break through to a king that castled short.",
      },
      {
        id: "exposedKing",
        name: "Exposed king",
        about: "Few defenders around the king. Go after it.",
      },
    ],
  },
  {
    title: "Calculation",
    list: [
      {
        id: "quietMove",
        name: "Quiet move",
        about: "No check, no capture, and still no good answer.",
      },
      {
        id: "defensiveMove",
        name: "Defense",
        about: "Find the one move that holds the position.",
      },
      {
        id: "zugzwang",
        name: "Zugzwang",
        about: "Every move the opponent has makes things worse.",
      },
      {
        id: "long",
        name: "Three moves deep",
        about: "The point only shows on the third move.",
      },
      {
        id: "veryLong",
        name: "Four moves and more",
        about: "Long lines, the kind that decide master games.",
      },
    ],
  },
  {
    title: "Endgames",
    list: [
      {
        id: "endgame",
        name: "Any endgame",
        about: "Few pieces, where every tempo counts.",
      },
      {
        id: "pawnEndgame",
        name: "Pawn endgames",
        about: "Kings and pawns only. Count carefully.",
      },
      {
        id: "rookEndgame",
        name: "Rook endgames",
        about: "The most common endgame of all.",
      },
      {
        id: "queenEndgame",
        name: "Queen endgames",
        about: "Checks everywhere, and passed pawns that run.",
      },
      {
        id: "bishopEndgame",
        name: "Bishop endgames",
        about: "Good and bad bishops, and the right squares.",
      },
      {
        id: "knightEndgame",
        name: "Knight endgames",
        about: "Short-legged pieces against far-away pawns.",
      },
      {
        id: "advancedPawn",
        name: "Passed pawn",
        about: "A pawn close to promotion decides the game.",
      },
    ],
  },
  {
    title: "Game phase",
    list: [
      {
        id: "opening",
        name: "Opening traps",
        about: "Tactics in the first moves of the game.",
      },
      {
        id: "middlegame",
        name: "Middlegame",
        about: "Most pieces still on the board.",
      },
    ],
  },
];
export const themes = groups.flatMap((g) => g.list);
export const themeOf = (id: string) => themes.find((t) => t.id === id);
/** A puzzle that went wrong, kept until it has been solved a few times. */
export type Again = Puzzle & { progress: Progress };
export type Kept = {
  rating: number;
  /** Where somebody began who told the coach a level. */
  start?: number;
  played: number;
  /** Day → rating at the end of it, puzzles solved, puzzles failed. */
  days: Record<string, [number, number, number]>;
  /** Theme → solved, failed. */
  themes: Record<string, [number, number]>;
  /** Theme → its latest puzzles: how hard each was, and 1 when solved. */
  tries?: Record<string, [number, number][]>;
  seen: string[];
  again: Record<string, Again>;
  /** Puzzles solved in a row, now and at the most. */
  run: number;
  longest: number;
  /** Solved and failed of every theme on one day, the last with a puzzle. */
  lately?: { day: string; themes: Record<string, [number, number]> };
};
export const fresh = (): Kept => ({
  rating: 1200,
  played: 0,
  days: {},
  themes: {},
  seen: [],
  again: {},
  run: 0,
  longest: 0,
});
/** Solved and failed for each theme, as far as the numbers are numbers. */
const pairs = (saved: unknown) =>
  Object.fromEntries(
    Object.entries(saved || {}).filter(
      (x): x is [string, [number, number]] =>
        Array.isArray(x[1]) && x[1].length === 2 && x[1].every(Number.isFinite),
    ),
  );
/** Puzzles of a theme its rating rests on at the most. */
const LATEST = 40;
/** Puzzles of a theme before it has a rating. */
export const ENOUGH = 12;
/** Whatever was saved, as far as it can still be trusted. */
export function read(text: string | null): Kept {
  const k = fresh();
  try {
    const s = JSON.parse(text || "{}");
    if (Number.isFinite(s.rating))
      k.rating = Math.max(400, Math.min(3400, Math.round(s.rating)));
    if (Number.isFinite(s.start)) k.start = s.start;
    if (Number.isInteger(s.played) && s.played > 0) k.played = s.played;
    if (Number.isInteger(s.run) && s.run > 0) k.run = s.run;
    if (Number.isInteger(s.longest)) k.longest = Math.max(k.run, s.longest);
    for (const [day, v] of Object.entries(s.days || {}))
      if (
        /^\d{4}-\d\d-\d\d$/.test(day) &&
        Array.isArray(v) &&
        v.length === 3 &&
        v.every(Number.isFinite)
      )
        k.days[day] = v as [number, number, number];
    k.themes = pairs(s.themes);
    for (const [id, list] of Object.entries(s.tries || {}))
      if (Array.isArray(list))
        (k.tries ??= {})[id] = list
          .filter(
            (x) =>
              Array.isArray(x) &&
              Number.isFinite(x[0]) &&
              [0, 1].includes(x[1]),
          )
          .slice(-LATEST);
    if (Array.isArray(s.seen))
      k.seen = s.seen.filter((x: unknown) => typeof x === "string");
    if (/^\d{4}-\d\d-\d\d$/.test(s.lately?.day))
      k.lately = { day: s.lately.day, themes: pairs(s.lately.themes) };
    for (const a of Object.values(s.again || {}) as Again[])
      if (a && typeof a.id === "string" && a.progress && unfold(a))
        k.again[a.id] = a;
  } catch {}
  return k;
}
const two = (n: number) => String(n).padStart(2, "0");
/** The calendar day where the student is. */
export function dayOf(now = Date.now()) {
  const d = new Date(now);
  return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate());
}
/** How likely a player of one rating solves a puzzle of another. */
export const chance = (me: number, puzzle: number) =>
  1 / (1 + 10 ** ((puzzle - me) / 400));
/** The first puzzles move the rating quickly to where it belongs. */
const weight = (played: number) => (played < 12 ? 60 : played < 40 ? 36 : 22);
// How much a rating with a given deviation can be relied on, as in Glicko.
const firm = (rd: number) =>
  1 / Math.sqrt(1 + (3 * (Math.LN10 / 400) ** 2 * rd * rd) / Math.PI ** 2);
/**
 * A puzzle that few have played has a rating nobody is sure of yet. It moves
 * the student's rating less than one that thousands have tried.
 */
export const trust = (rd?: number) =>
  rd === undefined ? 1 : Math.min(1, firm(rd) / firm(80));
export const change = (k: Kept, puzzle: number, solved: boolean, rd?: number) =>
  Math.round(
    weight(k.played) * trust(rd) * (+solved - chance(k.rating, puzzle)),
  );
/** The puzzles that have been shown, with one more. */
const shown = (seen: string[], id: string) =>
  [...seen.filter((x) => x !== id), id].slice(-20000);
/** The list of repeats with one more puzzle that went wrong. */
function toRepeat(list: Kept["again"], p: Puzzle, now: number) {
  const again: Kept["again"] = {
    ...list,
    [p.id]: {
      ...p,
      progress: { box: 1, due: dayStart(1, now), runs: 0, clean: 0 },
    },
  };
  // The oldest go first when the list of repeats grows too long. Those of one
  // day are due together, whatever the hour, and the newest of them stay.
  const day = (a: { progress: Progress }) => dayStart(0, a.progress.due);
  for (const a of Object.values(again)
    .reverse()
    .sort((x, y) => day(y) - day(x))
    .slice(150))
    delete again[a.id];
  return again;
}
/** Today's line with one more puzzle, and the rating after it. */
function counted(k: Kept, solved: boolean, rating: number, now: number) {
  const day = dayOf(now),
    [, won = 0, lost = 0] = k.days[day] || [],
    days: Kept["days"] = {
      ...k.days,
      [day]: [rating, won + +solved, lost + +!solved],
    };
  for (const old of Object.keys(days).sort().slice(0, -400)) delete days[old];
  return days;
}
/** The marks of some themes with one more puzzle. */
function marked(old: Kept["themes"], p: Puzzle, solved: boolean) {
  const out = { ...old };
  for (const t of p.themes)
    if (themeOf(t)) {
      const [a = 0, b = 0] = out[t] || [];
      out[t] = [a + +solved, b + +!solved];
    }
  return out;
}
/** Today's themes with one more puzzle, wherever it was solved. */
const themed = (k: Kept, p: Puzzle, solved: boolean, now: number) => ({
  day: dayOf(now),
  themes: marked(
    k.lately?.day === dayOf(now) ? k.lately.themes : {},
    p,
    solved,
  ),
});
/** Puzzles of a theme solved today without a mistake or a hint. */
export const solvedToday = (k: Kept, theme: string, now = Date.now()) =>
  (k.lately?.day === dayOf(now) && k.lately.themes[theme]?.[0]) || 0;
/**
 * A puzzle outside the rating, such as one of a rush: when it comes up, and
 * again with how it went. It counts for the day and is not shown another
 * time, unless it went wrong: then it waits with the other repeats.
 */
export function aside(
  k: Kept,
  p: Puzzle,
  solved?: boolean,
  now = Date.now(),
): Kept {
  const next = { ...k, seen: shown(k.seen, p.id) };
  if (solved === undefined) return next;
  next.days = counted(k, solved, k.rating, now);
  next.lately = themed(k, p, solved, now);
  if (!solved) next.again = toRepeat(k.again, p, now);
  return next;
}
/** Everything after one puzzle at the student's level. */
export function record(
  k: Kept,
  p: Puzzle,
  solved: boolean,
  now = Date.now(),
): Kept {
  const rating = Math.max(
    400,
    Math.min(3400, k.rating + change(k, p.rating, solved, p.rd)),
  );
  const tries = { ...k.tries };
  for (const t of p.themes)
    if (themeOf(t))
      tries[t] = [
        ...(tries[t] || []),
        [p.rating, +solved] as [number, number],
      ].slice(-LATEST);
  const run = solved ? k.run + 1 : 0;
  return {
    rating,
    ...(k.start !== undefined && { start: k.start }),
    played: k.played + 1,
    days: counted(k, solved, rating, now),
    themes: marked(k.themes, p, solved),
    lately: themed(k, p, solved, now),
    tries,
    seen: shown(k.seen, p.id),
    again: solved ? k.again : toRepeat(k.again, p, now),
    run,
    longest: Math.max(k.longest, run),
  };
}
/** After a second try at a failed puzzle. Three clean ones and it is learned. */
export function repeated(
  k: Kept,
  id: string,
  clean: boolean,
  now = Date.now(),
): Kept {
  const a = k.again[id];
  if (!a) return k;
  const progress = grade(a.progress, clean ? 0 : 3, now),
    again = { ...k.again };
  if (clean && progress.box >= 4) delete again[id];
  else again[id] = { ...a, progress };
  return {
    ...k,
    again,
    days: counted(k, clean, k.rating, now),
    lately: themed(k, a, clean, now),
  };
}
/** Failed puzzles whose time has come, the longest waiting first. */
export const waiting = (k: Kept, now = Date.now()) =>
  Object.values(k.again)
    .filter((a) => isDue(a.progress, now))
    .sort((a, b) => a.progress.due - b.progress.due);
/** The positions of a puzzle. The student moves in every second one. */
export function unfold(p: Pick<Puzzle, "fen" | "moves">) {
  try {
    const q = position(p.fen),
      history: Chess[] = [q.clone()],
      sans: string[] = [];
    for (const m of p.moves) {
      sans.push(play(q, m));
      history.push(q.clone());
    }
    if (p.moves.length < 2) return;
    return { history, sans, white: history[1].turn === "white" };
  } catch {}
}
/** The move of the solution, or another checkmate. */
export function right(before: Chess, expected: string, move: string) {
  if (move === expected) return true;
  try {
    const q = before.clone();
    play(q, move);
    return q.isCheckmate();
  } catch {
    return false;
  }
}
/** Share of solved puzzles of a theme, once there are enough to say. */
export function score(k: Kept, theme: string) {
  const [won = 0, lost = 0] = k.themes[theme] || [];
  return won + lost >= 4 ? won / (won + lost) : undefined;
}
/**
 * The student's rating in one theme: the level at which the latest results are
 * the most likely, given that nobody is far from their own rating in it. That
 * holds a short lucky run back. Nothing before there are enough puzzles, and
 * in tens, because it is no more exact than that.
 */
export function themeRating(k: Kept, theme: string) {
  const list = k.tries?.[theme] || [];
  if (list.length < ENOUGH) return;
  const slope = Math.LN10 / 400,
    spread = 200;
  /** Falls all the way, and is zero at the likeliest rating. */
  const pull = (r: number) =>
    slope * list.reduce((s, [puzzle, ok]) => s + ok - chance(r, puzzle), 0) -
    (r - k.rating) / spread ** 2;
  let lo = k.rating - 1000,
    hi = k.rating + 1000;
  while (hi - lo > 1) {
    const mid = (lo + hi) / 2;
    if (pull(mid) > 0) lo = mid;
    else hi = mid;
  }
  return Math.max(400, Math.min(3400, Math.round(lo / 10) * 10));
}
/** Today's puzzles, and how far they moved the rating. Nothing before the first. */
export function today(k: Kept, now = Date.now()) {
  const day = dayOf(now),
    line = k.days[day];
  if (!line) return;
  const before = Object.keys(k.days)
    .filter((d) => d < day)
    .sort()
    .at(-1);
  return {
    solved: line[1],
    missed: line[2],
    change:
      line[0] - (before ? k.days[before][0] : (k.start ?? fresh().rating)),
  };
}
/** The last days, today at the end. */
export const lastDays = (days = 7, now = Date.now()) =>
  Array.from({ length: days }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (days - 1 - i));
    return dayOf(d.getTime());
  });
/** Puzzles solved and missed on each of them. */
export const lately = (k: Kept, days = 7, now = Date.now()) =>
  lastDays(days, now).map((key) => {
    const [, solved = 0, missed = 0] = k.days[key] || [];
    return { key, solved, missed };
  });
/** The rating at the end of each day before today that had puzzles. */
export const levels = (k: Kept, most = 30, now = Date.now()) =>
  Object.keys(k.days)
    .filter((d) => d < dayOf(now))
    .sort()
    .slice(-most)
    .map((d) => k.days[d][0]);
