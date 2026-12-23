import {
  INITIAL_FEN,
  legal,
  mainTrace,
  play,
  replay,
  terminal,
  sans,
  type Root,
  type RecordGame,
} from "./game";
import {
  presets,
  type Line,
  type Engine,
  type Config,
  type Ask,
  type Info,
} from "./shared";
import type { Chess } from "chessops/chess";
import { makeFen } from "chessops/fen";
import { attacks, between } from "chessops/attacks";
import { CURVE } from "./accuracy";
import { parseSquare, makeSquare } from "chessops/util";
export const labels = [
  "Brilliant",
  "Great",
  "Tricky",
  "Book",
  "Best",
  "Excellent",
  "Good",
  "Inaccuracy",
  "Mistake",
  "Miss",
  "Blunder",
];
/** Labels that make a move worth a second look. */
export const notable = [
  "Brilliant",
  "Great",
  "Tricky",
  "Inaccuracy",
  "Mistake",
  "Miss",
  "Blunder",
];
export const model = "vesper-7";
export const colors = [
  "#26b2a4",
  "#5a8fcf",
  "#8a6fdd",
  "#c29c7a",
  "#7ab047",
  "#90b952",
  "#8aa881",
  "#eab840",
  "#e6914e",
  "#e37875",
  "#d64a46",
];
export function ep(l: Line, _engine?: Engine) {
  if (l.mate !== undefined) return l.mate > 0 ? 1 : 0;
  if (l.tb > 0 && Math.abs(l.cp || 0) >= 19000) return l.cp! > 0 ? 1 : 0;
  // Engine win odds assume perfect play from both sides, where a single pawn
  // is nearly decisive. People turn advantages into points far less often. This
  // slope fits the accuracies of thousands of reviewed games best.
  return 1 / (1 + Math.exp(-CURVE * (l.cp || 0)));
}
export function quality(x: number, cuts: number[]) {
  const loss = Math.round(x * 1e6) / 1e6;
  return loss <= 0
    ? "Best"
    : loss <= cuts[0]
      ? "Excellent"
      : loss <= cuts[1]
        ? "Good"
        : loss <= cuts[2]
          ? "Inaccuracy"
          : loss <= cuts[3]
            ? "Mistake"
            : "Blunder";
}
export { accuracy, average, rated, sideAccuracy } from "./accuracy";
export type Row = {
  i: number;
  white: boolean;
  engine: Engine;
  budget: number;
  label: string;
  best: Line;
  actual: Line;
  second?: Line;
  loss: number;
  b: number;
  a: number;
  gap: number;
  forced: boolean;
  uncertain: boolean;
  refined: boolean;
  /** What the best answer wins on the spot, less what the move itself took. */
  cost?: number;
  /** A plain recapture. Necessary, but not a find. */
  routine?: boolean;
  /** A move anyone finds, see obvious(). */
  easy?: boolean;
  phase: string;
  skill?: string;
  tags: string[];
  marks: string[];
  threat?: Line;
  acceptance?: string[];
  verification?: Row;
  /**
   * The scores of the quick first look, kept when a deeper look replaces them.
   * Two looks at a position steady the accuracy and the game rating.
   */
  first?: { best: Score; actual: Score; found?: boolean };
  info: Info;
};
type Score = { cp?: number; mate?: number };
const score = (l: Line): Score =>
  l.mate !== undefined ? { mate: l.mate } : { cp: l.cp };
export type Report = {
  rows: Row[];
  complete: boolean;
  model: string;
  config: Config;
};
/** Moves that follow well-known paths, named or simply popular. */
export function theory(
  g: RecordGame,
  book: string,
  replies: Record<string, [string, number, number][]>,
) {
  const { history, nodes, root } = mainTrace(g);
  let n = opening(g, book).count;
  if (root.fen === INITIAL_FEN)
    for (; n < nodes.length && n < 14; n++) {
      const known = replies[makeFen(history[n].toSetup(), { epd: true })];
      if (!known) break;
      const total = known.reduce((s, r) => s + r[1], 0),
        san = nodes[n].data.san.replace(/[+#]/g, ""),
        played = known.find((r) => r[0] === san)?.[1] || 0;
      if (played < 100 || played / total < 0.1) break;
    }
  return n;
}
type Entry = { eco: string; title: string; arr: string[] };
let entries: { book: string; list: Entry[] } | undefined;
/** The lines of the book, read once. A library asks for thousands of games. */
function entriesOf(book: string) {
  if (entries?.book === book) return entries.list;
  const list = book
    .trim()
    .split("\n")
    .slice(1)
    .map((row) => row.split("\t"))
    .filter(([, , line]) => line)
    .map(([eco, title, line]) => ({
      eco,
      title,
      arr: line
        .replace(/\d+\. /g, "")
        .trim()
        .split(" "),
    }));
  entries = { book, list };
  return list;
}
export function opening(g: RecordGame, book: string) {
  let name = "",
    count = 0;
  if ((g.headers.get("FEN") || INITIAL_FEN) === INITIAL_FEN) {
    const moves = [...g.moves.mainline()].map((x) => x.san);
    for (const { eco, title, arr } of entriesOf(book)) {
      let i = 0;
      while (i < arr.length && arr[i] === moves[i]) i++;
      count = Math.max(count, i);
      if (i === arr.length && i >= Number(name.split("|")[0] || 0))
        name = i + "|" + eco + " · " + title;
    }
  }
  return {
    name:
      name.split("|")[1] ||
      [g.headers.get("ECO"), g.headers.get("Opening")]
        .filter(Boolean)
        .join(" · "),
    count,
  };
}
const values = { pawn: 1, bishop: 3, knight: 3, rook: 5, queen: 9, king: 100 };
const value = (p: Chess, s: number) => values[p.board.getRole(s)!] || 0;
function balance(p: Chess, white: boolean) {
  return [...p.board].reduce(
    (sum, [s, piece]) =>
      sum + value(p, s) * ((piece.color === "white") === white ? 1 : -1),
    0,
  );
}
const dest = (u: string) => parseSquare(u.slice(2, 4))!;
/**
 * What the side to move wins by taking on a square, when both sides go on
 * taking there with their cheapest piece for as long as it pays. A piece that
 * is defended well enough is not on offer, whatever an engine line does with
 * it for a move or two.
 */
function trade(p: Chess, s: number): number {
  const victim = value(p, s);
  if (!victim || p.board.getColor(s) === p.turn) return 0;
  const taker = legal(p)
    .filter((m) => dest(m) === s && !/[rbn]$/.test(m))
    .sort(
      (a, b) =>
        value(p, parseSquare(a.slice(0, 2))!) -
        value(p, parseSquare(b.slice(0, 2))!),
    )[0];
  if (!taker) return 0;
  const next = p.clone();
  play(next, taker);
  return victim - Math.max(0, trade(next, s));
}
/** The dearest loss a move allows, beyond what the move itself wins. */
function exposed(before: Chess, m: string, limit: number) {
  const p = before.clone(),
    white = p.turn === "white";
  play(p, m);
  const won = balance(p, white) - balance(before, white);
  return [...p.board[before.turn]].some((s) => trade(p, s) - won > limit);
}
/** What is known around a move, to tell an offer from a loss. */
type Around = {
  /** The position after the player's move before this one. */
  earlier?: Chess;
  /** The best line of the player without this move. */
  other?: string[];
  /** There was a better move, so a piece that falls after this one slipped. */
  slip?: boolean;
};
/** Whether a piece falls in a line, for a loss that lasts another move. */
function falls(before: Chess, line: string[], on: number) {
  const p = before.clone(),
    white = p.turn === "white",
    start = balance(p, white);
  let at = on,
    taken = false;
  for (const [i, m] of line.slice(0, 5).entries()) {
    const from = parseSquare(m.slice(0, 2))!;
    if (i % 2 === 0 && from === at) at = dest(m);
    else if (i % 2 && dest(m) === at) taken = true;
    play(p, m);
    if (i % 2 === 0 && taken && start - balance(p, white) >= 2) return true;
  }
  return false;
}
/**
 * Pieces the other side can win after a move, for two points or more beyond
 * what the move itself wins, the dearest first: the piece that moved, or one
 * that was left to be taken elsewhere. A piece elsewhere counts once, when it
 * is first left there, and only when it could have been kept: one that was
 * lost in any case, or by a king stepping out of check, is no sacrifice.
 */
function offers(before: Chess, m: string, { earlier, other }: Around = {}) {
  const p = before.clone(),
    white = p.turn === "white",
    moved = dest(m),
    san = play(p, m),
    won = balance(p, white) - balance(before, white);
  const cornered = before.isCheck() && legal(before).length <= 3;
  return [...p.board[before.turn]]
    .filter((s) => value(p, s) >= 3 && value(p, s) < 100)
    .filter((s) => s !== moved || !san.startsWith("O"))
    .map((on) => ({ on, cost: trade(p, on) - won }))
    .filter(({ on, cost }) => {
      if (cost < 2) return false;
      if (on === moved) return true;
      const old =
        earlier?.board.getColor(on) === before.turn && trade(earlier, on) >= 2;
      return (
        !old &&
        !cornered &&
        !(other && falls(before, other, on)) &&
        legal(before).some((x) => !exposed(before, x, cost / 2))
      );
    })
    .sort((a, b) => b.cost - a.cost);
}
/**
 * How far the side to move is behind its balance at the start, when it takes
 * the best piece it can at once. Two pieces that attack each other are a trade
 * put off, not an offer.
 */
function behind(p: Chess, start: number) {
  const foes = p.board[p.turn === "white" ? "black" : "white"],
    back = Math.max(0, ...[...foes].map((s) => trade(p, s)));
  return start - balance(p, p.turn === "white") - back;
}
/**
 * The capture to look at when the engine's reply leaves an offer alone. It has
 * to be legal even for a pinned or checked defender, and comes from the least
 * expensive attacker, including the king.
 */
export function acceptance(
  before: Chess,
  m: string,
  reply?: string,
  around?: Around,
) {
  const p = before.clone(),
    start = balance(before, before.turn === "white");
  play(p, m);
  for (const { on } of offers(before, m, around)) {
    const taker = legal(p)
      .filter((r) => dest(r) === on)
      .sort(
        (a, b) =>
          value(p, parseSquare(a.slice(0, 2))!) -
          value(p, parseSquare(b.slice(0, 2))!),
      )[0];
    if (reply && dest(reply) === on) continue;
    const after = p.clone();
    play(after, taker);
    if (on === dest(m) || behind(after, start) >= 2) return taker;
  }
}
/**
 * A move anyone finds: it takes a piece that is worth more than the taker or
 * that nobody can take back, it promotes to a queen, or it is one of very few
 * ways out of a check. Being the only good move does not make such a move a
 * find.
 */
export function obvious(before: Chess, m: string) {
  if (m[4] === "q") return true;
  if (before.isCheck() && legal(before).length <= 3) return true;
  const to = dest(m),
    taken = value(before, to);
  if (!taken) return false;
  if (taken > value(before, parseSquare(m.slice(0, 2))!)) return true;
  const after = before.clone();
  play(after, m);
  return !legal(after).some((reply) => dest(reply) === to);
}
export function facts(before: Chess, pv: string[], around?: Around) {
  const p = before.clone(),
    white = p.turn === "white",
    s = dest(pv[0]),
    initial = balance(p, white);
  const tags: string[] = [],
    marks: string[] = [];
  const san = play(p, pv[0]),
    piece = p.board.get(s)!;
  const targets = attacks(piece, s, p.board.occupied).intersect(
    p.board[p.turn],
  );
  const strong = [...targets].filter((t) => value(p, t) >= 3);
  if (strong.length >= 2 && piece.role !== "king" && !p.isCheckmate()) {
    tags.push("Fork on " + strong.map(makeSquare).join(" and "));
    marks.push(...strong.map(makeSquare));
  }
  if (["queen", "bishop", "rook"].includes(piece.role)) {
    for (const t of targets) {
      const behind = attacks(piece, s, p.board.occupied.without(t)).intersect(
        p.board[p.turn],
      );
      for (const u of behind)
        if (between(s, u).has(t) && value(p, u) >= 3) {
          if (value(p, u) === 100)
            tags.push("Pin on " + makeSquare(t) + " against the king");
          else if (
            value(p, t) > value(p, u) &&
            pv[2] &&
            dest(pv[2]) === u &&
            pv[1].startsWith(makeSquare(t)) &&
            pv[2].startsWith(makeSquare(s))
          )
            tags.push("Skewer through " + makeSquare(t));
          else continue;
          marks.push(makeSquare(t), makeSquare(u));
        }
    }
  }
  let sac = false,
    cost = 0;
  if (pv[1]) {
    const t = dest(pv[1]),
      hit = value(p, t);
    if (hit && hit < 100) {
      const next = p.clone();
      play(next, pv[1]);
      cost = hit - Math.max(0, trade(next, t)) - value(before, s);
    }
    if (
      !san.includes("x") &&
      value(p, t) >= 3 &&
      p.board.getColor(t) !== p.turn &&
      !p.kingAttackers(t, piece.color, p.board.occupied).nonEmpty()
    )
      tags.push(
        "Undefended " + p.board.getRole(t) + " falls on " + makeSquare(t),
      );
    // A sacrifice is a piece that can be taken for a gain of two points or
    // more, however the taking back on that square goes.
    const offer =
      p.board.getColor(t) === before.turn &&
      offers(before, pv[0], around).some((x) => x.on === t);
    play(p, pv[1]);
    const deficit = () => initial - balance(p, white) >= 2;
    const meant = t === s || (!around?.slip && behind(p, initial) >= 2);
    if (offer && meant && deficit() && pv[2]) {
      // It is one for as long as the player does not take the material
      // straight back. Winning it back later is what a sacrifice is for.
      play(p, pv[2]);
      sac = deficit();
      for (const m of pv.slice(3, 5)) play(p, m);
      // The line has to be known for five plies, or to end in mate.
      if (pv.length < 5 && !p.isCheckmate()) sac = false;
    }
  }
  return { tags, marks, sac, san, cost };
}
function exact(p: Chess, history: Chess[], l: Line): Line {
  const after = p.clone();
  play(after, l.pv[0]);
  const end = terminal(after, [...history, after]);
  if (!end) return l;
  return {
    ...l,
    pv: l.pv.slice(0, 1),
    mate: end === "Checkmate" ? 1 : undefined,
    cp: 0,
    wdl: end === "Checkmate" ? [1000, 0, 0] : [0, 1000, 0],
  };
}
export async function compare(
  root: Root,
  move: string,
  engine: Engine,
  budget: number,
  ask: Ask,
  { p, history } = replay(root),
) {
  const result = await ask({ root, engine, budget, pv: 2, continuation: true });
  const [best, second] = result.lines.map((l) => exact(p, history, l));
  let actual = [best, second].find((l) => l?.pv[0] === move);
  if (!actual)
    actual = exact(
      p,
      history,
      (
        await ask({
          root,
          engine,
          budget,
          pv: 1,
          only: move,
          continuation: true,
        })
      ).lines[0],
    );
  const b = ep(best, engine),
    a = ep(actual, engine),
    gap = second ? b - ep(second, engine) : 0;
  const forced = legal(p).length === 1;
  const uncertain =
    !!best.unstable ||
    !!actual.unstable ||
    a > b + 0.005 ||
    gap < -0.005 ||
    (!forced && !second) ||
    (Math.min(best.depth, actual.depth) < (engine === "sf" ? 4 : 2) &&
      !actual.mate);
  return {
    p,
    best,
    actual,
    second,
    b,
    a,
    loss: Math.max(0, b - a),
    gap,
    uncertain,
    forced,
    info: result.info,
  };
}
export function classify(
  r: Row,
  prev: Row | undefined,
  book: boolean,
  rating: number,
  c: Config,
  sac: boolean,
) {
  const scale =
    1 + Math.max(-0.25, Math.min(0.25, (rating - 1500) / 4000)) * c.sensitivity;
  if (book && r.loss <= 0.1 && !r.best.mate) return "Book";
  if (r.forced) return "Best";
  if (!r.uncertain && r.refined) {
    const top = r.actual.pv[0] === r.best.pv[0],
      // What the player had without this move: the best of the other moves.
      other = top ? r.b - r.gap : r.b;
    // Brilliant is a sound sacrifice that is the best move or nearly so, from
    // a position that was not won anyway, into one that is not bad. In the
    // opening and middlegame it may be one of several good moves. In the
    // endgame it has to be the only one.
    if (
      sac &&
      r.second &&
      r.loss <= 0.02 &&
      r.a >= 0.475 &&
      other < 0.88 &&
      (r.phase !== "Endgame" || (top && r.gap >= 0.11 * scale))
    )
      return "Brilliant";
    // Great means finding the one move that changes the outcome: the only
    // good move, or the move that makes the opponent pay for a mistake and
    // turns a game that was not won into a won one. A move anyone finds is
    // simply Best.
    if (
      top &&
      r.second &&
      !r.routine &&
      !r.easy &&
      r.actual.mate !== 1 &&
      r.gap >= 0.11 * scale &&
      ((r.a >= 0.45 && other < 0.625) ||
        (prev &&
          !prev.uncertain &&
          prev.loss >= 0.1 &&
          1 - prev.b < 0.625 &&
          r.a >= 0.625))
    )
      return "Great";
    const decided = mating(r);
    if (decided) return decided;
    if (r.threat && r.loss > 0.02 && r.loss <= 0.1) return "Tricky";
  }
  if (r.loss === 0 && r.best.pv[0] !== r.actual.pv[0]) return "Excellent";
  const label = quality(r.loss, c.cuts);
  if (label !== "Mistake" && label !== "Blunder") return label;
  // A Blunder loses material on the spot or runs into mate, or throws away
  // more than half of everything. Any other large loss is a Mistake.
  const costly = (r.cost || 0) >= 1 || (!!r.actual.mate && r.actual.mate < 0),
    blunder = label === "Blunder" && (costly || r.loss > 0.5);
  // A Miss lets the opponent's error go unpunished.
  if (
    !blunder &&
    r.refined &&
    !r.uncertain &&
    prev &&
    !prev.uncertain &&
    prev.loss >= 0.1 &&
    r.b >= 0.35
  )
    return "Miss";
  return blunder ? "Blunder" : "Mistake";
}
/**
 * Mates have rules of their own, because a score says little next to one. They
 * are the ones Chess.com's labels follow without an exception in a thousand
 * public games. How long the mate is counts, and whether the game was decided
 * without it.
 */
function mating(r: Row) {
  const had = r.best.mate && r.best.mate > 0 ? r.best.mate : 0,
    gets = r.actual.mate && r.actual.mate < 0 ? -r.actual.mate : 0;
  if (had && !(r.actual.mate && r.actual.mate > 0))
    return had > 2 && (r.actual.cp || 0) > 180 && !gets ? "Good" : "Miss";
  if (gets && !r.best.mate && (r.best.cp || 0) < -180)
    return gets <= 3
      ? "Mistake"
      : (r.best.cp || 0) <= -650
        ? "Good"
        : "Inaccuracy";
}
/** Moves that follow each other, in parts of no more than SPAN. */
export function spans(moves: number[]) {
  const out: number[][] = [];
  for (const i of moves) {
    const part = out.at(-1);
    if (part && part.at(-1) === i - 1 && part.length < SPAN) part.push(i);
    else out.push([i]);
  }
  return out;
}
/** Where the piece stands that a Brilliant move offers, as its line shows. */
export const given = (r: Row) =>
  r.label === "Brilliant"
    ? (r.acceptance || r.actual.pv)[1]?.slice(2, 4)
    : undefined;
export const isKey = (x: Row) =>
  x.loss > 0.05 ||
  ["Brilliant", "Great", "Tricky"].includes(x.label) ||
  x.tags.some((t) => t.includes("mate"));
/**
 * Runs searches one after the other on one engine that remembers the ones
 * before, see Pool.chain(). Without it every search stands alone.
 */
export type Chain = <T>(
  engine: Engine,
  id: unknown,
  work: (ask: Ask) => Promise<T>,
) => Promise<T>;
/** Moves in a row that share one engine memory in the deeper look. */
const SPAN = 8;
export async function review(
  game: RecordGame,
  book: number,
  c: Config,
  ask: Ask,
  emit: (row: Row, stage: string, done: number) => void,
  chain: Chain = (_engine, _id, work) => work(ask),
) {
  const { root, history } = mainTrace(game),
    rows: Row[] = [],
    critical = new Set<number>();
  const primary = c.mode === "hybrid" ? "lc" : c.mode;
  const rate = (p: Chess) =>
    Number(game.headers.get(p.turn === "white" ? "WhiteElo" : "BlackElo")) ||
    1500;
  const pre = (i: number) => ({ fen: root.fen, moves: root.moves.slice(0, i) });
  // What the engine says about a move does not depend on the labels of other
  // moves, so gathering can overlap. Labels need the previous move and come
  // later.
  async function gather(i: number, engine: Engine, deep: boolean, by = ask) {
    const budget = presets[c.preset][engine][+deep],
      m = root.moves[i];
    const { p, ...v } = await compare(pre(i), m, engine, budget, by, {
      p: history[i],
      history: history.slice(0, i + 1),
    });
    const top = v.actual.pv[0] === v.best.pv[0],
      around = {
        earlier: history[i - 1],
        other: (top ? v.second : v.best)?.pv,
      },
      f = facts(p, v.actual.pv, { ...around, slip: !top });
    // Any offer makes a move worth a deeper look, also one the first look sees
    // taken in a line too short to judge.
    const offer =
      !v.forced && v.loss <= 0.02 && v.a >= 0.475 && !f.sac
        ? acceptance(p, m, deep ? v.actual.pv[1] : undefined, around)
        : undefined;
    const white = p.turn === "white";
    const phase =
      p.board.occupied.size() <= 12
        ? "Endgame"
        : p.fullmoves <= 10
          ? "Opening"
          : "Middlegame";
    const row: Row = {
      ...v,
      i,
      white,
      engine,
      budget,
      refined: deep,
      label: "",
      phase,
      tags: f.tags,
      marks: f.marks,
      cost: f.cost,
      routine:
        i > 0 &&
        f.san.includes("x") &&
        dest(root.moves[i - 1]) === dest(m) &&
        history[i - 1].board.occupied.has(dest(m)),
      easy: obvious(p, m),
    };
    if (v.best.mate && v.best.mate > 0 && !(v.actual.mate && v.actual.mate > 0))
      row.tags.push("Missed mate in " + v.best.mate);
    if (v.forced) row.tags.push("Only legal move");
    if (
      deep &&
      v.loss > 0.02 &&
      v.loss <= 0.1 &&
      !terminal(history[i + 1], history.slice(0, i + 2))
    ) {
      const [reply, alt] = (
        await by({ root: pre(i + 1), engine, budget, pv: 2 })
      ).lines;
      const after = history[i + 1];
      // A quiet trap: one good answer, and a natural looking one that fails.
      // Taking back or leaving check is too obvious to count.
      const steep =
        alt &&
        ep(reply, engine) - ep(alt, engine) > 0.15 &&
        ep(alt, engine) <= 0.42 &&
        !after.isCheck() &&
        dest(reply.pv[0]) !== dest(m);
      if (
        steep ||
        (alt &&
          ep(reply, engine) - ep(alt, engine) > 0.19 &&
          alt.mate &&
          alt.mate < 0 &&
          alt.pv.length >= 2 &&
          sans(after, alt.pv).at(-1)?.endsWith("#"))
      ) {
        row.threat = alt;
        row.tags.push("Only one defense avoids a sharp drop");
      }
    }
    // If the best defense declines an offer, verify what happens on taking.
    // This separate opponent-root line never supplies the move's score.
    if (
      deep &&
      offer &&
      v.actual.pv[1] &&
      dest(offer) !== dest(v.actual.pv[1]) &&
      !v.uncertain &&
      (v.actual.pv[0] === v.best.pv[0] ? v.b - v.gap : v.b) < 0.88 &&
      !terminal(history[i + 1], history.slice(0, i + 2))
    ) {
      const [taken] = (
        await by({ root: pre(i + 1), engine, budget, pv: 1, only: offer })
      ).lines;
      const line = [m, ...taken.pv];
      if (
        taken.pv[0] === offer &&
        ep(taken, engine) <= 0.525 &&
        (taken.depth >= (engine === "sf" ? 5 : 3) || !!taken.mate) &&
        facts(p, line, around).sac
      ) {
        row.acceptance = line;
      }
    }
    return { row, p, m, f, offer };
  }
  function finish(
    { row, p, m, f, offer }: Awaited<ReturnType<typeof gather>>,
    prev: Row | undefined,
  ) {
    const { i, white, refined: deep } = row,
      v = row;
    row.label = classify(
      row,
      prev,
      i < book,
      rate(p),
      c,
      f.sac || !!row.acceptance,
    );
    if (row.label === "Brilliant") {
      row.tags = row.tags.filter((t) => !t.startsWith("Undefended "));
      row.tags.push("Sound sacrifice on " + given(row));
    } else delete row.acceptance;
    if (!row.uncertain && v.loss <= 0.02) {
      if (f.san.startsWith("O-")) row.skill = "Castling";
      else if (
        p.fullmoves <= 10 &&
        /^[NB]/.test(f.san) &&
        m[1] === (white ? "1" : "8")
      )
        row.skill = "Development";
      else if (f.tags.some((t) => /Fork|Pin|Skewer/.test(t)))
        row.skill = "Tactics";
    }
    if (
      !deep &&
      (v.uncertain ||
        v.loss > 0.01 ||
        v.gap > 0.04 ||
        f.sac ||
        offer ||
        v.actual.mate ||
        v.best.mate ||
        f.tags.length ||
        rows[i - 1]?.loss >= 0.09)
    ) {
      critical.add(i);
      if (v.loss > 0.09 && i + 1 < root.moves.length) critical.add(i + 1);
    }
    return row;
  }
  type Gathered = Awaited<ReturnType<typeof gather>>;
  // Stockfish has several workers, so queue all of its moves at once. Lc0 has
  // one, and its network cache makes the request order part of the result.
  function schedule(
    moves: number[],
    engine: Engine,
    deep: boolean,
    tick = (_: number) => {},
  ) {
    if (engine === "lc") return (i: number) => gather(i, engine, deep);
    const jobs = new Map<number, Promise<Gathered>>();
    if (!deep) for (const i of moves) jobs.set(i, gather(i, engine, deep));
    else
      for (const part of spans(moves)) {
        // From the last move to the first: by the time a move is judged, the
        // engine has already seen where it leads. The position after the last
        // one starts the chain, so that move is no exception.
        const budget = presets[c.preset][engine][1],
          end = part.at(-1)! + 1,
          found = new Map<number, Gathered>(),
          whole = chain(
            engine,
            ["review-1", pre(end), part, budget],
            async (by) => {
              if (!terminal(history[end], history.slice(0, end + 1)))
                await by({ root: pre(end), engine, budget, pv: 2 });
              for (const i of [...part].reverse()) {
                found.set(i, await gather(i, engine, deep, by));
                tick(i);
              }
            },
          );
        for (const i of part)
          jobs.set(
            i,
            whole.then(() => found.get(i)!),
          );
      }
    // A canceled review stops at the first failure. Ignore the others.
    for (const job of jobs.values()) job.catch(() => {});
    return (i: number) => jobs.get(i)!;
  }
  const all = root.moves.map((_, i) => i),
    quick = schedule(all, primary, false);
  for (const i of all) {
    rows[i] = finish(await quick(i), rows[i - 1]);
    // The first pass is quick next to the second, so it moves the bar less.
    emit(rows[i], "First look", (0.15 * (i + 1)) / all.length);
  }
  const revisit = all.filter(
      (i) =>
        critical.has(i) || (c.preset === "Max" && i >= book && !rows[i].forced),
    ),
    settled = new Set<number>(),
    share = () => 0.15 + (0.85 * settled.size) / revisit.length,
    // The moves of a chain are done long before the last one is in.
    tick = (i: number) => {
      settled.add(i);
      emit(rows[i], "Looking deeper", share());
    },
    deep = schedule(revisit, primary, true, tick),
    verify =
      c.mode === "hybrid" ? schedule(revisit, "sf", true) : () => undefined;
  for (const i of revisit) {
    // Independent CPU and GPU searches can overlap. Join before proceeding
    // to preserve previous-move context separately for each engine.
    const [main, check] = await Promise.all([deep(i), verify(i)]);
    const row = finish(main, rows[i - 1]);
    if (check) row.verification = finish(check, rows[i - 1]?.verification);
    row.first = {
      best: score(rows[i].best),
      actual: score(rows[i].actual),
      found: rows[i].best.pv[0] === rows[i].actual.pv[0],
    };
    rows[i] = row;
    settled.add(i);
    emit(row, "Looking deeper", share());
  }
  return rows;
}
