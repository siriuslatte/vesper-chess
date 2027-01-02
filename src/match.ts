import { INITIAL_FEN, play, position, terminal, type Root } from "./game";
import { rivalById } from "./rivals";
import { dayOf } from "./tactics";

// A saved game remembers its clock by its place in this list, so the order
// never changes and new clocks go at the end. `speeds` is the order on screen.
export const clocks = [
  { name: "No timer", seconds: 0, plus: 0 },
  { name: "3 + 2", seconds: 180, plus: 2 },
  { name: "5 min", seconds: 300, plus: 0 },
  { name: "10 min", seconds: 600, plus: 0 },
  { name: "15 + 10", seconds: 900, plus: 10 },
  { name: "1 min", seconds: 60, plus: 0 },
  { name: "1 + 1", seconds: 60, plus: 1 },
  { name: "2 + 1", seconds: 120, plus: 1 },
  { name: "5 + 5", seconds: 300, plus: 5 },
  { name: "30 min", seconds: 1800, plus: 0 },
  { name: "10 + 5", seconds: 600, plus: 5 },
  { name: "20 min", seconds: 1200, plus: 0 },
  { name: "60 min", seconds: 3600, plus: 0 },
];
/** The timed clocks as a player chooses them, the fastest kind first. */
export const speeds = [
  { name: "Bullet", clocks: [5, 6, 7] },
  { name: "Blitz", clocks: [1, 2, 8] },
  { name: "Rapid", clocks: [3, 10, 4] },
  { name: "Long", clocks: [11, 9, 12] },
] as const;
/**
 * How long an opponent may think about a move, in milliseconds. With a clock
 * it takes a share of what it has left, so it can play bullet without losing
 * on time and still uses its increment.
 */
export function thinkingTime(clock: number, left: number) {
  const { seconds, plus } = clocks[clock];
  return seconds
    ? Math.round(Math.max(60, Math.min(1100, left / 40 + plus * 500)))
    : 1100;
}
export type Color = "White" | "Black";
export type Match = {
  id: string;
  bot: string;
  side: Color;
  clock: number;
  date: string;
  moves: string[];
  times: number[];
  remaining?: number;
  /** Where the pieces stood at the start, when that was not the usual way. */
  fen?: string;
  /**
   * Half-moves that were on the board when a game was taken up from a
   * position of another one. They are nobody's moves in this game.
   */
  from?: number;
  /**
   * Half-moves of an opening that were on the board when the game began. The
   * student chose them, so unlike a game with `from` this one counts.
   */
  book?: number;
  /** How many half-moves had been played when a draw was last refused. */
  refused?: number;
  /** How many half-moves had been played when the opponent offered a draw. */
  asked?: number;
  /** The coach sits beside the student and warns before a blunder. */
  coach?: true;
  /** How often the student took a move back. */
  backs?: number;
  end?: { reason: string; result: "1-0" | "0-1" | "1/2-1/2" };
};
const blackFirst = (m: Match) => +(m.fen?.split(" ")[1] === "b");
export const turn = (m: Match): Color =>
  (m.moves.length + blackFirst(m)) % 2 ? "Black" : "White";
export function newMatch(bot: string, side: Color, clock: number): Match {
  return {
    id: crypto.randomUUID(),
    bot,
    side,
    clock,
    date: dayOf().replaceAll("-", "."),
    moves: [],
    times: [],
  };
}
/** A game that goes on from a position, with the moves that led there. */
export function matchFrom(
  root: Root,
  bot: string,
  side: Color,
  clock = 0,
): Match {
  const m = newMatch(bot, side, clock),
    usual = root.fen === INITIAL_FEN;
  if (usual && !root.moves.length) return m;
  return {
    ...m,
    ...(!usual && { fen: root.fen }),
    from: root.moves.length,
    moves: root.moves.slice(),
    times: root.moves.map(() => clocks[clock].seconds * 1000),
  };
}
/** A game that begins at the end of an opening line. */
export const matchAfter = (
  moves: string[],
  bot: string,
  side: Color,
): Match => ({
  ...moves.reduce((m, u) => advance(m, u, 0), newMatch(bot, side, 0)),
  ...(moves.length && { book: moves.length }),
});
/** Half-moves that were on the board before anybody played. */
export const given = (m: Match) => m.from ?? m.book ?? 0;
/** Something has been played since the game was set up. */
export const begun = (m: Match) => m.moves.length > given(m);
/** A saved game, when it is one that can go on. */
export function readMatch(text: string | null): Match | undefined {
  try {
    const m = JSON.parse(text || "null");
    if (
      m &&
      clocks[m.clock] &&
      ["White", "Black"].includes(m.side) &&
      !m.end &&
      Array.isArray(m.times) &&
      m.times.length === m.moves.length &&
      m.moves.length <= 1024 &&
      [m.from, m.book].every(
        (n) =>
          n === undefined ||
          (Number.isInteger(n) && n >= 0 && n <= m.moves.length),
      )
    ) {
      rivalById(m.bot);
      viewMatch(m);
      return m;
    }
  } catch {}
}
export function viewMatch(m: Match) {
  const p = position(m.fen ?? INITIAL_FEN),
    history = [p.clone()];
  const notation = m.moves.map((move) => {
    const san = play(p, move);
    history.push(p.clone());
    return san;
  });
  return { p, notation, history };
}
export function timeLeft(m: Match, side: Color, elapsed: number) {
  const onMove = side === turn(m);
  const base = m.times.at(onMove ? -2 : -1) ?? clocks[m.clock].seconds * 1000;
  return onMove ? Math.max(0, (m.remaining ?? base) - elapsed) : base;
}
/**
 * Measures how long the side to move has been thinking. It is read all the
 * time, and still once a minute in a window nobody sees. A longer gap means
 * that the PC was asleep, and that time is nobody's.
 */
export function stopwatch(now = () => performance.now()) {
  let start = now(),
    seen = start;
  return {
    restart() {
      start = seen = now();
    },
    /** Goes on from so many milliseconds, after a pause. */
    resume(ms: number) {
      seen = now();
      start = seen - ms;
    },
    elapsed() {
      const t = now();
      if (t - seen > 90000) start += t - seen;
      seen = t;
      return Math.max(0, t - start);
    },
  };
}
const win = (white: boolean) => (white ? ("1-0" as const) : ("0-1" as const));
/** The student gives up, or the side that is named. */
export function resign(m: Match, side = m.side): Match {
  if (m.end) return m;
  return {
    ...m,
    end: { reason: "Resignation", result: win(side === "Black") },
  };
}
/** Both sides have agreed to a draw. */
export function agree(m: Match): Match {
  return m.end
    ? m
    : { ...m, end: { reason: "Draw agreed", result: "1/2-1/2" } };
}
export function flag(m: Match): Match {
  if (m.end) return m;
  const { p } = viewMatch(m);
  const draw = p.hasInsufficientMaterial(
    p.turn === "white" ? "black" : "white",
  );
  return {
    ...m,
    remaining: 0,
    end: {
      reason: draw ? "Time out · insufficient material" : "Time out",
      result: draw ? "1/2-1/2" : win(p.turn === "black"),
    },
  };
}
export function advance(m: Match, move: string, elapsed: number): Match {
  if (m.end) throw Error("The game has finished.");
  const clock = clocks[m.clock],
    left = timeLeft(m, turn(m), elapsed);
  if (clock.seconds && left <= 0) return flag(m);
  const { p, history } = viewMatch(m);
  play(p, move);
  const reason = terminal(p, [...history, p]);
  const next: Match = {
    ...m,
    moves: [...m.moves, move],
    times: [...m.times, left + clock.plus * 1000],
    remaining: undefined,
  };
  if (reason)
    next.end = {
      reason,
      result: reason === "Checkmate" ? win(p.turn === "black") : "1/2-1/2",
    };
  else if (next.moves.length >= 1024)
    next.end = { reason: "Move limit", result: "1/2-1/2" };
  return next;
}
export function takeBack(m: Match): Match {
  const count = turn(m) === m.side ? 2 : 1;
  // The moves that were there before the game stay on the board.
  if (m.end || m.moves.length - count < given(m)) return m;
  // An offer goes with the move it came with.
  const { asked: _, ...rest } = m;
  return {
    ...rest,
    moves: m.moves.slice(0, -count),
    times: m.times.slice(0, -count),
    remaining: undefined,
  };
}
export function formatTime(ms: number) {
  const s = Math.ceil(ms / 1000);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
/** Move numbers and moves, two to a line, as a score sheet has them. */
export function sheet(m: Match, notation = viewMatch(m).notation) {
  type Move = { san: string; i: number };
  const rows: { n: number; white?: Move; black?: Move }[] = [],
    skip = blackFirst(m),
    first = Number(m.fen?.split(" ")[5] ?? 1);
  for (const [i, san] of notation.entries()) {
    const black = (i + skip) % 2;
    if (!i || !black) rows.push({ n: first + ((i + skip) >> 1) });
    rows.at(-1)![black ? "black" : "white"] = { san, i };
  }
  return rows;
}
export function matchPgn(m: Match) {
  const bot = rivalById(m.bot),
    white = m.side === "White",
    tc = clocks[m.clock],
    result = m.end?.result || "*";
  const headers: Record<string, string> = {
    Event: "Vesper · Play bots",
    Site: "Offline",
    Date: m.date,
    Round: "-",
    White: white ? "You" : bot.name,
    Black: white ? bot.name : "You",
    Result: result,
    [white ? "BlackElo" : "WhiteElo"]: String(bot.elo),
    [white ? "BlackType" : "WhiteType"]: "program",
    TimeControl: tc.seconds ? tc.seconds + (tc.plus ? "+" + tc.plus : "") : "-",
    VesperBot: bot.id,
    VesperStrength: "Estimated Elo",
    VesperFinish: m.end?.reason || "In progress",
    ...(m.coach && { VesperCoach: "Beside the student" }),
  };
  if (m.fen || !m.moves.length) {
    headers.SetUp = "1";
    headers.FEN = m.fen ?? INITIAL_FEN;
  }
  const clock = (i: number) =>
    tc.seconds
      ? " {[%clk " +
        Math.floor(Math.ceil(m.times[i] / 1000) / 3600) +
        ":" +
        formatTime((Math.ceil(m.times[i] / 1000) % 3600) * 1000).padStart(
          5,
          "0",
        ) +
        "]}"
      : "";
  const text = sheet(m)
    .map(
      ({ n, white, black }) =>
        n +
        (white ? ". " : "... ") +
        [white, black]
          .flatMap((x) => (x ? [x.san + clock(x.i)] : []))
          .join(" "),
    )
    .join(" ");
  return (
    Object.entries(headers)
      .map(([tag, value]) => "[" + tag + ' "' + value + '"]')
      .join("\n") +
    "\n\n" +
    text +
    " " +
    result
  );
}
