// Exercises for seeing the board: the names and colors of the squares, the
// ways of a knight, and games to follow without the pieces.
import { Chess } from "chessops/chess";
import {
  bishopAttacks,
  kingAttacks,
  knightAttacks,
  pawnAttacks,
  rookAttacks,
} from "chessops/attacks";
import { makeFen, INITIAL_FEN } from "chessops/fen";
import type { SquareSet } from "chessops/squareSet";
import type { Color, Role } from "chessops/types";
import { parseSquare, parseUci } from "chessops/util";
import { parseSan } from "chessops/san";
import replyData from "../assets/replies.json";
import { legal, play, position, sq, uci } from "./game";
export const drills = ["squares", "colors", "knight", "follow"] as const;
export type Drill = (typeof drills)[number];
export type Look = "white" | "random" | "black";
/** What is kept of all the rounds, under one key. */
export type Sight = {
  best: Partial<Record<Drill, number>>;
  /** The scores of the latest rounds, oldest first. */
  recent: Partial<Record<Drill, number[]>>;
  /** Half-moves the student can follow at the moment. */
  level: number;
  /** The side the board is seen from. */
  look: Look;
  /** For each square how often it was looked for, and the usual time in ms. */
  squares: Record<string, [number, number]>;
};
/** Seconds of a round against the clock. */
export const SECONDS = 60;
/** Games in a round of following. */
export const GAMES = 6;
export const levels = { low: 2, high: 24 };
const whole = (x: unknown, low: number, high: number, other: number) =>
  typeof x === "number" && Number.isFinite(x)
    ? Math.min(high, Math.max(low, Math.round(x)))
    : other;
export function readSight(text: string | null): Sight {
  const out: Sight = {
    best: {},
    recent: {},
    level: 3,
    look: "white",
    squares: {},
  };
  try {
    const s = JSON.parse(text || "{}");
    for (const d of drills) {
      if (s.best?.[d] > 0) out.best[d] = whole(s.best[d], 1, 999, 1);
      const list = s.recent?.[d];
      if (Array.isArray(list))
        out.recent[d] = list.slice(-20).map((x) => whole(x, 0, 999, 0));
    }
    out.level = whole(s.level, levels.low, levels.high, out.level);
    if (["white", "random", "black"].includes(s.look)) out.look = s.look;
    for (const [k, v] of Object.entries(s.squares || {}))
      if (/^[a-h][1-8]$/.test(k) && Array.isArray(v) && v[0] > 0 && v[1] > 0)
        out.squares[k] = [whole(v[0], 1, 1e6, 1), whole(v[1], 1, 60000, 1)];
  } catch {}
  return out;
}
/**
 * The points of a round. Where half of all guesses are right a wrong one takes
 * a point away, but nobody has to climb back from below zero.
 */
export const points = (answers: boolean[], strict: boolean) =>
  answers.reduce((s, ok) => (ok ? s + 1 : strict ? Math.max(0, s - 1) : s), 0);
/** A finished round joins the others. */
export function scored(s: Sight, drill: Drill, score: number): Sight {
  return {
    ...s,
    best: { ...s.best, [drill]: Math.max(s.best[drill] || 0, score) },
    recent: {
      ...s.recent,
      [drill]: [...(s.recent[drill] || []), score].slice(-20),
    },
  };
}
/** One more look for a square. The latest looks weigh the most. */
export function timed(s: Sight, square: string, ms: number): Sight {
  const [n, usual] = s.squares[square] || [0, 0],
    // A square nobody finds for ten seconds says no more than that.
    now = Math.min(10000, Math.max(1, ms));
  return {
    ...s,
    squares: {
      ...s.squares,
      [square]: [n + 1, Math.round(usual + (now - usual) / Math.min(n + 1, 6))],
    },
  };
}
const middle = (list: number[]) =>
  [...list].sort((a, b) => a - b)[list.length >> 1];
/** How a square compares with the usual one: 0 for quick, 1 for slow. */
export function heat(s: Sight): Record<string, number> {
  const all = Object.entries(s.squares);
  if (all.length < 8) return {};
  const usual = middle(all.map(([, [, ms]]) => ms));
  return Object.fromEntries(
    all.map(([k, [, ms]]) => [
      k,
      Math.min(1, Math.max(0, 0.5 + Math.log2(ms / usual) / 2)),
    ]),
  );
}
/** The squares that take longest, once each was looked for more than once. */
export const slowest = (s: Sight, count = 5) =>
  Object.entries(s.squares)
    .filter(([, [n]]) => n >= 2)
    .sort((a, b) => b[1][1] - a[1][1])
    .slice(0, count)
    .map(([square, [, ms]]) => ({ square, ms }));
export type Chance = () => number;
const pick = <T>(list: readonly T[], chance: Chance) =>
  list[Math.min(list.length - 1, Math.floor(chance() * list.length))];
function weighted<T>(list: [T, number][], chance: Chance) {
  let left = chance() * list.reduce((s, [, w]) => s + w, 0);
  for (const [x, w] of list) if ((left -= w) < 0) return x;
  return list.at(-1)![0];
}
const every = Array.from({ length: 64 }, (_, n) => n);
/** The next square to find. The slow ones come up more often. */
export function nextSquare(s: Sight, last: string[], chance: Chance) {
  const hot = heat(s);
  return weighted(
    every
      .map(sq)
      .filter((k) => !last.includes(k))
      .map((k) => [k as string, 0.5 + 2 * (hot[k] ?? 0.5) ** 2]),
    chance,
  );
}
export const isLight = (square: string) => {
  const n = parseSquare(square)!;
  return (n + (n >> 3)) % 2 === 1;
};
// The knight.
export type Trip = {
  from: number;
  to: number;
  /** Pawns of the other side. The knight keeps off them and what they hit. */
  pawns: number[];
  color: Color;
  hops: number;
};
const other = (c: Color): Color => (c === "white" ? "black" : "white");
/** The pawn that guards a square, or stands on it. */
export const guard = (t: Trip, n: number) =>
  t.pawns.find((p) => p === n || pawnAttacks(other(t.color), p).has(n));
/** Hops from every square to the goal. Squares that cannot be used are out. */
export function hopsTo(t: Omit<Trip, "from" | "hops">) {
  const far = new Map([[t.to, 0]]),
    shut = (n: number) => guard(t as Trip, n) !== undefined;
  for (const n of far.keys())
    for (const m of knightAttacks(n))
      if (!far.has(m) && !shut(m)) far.set(m, far.get(n)! + 1);
  return far;
}
/** A new trip. They get longer, and from the seventh on pawns are in the way. */
export function trip(done: number, color: Color, chance: Chance): Trip {
  const hops = done < 3 ? 2 : done < 6 ? 3 : pick([2, 3, 3, 4], chance),
    count = done < 6 ? 0 : Math.min(4, 2 + Math.floor((done - 6) / 4));
  // Pawns stand where pawns can stand.
  const rows = every.filter((n) => n >= 8 && n < 56);
  for (let tries = 0; ; tries++) {
    const pawns = Array.from({ length: tries > 300 ? 0 : count }, () =>
        pick(rows, chance),
      ).filter((n, i, a) => a.indexOf(n) === i),
      to = pick(every, chance),
      draft = { to, pawns, color };
    if (guard(draft as Trip, to) !== undefined) continue;
    const far = hopsTo(draft),
      free = pawns.length ? hopsTo({ ...draft, pawns: [] }) : far;
    // With pawns on the board, at least one of them makes a difference.
    const starts = [...far].filter(
      ([n, d]) =>
        d === hops &&
        guard(draft as Trip, n) === undefined &&
        (!pawns.length ||
          tries > 150 ||
          free.get(n)! < d ||
          [...knightAttacks(n)].some((m) => free.get(m)! < d && !far.has(m))),
    );
    if (starts.length) return { ...draft, from: pick(starts, chance)[0], hops };
  }
}
/** What happens when the knight on `at` is sent to a square. */
export function hop(t: Trip, at: number, to: number) {
  if (!knightAttacks(at).has(to)) return { result: "no" } as const;
  const pawn = guard(t, to);
  if (pawn !== undefined) return { result: "taken", pawn } as const;
  const far = hopsTo(t);
  if (far.get(to)! >= far.get(at)!) return { result: "detour" } as const;
  return { result: to === t.to ? "there" : "closer" } as const;
}
// Following a game.
export type Ask = {
  /** What is asked: a piece, what can be taken, a check or a mate to give. */
  kind: "find" | "check" | "hit" | "take" | "checks" | "mate";
  text: string;
  /** One square, or the two of a move. */
  answer: string;
};
export type Story = {
  /** The position before and after every move. */
  history: Chess[];
  sans: string[];
  ucis: string[];
  ask: Ask;
};
const replies = replyData as unknown as Record<
  string,
  [san: string, games: number, score: number][]
>;
const worth: Record<Role, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 100,
};
/** The position after a legal move. Writing the move down would take longer. */
function after(p: Chess, m: string) {
  const q = p.clone();
  q.play(parseUci(m)!);
  return q;
}
/** Pieces of one side that hit a square, the cheapest first. */
function hitters({ board }: Chess, n: number, by: Color) {
  const slants = bishopAttacks(n, board.occupied),
    lines = rookAttacks(n, board.occupied),
    reach: [Role, SquareSet][] = [
      ["pawn", pawnAttacks(other(by), n)],
      ["knight", knightAttacks(n)],
      ["bishop", slants],
      ["rook", lines],
      ["queen", slants.union(lines)],
      ["king", kingAttacks(n)],
    ];
  return reach
    .map(([role, from]): [Role, SquareSet] => [
      role,
      from.intersect(board[role]).intersect(board[by]),
    ])
    .filter(([, set]) => set.nonEmpty());
}
/** What a capture on a square wins, counting one piece taken back. */
function wins(p: Chess, n: number, by: Color) {
  const prey = p.board.get(n)!,
    [first] = hitters(p, n, by);
  if (!first) return 0;
  const held = hitters(p, n, prey.color).length;
  if (first[0] === "king" && held) return 0;
  return Math.max(0, worth[prey.role] - (held ? worth[first[0]] : 0));
}
/** A move a careful beginner would think of: nothing is left hanging. */
function careful(p: Chess, chance: Chance) {
  let best = "",
    top = -Infinity;
  const me = p.turn,
    early = p.board.occupied.size() > 22,
    home = me === "white" ? 0 : 7;
  for (const m of legal(p)) {
    if (m[4] && m[4] !== "q") continue;
    const [from, to] = [m.slice(0, 2), m.slice(2, 4)].map((s) =>
        parseSquare(s)!,
      ),
      { role } = p.board.get(from)!,
      prey = p.board.get(to),
      q = after(p, m);
    const minor = role === "knight" || role === "bishop",
      castles = role === "king" && Math.abs(from - to) === 2;
    const hope =
      (prey ? worth[prey.role] : 0) +
      (m[4] ? 8 : 0) +
      (q.isCheck() ? 0.2 : 0) +
      (castles ? 2 : role === "king" && early ? -1 : 0) +
      (minor ? (+(from >> 3 === home) - +(to >> 3 === home)) * 0.7 : 0) +
      (role === "queen" && early ? -0.4 : 0) +
      // Endgames move on: pawns run and nobody shuffles about.
      (role === "pawn" && p.board.occupied.size() < 16 ? 0.4 : 0) +
      chance() * 0.8;
    // What is left hanging only makes a move worse, and it takes the longest
    // to work out.
    if (hope <= top) continue;
    let lost = 0;
    for (const n of q.board[me].without(q.board.kingOf(me)!))
      lost = Math.max(lost, wins(q, n, other(me)));
    if (hope - lost > top) [top, best] = [hope - lost, m];
  }
  return best;
}
export type Run = Pick<Story, "history" | "ucis" | "sans">;
/** A game from the first move on: a known opening, then sensible moves. */
export function invent(chance: Chance): Run {
  const p = position(INITIAL_FEN),
    out: Run = { history: [p.clone()], ucis: [], sans: [] },
    book = 6 + Math.floor(chance() * 9);
  while (!p.isEnd() && out.ucis.length < 130 && p.halfmoves < 24) {
    const known = replies[makeFen(p.toSetup(), { epd: true })],
      san =
        out.ucis.length < book &&
        known &&
        weighted(
          known.map(([m, games]) => [m, Math.sqrt(games)]),
          chance,
        ),
      m = san && parseSan(p, san),
      move = m ? uci(p, m) : careful(p, chance);
    out.sans.push(play(p, move));
    out.ucis.push(move);
    out.history.push(p.clone());
  }
  return out;
}
const side = (c: Color) => (c === "white" ? "White" : "Black");
/** Everything with one clear answer that can be asked after these moves. */
export function questions({ history, ucis }: Run): Ask[] {
  const p = history.at(-1)!,
    out: Ask[] = [],
    ask = (kind: Ask["kind"], answer: string, text: string) =>
      out.push({ kind, answer, text }),
    // The square in the last move is still in the ear.
    read = ucis.at(-1)?.slice(2, 4);
  const moved = new Set(ucis.map((m) => m.slice(2, 4)));
  for (const color of ["white", "black"] as const)
    for (const role of ["queen", "rook", "bishop", "knight", "king"] as const) {
      const n = p.board.pieces(color, role).singleSquare(),
        name = color + " " + role;
      if (n === undefined) continue;
      if (moved.has(sq(n)) && (sq(n) !== read || ucis.length < 3))
        ask("find", sq(n), "Where is the " + name + "?");
      const foes = hitters(p, n, other(color)).flatMap(([, set]) => [...set]);
      if (foes.length !== 1 || sq(foes[0]) === read) continue;
      if (role === "queen" || role === "rook")
        ask(
          "hit",
          sq(foes[0]),
          "Something attacks the " + name + ". Where is it?",
        );
      else if (role === "king" && !p.isEnd())
        ask("check", sq(foes[0]), side(color) + " is in check. Where from?");
    }
  if (p.isEnd()) return out;
  const me = side(p.turn),
    checks: string[] = [],
    mates: string[] = [];
  for (const m of legal(p)) {
    const q = after(p, m);
    if (!q.isCheck()) continue;
    checks.push(m);
    if (q.isCheckmate()) mates.push(m);
  }
  if (mates.length === 1 && mates[0].length === 4)
    ask("mate", mates[0], me + " mates in one. Show me the move.");
  else if (!mates.length && checks.length === 1 && checks[0].length === 4)
    ask("checks", checks[0], me + " has just one check. Show me the move.");
  const prey = new Set(
    [...p.allDests()].flatMap(([from, dests]) => [
      ...dests.intersect(p.board[other(p.turn)]),
      // A pawn that is taken in passing stands somewhere else.
      ...(p.board.pawn.has(from) &&
      p.epSquare !== undefined &&
      dests.has(p.epSquare)
        ? [-1, -2]
        : []),
    ]),
  );
  const [only] = prey;
  if (prey.size === 1 && sq(only) !== read)
    ask("take", sq(only), me + " can take just one thing. Where is it?");
  return out;
}
/** How often each kind comes up. Finding a piece is where everybody starts. */
const likes = (level: number): Record<Ask["kind"], number> => ({
  find: level < 5 ? 5 : 1.5,
  check: 1.5,
  hit: 3,
  take: 4,
  checks: 2,
  mate: 4,
});
/** How many pieces are fair to remember for so many half-moves. */
const crowd = (level: number) =>
  level < 4 ? 9 : level < 6 ? 14 : level < 9 ? 22 : 32;
/**
 * Looks for a stretch of a game that is `level` half-moves long, with a
 * question. `before` holds the kinds that were asked last, so they take turns.
 * It stops for breath after every game, so the window can go on.
 */
export function* seek(
  level: number,
  chance: Chance,
  before: string[] = [],
): Generator<void, Story> {
  const found = new Map<Ask["kind"], Story[]>();
  for (let tries = 0; tries < 20 || !found.size; tries++) {
    if (tries) yield;
    const g = invent(chance),
      starts = g.history.flatMap((p, from) => {
        const size = p.board.occupied.size();
        // Everybody knows the first position by heart.
        return from + level < g.history.length &&
          ((!from && level > 3) || size <= crowd(level))
          ? [{ from, key: from ? chance() : 0 }]
          : [];
      });
    starts.sort((a, b) => a.key - b.key);
    for (const { from } of starts.slice(0, 24)) {
      const run = {
        history: g.history.slice(from, from + level + 1),
        ucis: g.ucis.slice(from, from + level),
        sans: g.sans.slice(from, from + level),
      };
      for (const ask of questions(run))
        found.set(ask.kind, [...(found.get(ask.kind) || []), { ...run, ask }]);
    }
    if (found.size > 2) break;
  }
  const like = likes(level),
    kind = weighted(
      [...found.keys()].map((k) => [k, like[k] / (before.includes(k) ? 8 : 1)]),
      chance,
    );
  return pick(found.get(kind)!, chance);
}
/** The same without a rest. */
export function story(...how: Parameters<typeof seek>): Story {
  const job = seek(...how);
  for (;;) {
    const step = job.next();
    if (step.done) return step.value;
  }
}
/** The next length after an answer. */
export const nextLevel = (level: number, right: boolean) =>
  whole(level + (right ? 1 : -1), levels.low, levels.high, level);
