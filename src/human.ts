// A small model of how people at a given rating choose a move. It was fitted
// to decisions from the Lichess open database (CC0), see
// scripts/learn-players.ts. Stockfish supplies a score for every legal move at
// three depths. The model then says how likely a player is to choose each one:
// weaker players follow what looks good at a glance, stronger ones what holds.
import type { Chess } from "chessops/chess";
import { exchange } from "./explain";
import { play } from "./game";
import { parseSquare } from "chessops/util";
export type Scored = { m: string; glance: number; look: number; deep: number };
export const names = [
  "best",
  "deep1",
  "deep2",
  "deep3",
  "look1",
  "look2",
  "glance",
  "capture",
  "recapture",
  "check",
  "castle",
  "pawn",
  "king",
  "back",
  "reach",
  "center",
  "escape",
  "idle",
  "develop",
  "queen",
] as const;
export const chance = (cp: number) => 1 / (1 + Math.exp(-0.004 * cp));
const between = (x: number, a: number, b: number) =>
  Math.max(0, Math.min(x, b) - a);
/** One row of features per move. The order matches `names`. */
export function features(p: Chess, last: string, moves: Scored[]) {
  const top = (k: "glance" | "look" | "deep") =>
    Math.max(...moves.map((m) => chance(m[k])));
  const [g, l, d] = [top("glance"), top("look"), top("deep")];
  const white = p.turn === "white";
  const risk = new Map<number, boolean>();
  const turned = p.clone();
  turned.turn = white ? "black" : "white";
  turned.epSquare = undefined;
  const attacked = (s: number) => {
    if (p.isCheck()) return false;
    if (!risk.has(s)) risk.set(s, exchange(turned, s) > 0);
    return risk.get(s)!;
  };
  const anyRisk =
    !p.isCheck() &&
    [...p.board[p.turn]].some(
      (s) => s !== p.board.kingOf(p.turn) && attacked(s),
    );
  return moves.map(({ m, glance, look, deep }) => {
    const from = parseSquare(m.slice(0, 2))!,
      to = parseSquare(m.slice(2, 4))!,
      role = p.board.getRole(from)!;
    const D = d - chance(deep),
      L = l - chance(look),
      G = g - chance(glance);
    const rise = ((to >> 3) - (from >> 3)) * (white ? 1 : -1);
    const castle = role === "king" && Math.abs((to % 8) - (from % 8)) > 1;
    const after = p.clone();
    const san = play(after, m);
    const home = white ? 0 : 7;
    const minor = role === "knight" || role === "bishop";
    const f = to % 8,
      r = to >> 3;
    return [
      +(D <= 0.0001),
      between(D, 0, 0.05),
      between(D, 0.05, 0.2),
      between(D, 0.2, 1),
      between(L, 0, 0.1),
      between(L, 0.1, 1),
      G,
      +p.board.occupied.has(to),
      +(!!last && last.slice(2, 4) === m.slice(2, 4)),
      +/[+#]/.test(san),
      +castle,
      +(role === "pawn"),
      +(role === "king" && !castle),
      +(rise < 0),
      Math.max(Math.abs((to % 8) - (from % 8)), Math.abs(rise)) / 7,
      +(f >= 2 && f <= 5 && r >= 2 && r <= 5),
      +attacked(from),
      +(anyRisk && !attacked(from)),
      +(minor && from >> 3 === home),
      +(role === "queen"),
    ];
  });
}
/** Weights are a straight line in rating: base + slope * x. */
export type Model = { base: number[]; slope: number[] };
export const scaleOf = (elo: number) => (elo - 1650) / 600;
export function utilities(model: Model, rows: number[][], elo: number) {
  const x = scaleOf(elo);
  return rows.map((row) =>
    row.reduce((s, v, i) => s + v * (model.base[i] + model.slope[i] * x), 0),
  );
}
