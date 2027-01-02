// Where the thinking time goes: read from the clock after each move, and from
// the review for what came out of the thought.
import type { Mine } from "./games";
import type { Speed } from "./online";
import { costly, slips, type Slip } from "./mistakes";
import { phases } from "./progress";
import type { Row } from "./review";
export type Phase = (typeof phases)[number];
export const paces = ["fast", "normal", "slow"] as const;
export type Pace = (typeof paces)[number];
/** One move and the time it took. */
export type Think = {
  g: Mine;
  /** Half-move of the game. */
  i: number;
  /** The student's move, not the opponent's. */
  mine: boolean;
  /** Seconds the move took, and seconds on the clock before it. */
  spent: number;
  before: number;
  phase: Phase;
  pace: Pace;
  row?: Row;
};
/*
 * The thresholds. All of them are relative to the clock the game was played
 * with, because three seconds are a long think in bullet and none at all in a
 * ten minute game. They were tried on 30,000 public Lichess games of players
 * below 1400 (September 2025), without recaptures and the first four moves.
 *
 * A clock gives each of 40 moves its share: 4.5 s in a 3 minute game and 15 s
 * in one of 10 minutes. A move is fast up to a third of that share and slow
 * from one and a half shares on. At 3 to 10 minutes that makes 22 to 45% of
 * the moves fast and 10 to 20% slow, so both kinds are common enough to count.
 */
const MOVES = 40,
  FAST = 1 / 3,
  SLOW = 1.5;
/** In a long game a third of a share is a real look. Ten seconds is not. */
const HASTE = 10;
/**
 * A mistake is rushed when a third of the starting time was still there. Below
 * that a player has a reason to hurry, above it there is none. In the public
 * games these are 12 to 16% of the costly moves at 3 and 5 minutes, and 32% at
 * 10 minutes.
 */
export const PLENTY = 1 / 3;
/**
 * Below a tenth of the starting time the clock decides the moves: 18 seconds
 * are left in a 3 minute game and a minute in one of 10. One in three of the
 * public 3 minute games got there, and one in eight of those of 10 minutes.
 */
export const TROUBLE = 0.1;
/** Fewer games or moves than this say nothing about a habit. */
export const FEW = 3;
const FEW_MOVES = { phase: 15, pace: 20 };
/** Seconds that a fast move takes at most and a slow one at least. */
export function limits(base: number, plus: number) {
  const share = (base + MOVES * plus) / MOVES;
  return { fast: Math.min(HASTE, share * FAST), slow: share * SLOW };
}
// Every move asks which side began, and a PGN is long to search each time.
const starts = new WeakMap<Mine, string[]>();
/** The fields of the position a game began from, none for the usual one. */
function fen(g: Mine) {
  let f = starts.get(g);
  if (!f)
    starts.set(
      g,
      (f = g.s.pgn.match(/\[FEN "([^"]+)"\]/)?.[1].split(" ") || []),
    );
  return f;
}
/** Whether White made the first move that is written down. */
const whiteFirst = (g: Mine) => fen(g)[1] !== "b";
/** Whether the student made this half-move. */
export const own = (g: Mine, i: number) =>
  ((i % 2 === 0) === whiteFirst(g)) === g.white;
/** A move as a book writes it, "17. Rd1" or "17... Rd1". */
export function written(g: Mine, i: number) {
  const n = i + (whiteFirst(g) ? 0 : 1);
  return (
    (Number(fen(g)[5]) || 1) +
    Math.floor(n / 2) +
    (n % 2 ? "... " : ". ") +
    g.sans[i]
  );
}
/**
 * The seconds a move took. The first move of each side is left out: the clock
 * stands still for it on Lichess and runs while a player settles down on
 * Chess.com. So is a move without a clock before or after it, and one after
 * which the clock shows more than it could, because the opponent gave time.
 */
export function spent(g: Pick<Mine, "clocks" | "plus">, i: number) {
  const before = g.clocks[i - 2],
    after = g.clocks[i];
  if (before === undefined || after === undefined) return;
  const time = before + (g.plus || 0) - after;
  // Clocks written in whole seconds are off by up to one.
  if (time < -1.01) return;
  return Math.max(0, Math.round(time * 10) / 10);
}
/** The time beside a move in the list of moves. */
export type Beside = {
  /** "4s" or "1:05". */
  text: string;
  /** A long think, or a slip made fast with plenty of time left. */
  kind?: "long" | "rushed";
};
/** The time of every move of a game that says it, for both players. */
export function timesOf(
  clocks: Mine["clocks"],
  control?: { base: number; plus: number },
  rows: Row[] = [],
): (Beside | undefined)[] {
  if (!control?.base) return [];
  const { base, plus } = control,
    { fast, slow } = limits(base, plus);
  return clocks.map((_, i) => {
    const time = spent({ clocks, plus }, i);
    if (time === undefined) return;
    const s = Math.round(time),
      row = rows[i],
      two = (n: number) => String(n).padStart(2, "0");
    return {
      text:
        s < 60
          ? s + "s"
          : s < 3600
            ? Math.floor(s / 60) + ":" + two(s % 60)
            : Math.floor(s / 3600) + "h" + two(Math.floor((s % 3600) / 60)),
      kind:
        time >= slow
          ? "long"
          : time <= fast &&
              clocks[i - 2]! >= base * PLENTY &&
              row &&
              costly(row)
            ? "rushed"
            : undefined,
    };
  });
}
/** The same three parts of a game as in the review, also without one. */
function parts(g: Mine): Phase[] {
  const [board, , , , , count] = fen(g),
    black = whiteFirst(g) ? 0 : 1,
    full = Number(count) || 1;
  let men = board ? board.replace(/[^a-z]/gi, "").length : 32;
  return g.sans.map((san, i) => {
    const phase =
      men <= 12
        ? "Endgame"
        : full + Math.floor((i + black) / 2) <= 10
          ? "Opening"
          : "Middlegame";
    if (san.includes("x")) men--;
    return phase;
  });
}
// The page asks for the same moves many times.
const known = new WeakMap<Mine, Think[]>();
/** Every move of a game that says how long it took. */
export function thinks(g: Mine): Think[] {
  const old = known.get(g);
  if (old) return old;
  if (!g.base) return [];
  const { fast, slow } = limits(g.base, g.plus || 0),
    phase = parts(g),
    out: Think[] = [];
  g.sans.forEach((_, i) => {
    const time = spent(g, i);
    if (time === undefined) return;
    out.push({
      g,
      i,
      mine: own(g, i),
      spent: time,
      before: g.clocks[i - 2]!,
      phase: phase[i],
      pace: time <= fast ? "fast" : time >= slow ? "slow" : "normal",
      row: g.rows[i],
    });
  });
  known.set(g, out);
  return out;
}
/** Games with a clock and enough timed moves of the student to look at. */
export const timed = (games: Mine[]) =>
  games.filter((g) => thinks(g).filter((t) => t.mine).length >= 5);
/** The kinds of games among these, the fastest first, and how many of each. */
export function kinds(games: Mine[]): [Speed, number][] {
  return (["bullet", "blitz", "rapid", "daily"] as const)
    .map((k): [Speed, number] => [k, games.filter((g) => g.speed === k).length])
    .filter(([, n]) => n);
}
const mean = (list: number[]) => list.reduce((s, x) => s + x, 0) / list.length;
/**
 * The games against people, whose times the student's can be held against.
 * Bots move at a pace of their own. When most games are against bots, the few
 * others are no measure for all of the student's moves.
 */
export function people(games: Mine[]) {
  const list = games.filter((g) => !g.bot);
  return list.length * 2 >= games.length ? list : [];
}
export type Point = {
  move: number;
  /** Share of the starting time that is left, on average. */
  me: number;
  foe?: number;
  /** Games this rests on. */
  games: number;
};
/** Full moves of a game after which both clocks are known. */
const rounds = (g: Mine) =>
  Math.floor((g.clocks.findLastIndex((c) => c !== undefined) + 1) / 2);
/**
 * How the clocks run down, move by move, on average over the games that lasted
 * to the end of the line. All of its points rest on the same games. With every
 * game in it for as long as it goes, the line would jump whenever one ends,
 * and a clock that gains time looks wrong.
 *
 * The line is as long as half of the games are, so it neither ends with the
 * shortest one nor rests on the few longest.
 */
export function course(games: Mine[]): Point[] {
  const enough = Math.max(FEW, Math.ceil(games.length / 2)),
    end = games.map(rounds).sort((a, b) => b - a)[enough - 1] || 0,
    lasted = (g: Mine) => rounds(g) >= end,
    list = games.filter(lasted),
    foes = people(games).filter(lasted),
    out: Point[] = [];
  const left = (from: Mine[], move: number, me: boolean) => {
    const shares = from.flatMap((g) => {
      const clock = g.clocks[(own(g, 0) === me ? 0 : 1) + 2 * (move - 1)];
      return clock === undefined ? [] : [clock / g.base!];
    });
    return shares.length < FEW ? undefined : mean(shares);
  };
  for (let move = 1; move <= end; move++) {
    const me = left(list, move, true);
    if (me === undefined) break;
    out.push({ move, me, foe: left(foes, move, false), games: list.length });
  }
  return out;
}
const others = (games: Mine[]) =>
  people(games).flatMap((g) => thinks(g).filter((t) => !t.mine));
const yours = (games: Mine[]) =>
  games.flatMap((g) => thinks(g).filter((t) => t.mine));
const gamesIn = (list: Think[]) => new Set(list.map((t) => t.g.id)).size;
/** Seconds per move in each part of the game and its share of all the time. */
export function byPhase(games: Mine[]) {
  const me = yours(games),
    foe = others(games),
    all = me.reduce((s, t) => s + t.spent, 0);
  const usual = (list: Think[]) =>
    list.length >= FEW_MOVES.phase && gamesIn(list) >= FEW
      ? mean(list.map((t) => t.spent))
      : undefined;
  return phases.map((phase) => {
    const own = me.filter((t) => t.phase === phase);
    return {
      phase,
      moves: own.length,
      share: all ? own.reduce((s, t) => s + t.spent, 0) / all : 0,
      me: usual(own),
      foe: usual(foe.filter((t) => t.phase === phase)),
    };
  });
}
const wrong = (r: Row) => ["Mistake", "Miss", "Blunder"].includes(r.label);
/**
 * How often fast, normal and slow moves go wrong. Moves that need no thought
 * are left out, or a fast move looks better than it is: known opening moves,
 * the only legal move and plain recaptures.
 *
 * Slow moves go wrong more often in everybody's games, because the hard
 * positions get the time: 10, 16 and 21% in the public 10 minute games. The
 * opponents of the same games show what is usual, so the student's number can
 * be read against theirs.
 */
export function byPace(games: Mine[]) {
  const choices = (list: Think[]) =>
    list.filter(
      ({ row }) =>
        row && row.label !== "Book" && !row.forced && !row.routine && row.label,
    );
  const count = (list: Think[]) => ({
    moves: list.length,
    wrong: list.filter((t) => wrong(t.row!)).length,
    rate:
      list.length >= FEW_MOVES.pace && gamesIn(list) >= FEW
        ? list.filter((t) => wrong(t.row!)).length / list.length
        : undefined,
  });
  const me = choices(yours(games)),
    foe = choices(others(games));
  return paces.map((pace) => {
    const own = me.filter((t) => t.pace === pace);
    return {
      pace,
      seconds: own.length ? mean(own.map((t) => t.spent)) : undefined,
      me: count(own),
      foe: count(foe.filter((t) => t.pace === pace)),
    };
  });
}
export type Rush = Think & { slip: Slip };
/** Costly moves made fast with plenty of time left, the worst first. */
export function rushed(games: Mine[], me: string): Rush[] {
  return games
    .flatMap((g) => {
      const fast = thinks(g).filter(
        (t) =>
          t.mine &&
          t.pace === "fast" &&
          t.before >= g.base! * PLENTY &&
          t.row &&
          costly(t.row),
      );
      // Game by game, since slips() stops after a few hundred mistakes.
      const list = fast.length ? slips([g.s], me) : [];
      return fast.flatMap((t) => {
        const slip = list.find((x) => x.i === t.i);
        return slip ? [{ ...t, slip }] : [];
      });
    })
    .sort((a, b) => b.slip.row.loss - a.slip.row.loss || b.g.date - a.g.date);
}
/**
 * How a game was lost on time, in the words of each place: "Birch won on time"
 * on Chess.com, "Time forfeit" on Lichess and "Time out" here. A draw because
 * the other side cannot mate has another score, and whoever is named has won,
 * so the score says whose clock it was.
 */
const onTime = /\bwon on time$|^time forfeit$|^time out$/i;
export const flagged = (g: Mine) =>
  g.score === 0 && !!g.end && onTime.test(g.end.trim());
export type Low = {
  g: Mine;
  /** The least the student had, as a share of the start and in seconds. */
  share: number;
  seconds: number;
  /** The half-move that left them with it. */
  i: number;
  flagged: boolean;
};
/** The student's lowest clock in each game. */
export function lows(games: Mine[]): Low[] {
  return games.flatMap((g) => {
    let i = -1;
    g.clocks.forEach((c, n) => {
      if (c === undefined || !own(g, n)) return;
      if (i < 0 || c < g.clocks[i]!) i = n;
    });
    if (i < 0) return [];
    // The clock ran out while thinking about a move that was never made.
    const lost = flagged(g),
      seconds = lost ? 0 : g.clocks[i]!;
    return [
      {
        g,
        share: seconds / g.base!,
        seconds,
        i: lost ? g.sans.length - 1 : i,
        flagged: lost,
      },
    ];
  });
}
/** The longest thinks in reviewed games. */
export const longest = (games: Mine[], count: number) =>
  yours(games)
    .filter((t) => t.row?.label && t.pace === "slow")
    .sort((a, b) => b.spent - a.spent)
    .slice(0, count);
