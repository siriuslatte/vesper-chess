// What costs the student the most points. Every costly move of the latest
// reviewed games gets one cause, and only a cause that the board and the
// engine's line both show. A move without a clear one is left out: a few
// kinds that are always right say more than many that are sometimes wrong.
import type { Chess } from "chessops/chess";
import type { Color, Role, Square } from "chessops/types";
import { attacks, between } from "chessops/attacks";
import { makeSquare, parseSquare } from "chessops/util";
import { exchange, material } from "./explain";
import { INITIAL_FEN, legal, play, position } from "./game";
import { costly } from "./mistakes";
import type { Played, Target } from "./progress";
import type { Row } from "./review";
export const kinds = {
  hung: "Hanging pieces",
  trade: "Losing trades",
  mated: "Walking into mate",
  forked: "Walking into forks",
  pinned: "Walking into pins",
  skewered: "Walking into skewers",
  hit: "Walking into discoveries",
  mate: "Missed mates",
  free: "Missed free pieces",
  fork: "Missed forks",
  pin: "Missed pins",
  skewer: "Missed skewers",
  discovery: "Missed discoveries",
  king: "Opening your king",
  endgame: "Endgame slips",
  opening: "Opening mistakes",
  won: "Letting wins go",
} as const;
export type Kind = keyof typeof kinds;
/** One costly move and what went wrong with it. */
export type Case = {
  /** The name slips() gives the same position. */
  id: string;
  game: string;
  /** Half-move of the game. */
  i: number;
  kind: Kind;
  /** Winning chances it gave away, from 0 to 1. */
  loss: number;
  /** The puzzle theme that trains it. */
  theme: string;
  /** The position that shows it, seen from the student's side. */
  p: Chess;
  white: boolean;
  /** The move that led to that position. */
  last?: string;
  /** The squares it is about. */
  marks: string[];
};
const worth: Record<Role, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 100,
};
const other = (c: Color): Color => (c === "white" ? "black" : "white");
const from = (m: string): Square => parseSquare(m.slice(0, 2))!;
const to = (m: string): Square => parseSquare(m.slice(2, 4))!;
const value = (p: Chess, s: Square) => worth[p.board.getRole(s)!] || 0;
function after(p: Chess, ...line: string[]) {
  const q = p.clone();
  for (const m of line) play(q, m);
  return q;
}
/** Whether the side to move wins more than a pawn with a plain capture. */
function ripe(p: Chess) {
  const pieces = p.board[other(p.turn)].diff(p.board.pawn);
  for (const dests of p.allDests().values())
    for (const s of dests.intersect(pieces))
      if (exchange(p, s) >= 2) return true;
  return false;
}
/**
 * Material the side to move is up after a line, at the last quiet moment of
 * it: nobody is in check and nothing bigger than a pawn is there to be taken.
 * Undefined when it never gets quiet, because then the line proves nothing.
 */
export function gain(p: Chess, line: string[]) {
  const q = p.clone(),
    side = p.turn,
    start = material(p, side);
  let quiet: number | undefined;
  for (const m of line.slice(0, 8)) {
    play(q, m);
    if (!q.isCheck() && !ripe(q)) quiet = material(q, side) - start;
  }
  return quiet;
}
export type Trick = {
  kind: "fork" | "pin" | "skewer" | "discovery";
  marks: Square[];
};
const lines = ["bishop", "rook", "queen"];
/**
 * The tactic a line begins with, when its second move cashes it in: the piece
 * that forked takes one of the two, the pinned piece falls where it stands.
 */
export function trick(p: Chess, line: string[]): Trick | undefined {
  if (line.length < 3) return;
  const side = p.turn,
    foe = other(side),
    s = to(line[0]),
    q = after(p, line[0]),
    before = after(q, line[1]),
    take = line[2],
    hit = to(take),
    hunter = from(take);
  const taken = before.board.get(hit),
    piece = q.board.get(s)!,
    all = q.board.occupied;
  // The prize has to be worth it, and it has to come from this very move.
  if (!taken || taken.color !== foe || exchange(before, hit) < 2) return;
  const stood = q.board.get(hit);
  if (stood?.color !== foe || stood.role !== taken.role) return;
  const hits = attacks(piece, s, all),
    guarded = (t: Square) => q.kingAttackers(t, foe, all).nonEmpty(),
    /** A target the opponent cannot leave where it is. */
    sore = (t: Square, by: Role) =>
      t === hit || value(q, t) > worth[by] || (value(q, t) >= 3 && !guarded(t));
  if (hunter === s && lines.includes(piece.role))
    for (const front of hits.intersect(q.board[foe])) {
      const back = attacks(piece, s, all.without(front))
        .intersect(q.board[foe])
        .diff(hits);
      // The valuable one steps aside, and the one behind it falls.
      if (
        from(line[1]) === front &&
        back.has(hit) &&
        between(s, hit).has(front) &&
        value(q, front) > value(q, hit)
      )
        return { kind: "skewer", marks: [front, hit] };
    }
  if (hunter === s && piece.role !== "king") {
    const targets = [...hits.intersect(q.board[foe])].filter((t) =>
      sore(t, piece.role),
    );
    if (targets.length > 1 && targets.includes(hit))
      return { kind: "fork", marks: targets };
  }
  // A pinned piece is attacked once more, or attacked and pinned at once.
  const king = q.board.kingOf(foe)!;
  if (from(line[1]) !== hit)
    for (const a of q.board[side]) {
      const slider = q.board.get(a)!;
      if (!lines.includes(slider.role) || !between(a, king).has(hit)) continue;
      if (
        between(a, king).intersect(all).size() === 1 &&
        attacks(slider, a, all.without(hit)).has(king) &&
        (a === s || (hunter === s && !legalFrom(q, hit)))
      )
        return { kind: "pin", marks: [hit, king] };
    }
  // Something steps out of the way of a bishop, rook or queen behind it.
  for (const a of q.board[side]) {
    const slider = q.board.get(a)!;
    if (a === s || !lines.includes(slider.role)) continue;
    const opened = attacks(slider, a, all)
      .intersect(q.board[foe])
      .diff(attacks(slider, a, p.board.occupied));
    if (
      (hunter === a && opened.has(hit)) ||
      (opened.has(king) && hunter === s && hits.has(hit))
    )
      return {
        kind: "discovery",
        marks: hunter === a ? [hit] : [hit, king],
      };
  }
}
const legalFrom = (p: Chess, s: Square) => legal(p).some((m) => from(m) === s);
/** How many moves a line takes to end in checkmate, when it does. */
function mateIn(p: Chess, line: string[], most: number) {
  if (line.length > 2 * most) return;
  const q = after(p, ...line);
  return q.isCheckmate() ? Math.ceil(line.length / 2) : undefined;
}
type Found = Pick<Case, "kind" | "theme" | "marks"> & {
  /** The position after the move shows it, not the one before. */
  late: boolean;
};
const squares = (list: Square[]) => list.map(makeSquare);
const walked = {
  fork: "forked",
  pin: "pinned",
  skewer: "skewered",
  discovery: "hit",
} as const;
const themes = {
  fork: "fork",
  pin: "pin",
  skewer: "skewer",
  discovery: "discoveredAttack",
};
/** What a move gave away, or nothing when the board does not say. */
function given(p: Chess, r: Row, best: number, net: number): Found | undefined {
  const [move, reply] = r.actual.pv;
  if (!reply || net > -2 || best <= net) return;
  const side = p.turn,
    q = after(p, move),
    banked = value(p, to(move)),
    target = to(reply);
  if (
    q.board.get(target)?.color === side &&
    exchange(q, target) - banked >= 2 &&
    // A piece that falls after the best move as well is not what went wrong.
    (best - net >= 2 || !lostAnyway(p, r, target))
  )
    return {
      kind: banked && target === to(move) ? "trade" : "hung",
      theme: "hangingPiece",
      marks: squares([target]),
      late: true,
    };
  const t = best - net >= 2 && banked < 2 && trick(q, r.actual.pv.slice(1));
  // Nobody walks into a pin that was there before the move.
  const stuck = (s: Square) => s !== to(move) && !legalFrom(p, s);
  if (t && !(t.kind === "pin" && stuck(t.marks[0])))
    return {
      kind: walked[t.kind],
      theme: themes[t.kind],
      marks: squares(t.marks),
      late: true,
    };
}
function lostAnyway(p: Chess, r: Row, s: Square) {
  const q = after(p, r.best.pv[0]);
  return q.board.getColor(s) === p.turn && exchange(q, s) >= 2;
}
/** What a move left on the table. */
function left(p: Chess, r: Row, best: number, net: number): Found | undefined {
  const [move] = r.best.pv,
    target = to(move);
  if (best - net < 2 || best < 2) return;
  // Free is what costs a pawn at most. A knight for a guarded rook is not.
  const free = Math.max(2, value(p, target) - 1);
  if (p.board.get(target) && exchange(p, target) >= free)
    // Taking it with another piece, or a move later, is not missing it.
    return to(r.actual.pv[0]) === target ||
      (net >= 2 && r.actual.pv.some((m, i) => !(i % 2) && to(m) === target))
      ? undefined
      : {
          kind: "free",
          theme: "hangingPiece",
          marks: squares([target]),
          late: false,
        };
  const t = trick(p, r.best.pv);
  if (t)
    return {
      kind: t.kind,
      theme: themes[t.kind],
      marks: squares(t.marks),
      late: false,
    };
}
/** A pawn move after which a check comes in that was shut out before. */
function opened(p: Chess, r: Row): Found | undefined {
  const [move, ...line] = r.actual.pv,
    side = p.turn,
    s = from(move);
  if (
    r.phase === "Endgame" ||
    p.isCheck() ||
    p.board.pieces(other(side), "queen").isEmpty()
  )
    return;
  const king = p.board.kingOf(side)!;
  if (p.board.getRole(s) !== "pawn" || Math.abs((s % 8) - (king % 8)) > 1)
    return;
  const guarded = attacks(p.board.get(s)!, s, p.board.occupied);
  const q = after(p, move);
  for (const [i, m] of line.slice(0, 3).entries()) {
    play(q, m);
    if (i % 2 || !q.isCheck() || q.board.kingOf(side) !== king) continue;
    const checker = to(m);
    // The very pawn that is taken with check was given away, and that is all.
    if (checker === to(move)) return;
    if (between(checker, king).has(s) || guarded.has(checker))
      return {
        kind: "king",
        theme: "exposedKing",
        marks: squares([king]),
        late: true,
      };
  }
}
/** The kind of endgame puzzles that fits the pieces on the board. */
function ending(p: Chess) {
  const has = (r: Role) => p.board[r].nonEmpty();
  const pieces = (["queen", "rook", "bishop", "knight"] as const).filter(has);
  return !pieces.length
    ? "pawnEndgame"
    : pieces.length === 1
      ? pieces[0] + "Endgame"
      : "endgame";
}
/** The one thing that went wrong with a costly move, when it can be shown. */
export function cause(p: Chess, r: Row): Found | undefined {
  const { best, actual } = r;
  if (actual.mate && actual.mate < 0 && !(best.mate && best.mate < 0)) {
    const n = mateIn(p, actual.pv, 3),
      q = n && after(p, actual.pv[0]);
    if (q)
      return {
        kind: "mated",
        theme: "mateIn" + n,
        marks: squares([q.board.kingOf(p.turn)!]),
        late: true,
      };
  }
  if (best.mate && best.mate > 0 && !(actual.mate && actual.mate > 0)) {
    const n = mateIn(p, best.pv, 3);
    if (n)
      return {
        kind: "mate",
        theme: "mateIn" + n,
        marks: squares([p.board.kingOf(other(p.turn))!]),
        late: false,
      };
  }
  const won = gain(p, best.pv),
    net = gain(p, actual.pv);
  if (won !== undefined && net !== undefined) {
    // Of what was given away and what was passed up, the bigger one counts.
    const list = [given(p, r, won, net), left(p, r, won, net)];
    if (won > -net) list.reverse();
    const found = list.find(Boolean);
    if (found) return found;
  }
  const open = opened(p, r);
  if (open) return open;
  const at = squares([to(actual.pv[0])]);
  if (r.phase === "Endgame")
    return { kind: "endgame", theme: ending(p), marks: at, late: true };
  if (r.phase === "Opening")
    return { kind: "opening", theme: "opening", marks: at, late: true };
  if (r.b >= 0.85 && r.a < 0.6)
    return { kind: "won", theme: "middlegame", marks: at, late: true };
}
const seen = new WeakMap<Row[], { white: boolean; list: Case[] }>();
/** A game as far as this file needs it. */
export type Seen = Pick<Played, "id" | "white" | "rows" | "fen">;
/** Whether the causes of a game are known already, so asking costs nothing. */
export const looked = (g: Seen) => seen.get(g.rows)?.white === g.white;
/** The student's costly moves in one game that have a cause to name. */
export function cases(g: Seen): Case[] {
  const old = seen.get(g.rows);
  // Another name for the student can turn the sides around.
  if (old?.white === g.white) return old.list;
  const out: Case[] = [];
  try {
    const p = position(g.fen || INITIAL_FEN);
    for (const r of g.rows) {
      if (r.white === g.white && costly(r)) {
        const found = cause(p, r);
        if (found) {
          const { late, ...what } = found,
            [move] = r.actual.pv;
          out.push({
            ...what,
            id: g.id + ":" + r.i,
            game: g.id,
            i: r.i,
            loss: r.loss,
            white: g.white,
            p: late ? after(p, move) : p.clone(),
            last: late ? move : g.rows[r.i - 1]?.actual.pv[0],
          });
        }
      }
      play(p, r.actual.pv[0]);
    }
  } catch {
    // The rows do not fit the board. Whatever came before that is still true.
  }
  seen.set(g.rows, { white: g.white, list: out });
  return out;
}
export type Weakness = {
  kind: Kind;
  name: string;
  /** The latest first. */
  cases: Case[];
  /** How often it happened in each of the games looked at, oldest first. */
  counts: number[];
  /** Better or worse in the newest ten games than in the ten before. */
  trend?: "better" | "worse";
  /** The puzzle theme that fits most of the cases. */
  theme: string;
};
/** Kinds that say where it goes wrong, but not what goes wrong. */
const vague = new Set<Kind>(["opening", "endgame", "won"]);
const sum = (list: number[]) => list.reduce((s, x) => s + x, 0);
/**
 * Two times ten games, compared as counts of rare events: a difference of one
 * standard deviation or less says nothing.
 */
function trendOf(counts: number[]): Weakness["trend"] {
  if (counts.length < 20) return;
  const now = sum(counts.slice(-10)),
    before = sum(counts.slice(-20, -10));
  if ((now - before) ** 2 <= now + before) return;
  return now < before ? "better" : "worse";
}
/** The puzzle theme that fits most of these. */
export function usual(list: Case[]) {
  const often = (t: string) => list.filter((c) => c.theme === t).length;
  return [...new Set(list.map((c) => c.theme))].sort(
    (a, b) => often(b) - often(a),
  )[0];
}
/**
 * The problems of the student's latest games, the one that costs the most
 * points first. It takes three cases in two games to call it a problem.
 */
export function weaknesses(games: Played[], last = 20): Weakness[] {
  const recent = games.slice(-last),
    all = recent.map(cases);
  if (recent.length < 3) return [];
  const out = (Object.keys(kinds) as Kind[]).flatMap((kind) => {
    const counts = all.map((c) => c.filter((x) => x.kind === kind).length),
      list = all.flat().filter((c) => c.kind === kind);
    if (list.length < 3 || counts.filter(Boolean).length < 2) return [];
    const found: Weakness = {
      kind,
      name: kinds[kind],
      cases: list.reverse(),
      counts,
      trend: trendOf(counts),
      theme: usual(list),
    };
    return [found];
  });
  const cost = (w: Weakness) =>
    sum(w.cases.map((c) => c.loss)) * (vague.has(w.kind) ? 2 / 3 : 1);
  return out.sort((a, b) => cost(b) - cost(a));
}
/** The latest cases to show, from different games where there are enough. */
export function examples(w: Weakness, count = 3) {
  const first = w.cases.filter(
    (c, i) => w.cases.findIndex((x) => x.game === c.game) === i,
  );
  return [...new Set([...first, ...w.cases])].slice(0, count);
}
/** The most exercises the puzzle room gives in one session. */
const SESSION = 40;
/** The very positions it happened in, as exercises. */
export const practice = (w: Weakness): Target => ({
  room: "puzzles",
  mode: "mistakes",
  only: w.cases.slice(0, SESSION).map((c) => c.id),
});
/** What the button for it says. */
export const invite = (w: Weakness) =>
  w.cases.length === 1
    ? "Practice this one"
    : "Practice these " + Math.min(SESSION, w.cases.length);
/** Other training for the same thing: a puzzle theme, or a room of its own. */
export function training(w: Weakness): {
  name: string;
  icon: "puzzles" | "openings" | "endgames";
  go: Target;
} {
  if (w.kind === "opening")
    return { name: "Openings", icon: "openings", go: { room: "openings" } };
  if (w.kind === "endgame")
    return { name: "Endgames", icon: "endgames", go: { room: "endgames" } };
  return {
    name: "Puzzles",
    icon: "puzzles",
    go: { room: "puzzles", theme: w.theme },
  };
}
export const said: Record<Kind, string> = {
  hung: "left a piece hanging",
  trade: "gave up more than you got back",
  mated: "walked into a mate",
  forked: "walked into a fork",
  pinned: "walked into a pin",
  skewered: "walked into a skewer",
  hit: "walked into a discovered attack",
  mate: "missed a quick mate",
  free: "could have taken a piece for free",
  fork: "missed a fork",
  pin: "missed a pin",
  skewer: "missed a skewer",
  discovery: "missed a discovered attack",
  king: "let a check in with a pawn move",
  endgame: "let points slip in the endgame",
  opening: "went wrong in the first ten moves",
  won: "let a winning position go",
};
/** One sentence of the coach about it. */
export const inWords = (w: Weakness) =>
  "You " +
  said[w.kind] +
  " " +
  w.cases.length +
  " times in your last " +
  w.counts.length +
  " games.";
