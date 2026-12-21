import { INITIAL_FEN, play, position, terminal } from "./game";
import { rivalById } from "./rivals";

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
  { name: "Rapid", clocks: [3, 4, 9, 10, 11, 12] },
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
  end?: { reason: string; result: "1-0" | "0-1" | "1/2-1/2" };
};
export const turn = (m: Match): Color =>
  m.moves.length % 2 ? "Black" : "White";
export function newMatch(bot: string, side: Color, clock: number): Match {
  return {
    id: crypto.randomUUID(),
    bot,
    side,
    clock,
    date: new Date().toISOString().slice(0, 10).replaceAll("-", "."),
    moves: [],
    times: [],
  };
}
export function viewMatch(m: Match) {
  const p = position(INITIAL_FEN),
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
const win = (white: boolean) => (white ? ("1-0" as const) : ("0-1" as const));
export function resign(m: Match): Match {
  if (m.end) return m;
  return {
    ...m,
    end: { reason: "Resignation", result: win(m.side === "Black") },
  };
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
  if (m.end || m.moves.length < count) return m;
  return {
    ...m,
    moves: m.moves.slice(0, -count),
    times: m.times.slice(0, -count),
    remaining: undefined,
  };
}
export function formatTime(ms: number) {
  const s = Math.ceil(ms / 1000);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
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
  };
  if (!m.moves.length) {
    headers.SetUp = "1";
    headers.FEN = INITIAL_FEN;
  }
  const text = viewMatch(m)
    .notation.map(
      (san, i) =>
        (i % 2 ? "" : 1 + i / 2 + ". ") +
        san +
        (tc.seconds
          ? " {[%clk " +
            Math.floor(Math.ceil(m.times[i] / 1000) / 3600) +
            ":" +
            formatTime((Math.ceil(m.times[i] / 1000) % 3600) * 1000).padStart(
              5,
              "0",
            ) +
            "]}"
          : ""),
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
