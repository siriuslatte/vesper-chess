// Opponents who leave the learned line: which other replies are common at
// their turns, and whether the student's answer is a sensible one. What people
// play comes from assets/replies.json, and from master games where the lesson
// has them.
import type { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import { makeFen, uci } from "./game";
import type { Replies, Side } from "./training";
import type { Node } from "./online";
type Line = {
  history: Chess[];
  sans: string[];
  nodes?: Record<number, Node>;
};
export type Detour = {
  /** Half-moves of the line before it. */
  ply: number;
  san: string;
  uci: string;
  /** How often people play it there. */
  share: number;
};
/** A reply this common is one to be ready for. */
const COMMON = 0.05,
  /** Games a position needs before its shares mean anything. */
  GAMES = 100;
const clean = (s: string) => s.replace(/[+#]/g, "");
type Usual = { san: string; uci: string; share: number; score?: number };
/** What people play in a position, with the points White made, in percent. */
export function usual(replies: Replies, p: Chess, node?: Node): Usual[] {
  const known = replies[makeFen(p.toSetup(), { epd: true })] || [],
    total = known.reduce((s, r) => s + r[1], 0);
  const list: { san: string; share: number; score?: number }[] =
    total >= GAMES
      ? known.map(([san, n, score]) => ({ san, share: n / total, score }))
      : node && node.total >= GAMES
        ? node.moves.map((m) => ({ san: m.san, share: m.games / node.total }))
        : [];
  return list.flatMap((x) => {
    const m = parseSan(p, x.san);
    return m ? [{ ...x, uci: uci(p, m) }] : [];
  });
}
/**
 * Every common reply that leaves the line at a turn of the opponent. The first
 * move of each side chooses the opening, so nothing before the second counts.
 */
export function detours(replies: Replies, line: Line, side: Side): Detour[] {
  const out: Detour[] = [];
  for (let ply = side === "white" ? 3 : 2; ply < line.sans.length; ply += 2)
    for (const m of usual(replies, line.history[ply], line.nodes?.[ply]))
      if (m.share >= COMMON && clean(m.san) !== clean(line.sans[ply]))
        out.push({ ply, san: m.san, uci: m.uci, share: m.share });
  return out;
}
/** One of a list, the common ones more often. */
export function weighted<T extends { share: number }>(
  list: T[],
  chance: () => number = Math.random,
): T | undefined {
  let at = chance() * list.reduce((s, x) => s + x.share, 0);
  return list.find((x) => (at -= x.share) < 0) || list.at(-1);
}
/** The next surprise, a new one as long as there are any. */
export function pick(
  list: Detour[],
  had: Detour[] = [],
  chance?: () => number,
): Detour | undefined {
  const id = (d: Detour) => d.ply + d.san,
    used = new Set(had.map(id)),
    fresh = list.filter((d) => !used.has(id(d)));
  return weighted(fresh.length ? fresh : list, chance);
}
/**
 * Whether a move is good by what people play: many choose it, and it does not
 * score clearly worse than the best of the popular ones. Undefined when only
 * the engine can say.
 */
export function sensible(
  replies: Replies,
  p: Chess,
  move: string,
  node?: Node,
): boolean | undefined {
  const list = usual(replies, p, node).filter((x) => x.share >= 0.1),
    mine = list.find((x) => x.uci === move);
  if (!mine) return;
  const points = (x: Usual) =>
    x.score === undefined ? 50 : p.turn === "white" ? x.score : 100 - x.score;
  return points(mine) >= Math.max(...list.map(points)) - 6 ? true : undefined;
}
/** The opponent's next move, when people have been there. */
export const answer = (
  replies: Replies,
  p: Chess,
  chance?: () => number,
): string | undefined =>
  weighted(
    usual(replies, p).filter((x) => x.share >= COMMON),
    chance,
  )?.uci;
