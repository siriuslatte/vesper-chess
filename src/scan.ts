// Two exercises about looking before calculating: finding every piece that
// hangs, and telling a position with a tactic from a quiet one. Both take
// their positions from the student's own games first.
import type { Chess } from "chessops/chess";
import type { Color, Square } from "chessops/types";
import { classics, unroll } from "./classics";
import { exchange, loose, worth } from "./explain";
import { mainTrace, makeFen, sans, sq } from "./game";
import { gameOf, ownRows, sideOf } from "./mistakes";
import type { Puzzle } from "./online";
import type { Row } from "./review";
import { after, calm, other, threatOf } from "./sense";
import type { Study } from "./store";
import { walk } from "./walk";
import { gain, trick } from "./weakness";
export type Chance = () => number;
/** A finished review of a game in which the student's side is known. */
export const reviewed = (items: Study[], me: string) =>
  items
    .filter((s) => !s.example && s.report?.complete && sideOf(s, me))
    .sort((a, b) => b.date - a.date);
/** Games read for one session. More would only make the start slow. */
const GAMES = 60;
function mixed<T>(list: T[], chance: Chance) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(chance() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
// What hangs here?
export type Spot = {
  id: string;
  p: Chess;
  /** The board is seen from this side. */
  side: Color;
  /** Every piece that hangs, of both sides. */
  hangs: Square[];
  /** The game it is from, and the half-moves played there. */
  study?: string;
  ply?: number;
};
/**
 * The pieces of both sides that would fall to a simple capture. Nothing where
 * the answer could be argued about: with a king in check, or when it is only a
 * pawn, or a pawn's worth, that could be won.
 */
export function hanging(p: Chess): Square[] | undefined {
  if (p.isCheck()) return;
  const all = [...loose(p, "white"), ...loose(p, "black")];
  if (all.some((x) => x.role === "pawn" || x.gain < 2)) return;
  return all.map((x) => x.s);
}
const spotted = (p: Chess) => {
  const hangs = hanging(p);
  return hangs?.length && hangs.length <= 4 ? hangs : undefined;
};
/** A few positions of one game, never two that are almost the same. */
function spotsOf(
  history: Chess[],
  from: number,
  make: (ply: number, hangs: Square[]) => Spot,
  chance: Chance,
) {
  const out: Spot[] = [],
    used: number[] = [];
  const plies = mixed(
    history.map((_, i) => i).filter((i) => i >= from),
    chance,
  );
  for (const i of plies) {
    if (out.length >= 3) break;
    if (used.some((x) => Math.abs(x - i) < 8)) continue;
    const hangs = spotted(history[i]);
    if (!hangs) continue;
    used.push(i);
    out.push(make(i, hangs));
  }
  return out;
}
/**
 * Positions for a round, from the student's games as far as they go and then
 * from the famous ones. Those of the latest rounds come last.
 */
export function spots(
  items: Study[],
  me: string,
  seen: string[] = [],
  chance: Chance = Math.random,
  most = 40,
): Spot[] {
  const old = new Set(seen),
    own: Spot[] = [];
  for (const s of mixed(reviewed(items, me).slice(0, GAMES), chance)) {
    if (own.length >= most) break;
    try {
      const { history } = mainTrace(gameOf(s)),
        side = sideOf(s, me)!;
      own.push(
        ...spotsOf(
          // After the last move there is nothing to open the game at.
          history.slice(0, -1),
          8,
          (ply, hangs) => ({
            id: s.id + ":" + ply,
            p: history[ply],
            side,
            hangs,
            study: s.id,
            ply,
          }),
          chance,
        ),
      );
    } catch {}
  }
  const fresh = own.filter((x) => !old.has(x.id)),
    more: Spot[] = [];
  if (fresh.length < most)
    for (const c of mixed(classics, chance)) {
      if (fresh.length + more.length >= most) break;
      const { at } = unroll(c);
      more.push(
        ...spotsOf(
          at,
          c.from,
          (ply, hangs) => ({
            id: c.id + ":" + ply,
            p: at[ply],
            side: c.winner,
            hangs,
          }),
          chance,
        ).filter((x) => !old.has(x.id)),
      );
    }
  return [...fresh, ...more, ...own.filter((x) => old.has(x.id))].slice(
    0,
    most,
  );
}
const whose = (p: Chess, s: Square, side: Color) =>
  (p.board.getColor(s) === side ? "your " : "their ") + p.board.getRole(s);
/** Why a piece hangs, or why it does not, as the student sees the board. */
export function why(p: Chess, s: Square, side: Color): string {
  const color = p.board.getColor(s)!,
    role = p.board.getRole(s)!,
    name = whose(p, s, side) + " on " + sq(s),
    all = p.board.occupied,
    hunters = [...p.kingAttackers(s, other(color), all)].sort(
      (a, b) => worth[p.board.getRole(a)!] - worth[p.board.getRole(b)!],
    ),
    guards = p.kingAttackers(s, color, all).nonEmpty();
  const Name = name[0].toUpperCase() + name.slice(1);
  if (!hunters.length) return "Nothing attacks " + name + ".";
  const [by] = hunters,
    hunter = whose(p, by, side) + " on " + sq(by);
  if (!(hanging(p) || []).includes(s))
    return guards
      ? Name + " is guarded well enough."
      : "Taking " + name + " does not work.";
  if (!guards) return Name + " has no guard, and " + hunter + " attacks it.";
  return worth[p.board.getRole(by)!] < worth[role]
    ? Name + " is worth more than " + hunter + ", so a guard is not enough."
    : Name + " does not have enough guards.";
}
// Tactic or nothing?
export type Case = {
  id: string;
  /** The position before the last move, that move, and what solves it. */
  puzzle: Puzzle;
  tactic: boolean;
  /** For a quiet position the two moves that are about equally good. */
  good?: [string, string];
  study?: string;
  ply?: number;
  /** A puzzle of the big set, which is not shown a second time. */
  set?: boolean;
};
/** Whether the review found several moves about equal in a level position. */
const level = ({ best, second, ...r }: Row) =>
  r.refined &&
  !r.uncertain &&
  !r.forced &&
  r.i >= 12 &&
  best.mate === undefined &&
  !!second &&
  second.mate === undefined &&
  Math.abs(best.cp || 0) <= 150 &&
  Math.abs((best.cp || 0) - (second.cp || 0)) <= 35 &&
  best.pv.length >= 4 &&
  second.pv.length >= 4 &&
  best.pv[0] !== second.pv[0];
const plain = (p: Chess, m: string) => !/[x+#=]/.test(sans(p, [m])[0]);
/**
 * Whether there is really nothing in a position: several quiet moves are about
 * equally good, neither side has anything hanging or a threat, and the
 * engine's lines win no material for anybody.
 */
export const nothing = (p: Chess, r: Row) =>
  level(r) &&
  calm(p) &&
  !threatOf(p, p.turn) &&
  [r.best, r.second!].every(
    ({ pv }) =>
      plain(p, pv[0]) && Math.abs(gain(p, pv) ?? 9) < 1 && !trick(p, pv),
  );
/** Whether the best move wins something at once, and is the only one to do so. */
export function something(p: Chess, r: Row) {
  const { best, second } = r;
  if (r.uncertain || r.forced || !r.refined || r.i < 6 || r.gap < 0.15) return;
  if (best.mate !== undefined)
    return best.mate > 0 && best.mate <= 2 && second?.mate === undefined;
  const [move] = best.pv,
    to = after(p, move);
  // Taking something that simply stands there is no tactic.
  const taken = p.board[other(p.turn)].size() > to.board[to.turn].size();
  return (
    (best.cp || 0) >= 100 &&
    (gain(p, best.pv) ?? 0) >= 2 &&
    !!trick(p, best.pv) &&
    !(taken && exchange(p, squareTo(move)) >= 1)
  );
}
const squareTo = (m: string): Square =>
  m.charCodeAt(2) - 97 + 8 * (m.charCodeAt(3) - 49);
const found = new WeakMap<Row[], Case[]>();
/** The clear cases of one game. It is read once and remembered. */
function casesOf(s: Study): Case[] {
  const rows = s.report!.rows,
    old = found.get(rows);
  if (old) return old;
  const out: Case[] = [];
  found.set(rows, out);
  try {
    const { history, root } = mainTrace(gameOf(s));
    for (const r of ownRows(s, rows)) {
      const p = history[r.i],
        before = history[r.i - 1];
      if (!p || !before) continue;
      const tactic = !!something(p, r);
      if (!tactic && !nothing(p, r)) continue;
      out.push({
        id: s.id + ":" + r.i,
        puzzle: {
          id: s.id + ":" + r.i,
          fen: makeFen(before.toSetup()),
          moves: [root.moves[r.i - 1], r.best.pv[0]],
          rating: 0,
          themes: [],
        },
        tactic,
        good: tactic
          ? undefined
          : [sans(p, r.best.pv)[0], sans(p, r.second!.pv)[0]],
        study: s.id,
        ply: r.i,
      });
    }
  } catch {}
  return out;
}
/** Every clear case in the student's latest games. */
export const cases = (items: Study[], me: string) =>
  reviewed(items, me).slice(0, GAMES).flatMap(casesOf);
/** Themes in which there is nothing to win, only something to hold. */
const holding = ["defensiveMove", "equality", "zugzwang"];
export const fits = (p: Puzzle) => !p.themes.some((t) => holding.includes(t));
export const LENGTH = 10;
/** Quiet positions a session needs at the least. */
export const QUIET = 3;
/**
 * A session: quiet positions and tactics in no order the student could guess,
 * and not always the same number of each. Nothing when the games do not hold
 * enough quiet ones.
 */
export function session(
  own: Case[],
  set: Puzzle[],
  seen: string[] = [],
  chance: Chance = Math.random,
): Case[] | undefined {
  const old = new Set(seen),
    sorted = (list: Case[]) => {
      const all = mixed(list, chance);
      return [
        ...all.filter((x) => !old.has(x.id)),
        ...all.filter((x) => old.has(x.id)),
      ];
    },
    // One game should not fill the session.
    spread = (list: Case[]) =>
      list.filter(
        (x, i) =>
          list.slice(0, i).filter((y) => y.study === x.study).length < 2,
      );
  const quiet = spread(sorted(own.filter((x) => !x.tactic))),
    mine = spread(sorted(own.filter((x) => x.tactic))),
    sharp: Case[] = [
      ...mine.slice(0, 2),
      ...set.map((puzzle) => ({
        id: puzzle.id,
        puzzle,
        tactic: true,
        set: true,
      })),
      ...mine.slice(2),
    ];
  if (quiet.length < QUIET || sharp.length < QUIET) return;
  const calmOnes = Math.min(quiet.length, 4 + Math.floor(chance() * 3)),
    rest = Math.min(sharp.length, Math.max(4, LENGTH - calmOnes));
  return mixed([...quiet.slice(0, calmOnes), ...sharp.slice(0, rest)], chance);
}
/** What the coach says once a position is decided. */
export function verdict(c: Case): string {
  if (c.good)
    return (
      "Nothing to win here. " +
      c.good[0] +
      " and " +
      c.good[1] +
      " are about equally good."
    );
  const stops = walk(c.puzzle),
    [key, last] = [stops[1], stops.at(-1)],
    // What the move itself already says is not said again.
    sum = last?.text.replace(
      /^(?:That wins|And that is) ([^.]+)\. ?/,
      (all, what) =>
        RegExp("(wins|delivers) " + what + "\\b").test(key?.text) ? "" : all,
    );
  return [
    key?.text,
    // One move of a game is no whole line, so there is no sum to give.
    c.set && last !== key ? sum : "",
  ]
    .filter(Boolean)
    .join(" ");
}
// What is kept of both.
export const drills = ["hangs", "tactic"] as const;
export type Drill = (typeof drills)[number];
export type Kept = {
  best: Partial<Record<Drill, number>>;
  /** The latest results, oldest first. */
  recent: Partial<Record<Drill, number[]>>;
  /** Positions of the latest rounds, which stay away for a while. */
  seen: string[];
};
export function readScan(text: string | null): Kept {
  const out: Kept = { best: {}, recent: {}, seen: [] };
  const count = (n: unknown): n is number => Number.isInteger(n) && +n! >= 0;
  try {
    const s = JSON.parse(text || "{}");
    for (const d of drills) {
      if (count(s.best?.[d])) out.best[d] = s.best[d];
      if (Array.isArray(s.recent?.[d]))
        out.recent[d] = s.recent[d].filter(count).slice(-20);
    }
    if (Array.isArray(s.seen))
      out.seen = s.seen.filter((x: unknown) => typeof x === "string");
  } catch {}
  return out;
}
export const finished = (k: Kept, d: Drill, score: number): Kept => ({
  ...k,
  best: { ...k.best, [d]: Math.max(k.best[d] || 0, score) },
  recent: { ...k.recent, [d]: [...(k.recent[d] || []), score].slice(-20) },
});
export const shown = (k: Kept, id: string): Kept => ({
  ...k,
  seen: [...k.seen.filter((x) => x !== id), id].slice(-300),
});
