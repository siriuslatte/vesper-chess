// What a player sees on a board: threats, pins, strong squares, weak pawns,
// kings in danger, and why one side stands better. Every answer is a fact of
// the position. The coach turns them into words in talk.ts.
import type { Chess } from "chessops/chess";
import type { Color, Role, Square } from "chessops/types";
import { attacks, between } from "chessops/attacks";
import { exchange, list, loose, passTurn, worth } from "./explain";
import { legal, play, sans } from "./game";
export const other = (c: Color): Color => (c === "white" ? "black" : "white");
export const at = (m: string, end = false): Square => {
  const n = end ? 2 : 0;
  return m.charCodeAt(n) - 97 + 8 * (m.charCodeAt(n + 1) - 49);
};
const file = (s: Square) => s % 8;
/** The rank as the side counts it, from 0 at home to 7. */
export const rankOf = (s: Square, side: Color) =>
  side === "white" ? s >> 3 : 7 - (s >> 3);
export const after = (p: Chess, ...line: string[]) => {
  const q = p.clone();
  for (const m of line) play(q, m);
  return q;
};
const sliders: Role[] = ["bishop", "rook", "queen"];
/** The position as if it were this side's turn, unless a check forbids it. */
export function turnOf(p: Chess, side: Color) {
  return p.turn === side ? p : p.isCheck() ? undefined : passTurn(p);
}
export type Threat = {
  kind: "mate" | "win" | "fork";
  /** The move that carries it out. */
  uci: string;
  san: string;
  /** What falls, or what is hit. */
  squares: Square[];
  roles: Role[];
  gain: number;
};
/** What a side would do with a free move: mate, win something, or fork. */
export function threatOf(p: Chess, side: Color): Threat | undefined {
  const q = turnOf(p, side);
  if (!q || q.isEnd()) return;
  const moves = legal(q),
    named = (uci: string) => sans(q, [uci])[0];
  for (const uci of moves)
    if (after(q, uci).isCheckmate())
      return {
        kind: "mate",
        uci,
        san: named(uci),
        squares: [],
        roles: [],
        gain: 100,
      };
  const [prize] = loose(q, other(side));
  const taker =
    prize &&
    moves
      .filter((m) => at(m, true) === prize.s && m.length === 4)
      .sort(
        (a, b) =>
          worth[q.board.getRole(at(a))!] - worth[q.board.getRole(at(b))!],
      )[0];
  // What is lost elsewhere in the meantime counts as well: the pawn that takes
  // may have been the one that kept a rook safe.
  const holds =
    !!taker &&
    prize.gain -
      Math.max(
        0,
        ...loose(after(q, taker), side)
          .filter((x) => x.s !== prize.s)
          .map((x) => x.gain),
      ) >=
      1;
  if (holds && prize.gain >= 2)
    return {
      kind: "win",
      uci: taker,
      san: named(taker),
      squares: [prize.s],
      roles: [prize.role],
      gain: prize.gain,
    };
  for (const uci of moves) {
    if (q.board.getRole(at(uci)) !== "knight") continue;
    const next = after(q, uci),
      s = at(uci, true);
    if (exchange(next, s) > 0) continue;
    const hit = [
      ...attacks(next.board.get(s)!, s, next.board.occupied).intersect(
        next.board[other(side)],
      ),
    ].filter((t) => worth[next.board.getRole(t)!] >= 5);
    if (hit.length > 1)
      return {
        kind: "fork",
        uci,
        san: named(uci),
        squares: hit,
        roles: hit.map((t) => next.board.getRole(t)!),
        gain: 2,
      };
  }
  if (holds)
    return {
      kind: "win",
      uci: taker,
      san: named(taker),
      squares: [prize.s],
      roles: [prize.role],
      gain: prize.gain,
    };
}
/**
 * A mate in two that begins with a check of a rook or a queen, the kind that
 * comes down an open file while everybody looks elsewhere.
 */
export function raid(p: Chess, side: Color): string[] {
  const q = turnOf(p, side);
  if (!q || q.isEnd()) return [];
  for (const a of legal(q)) {
    if (!["rook", "queen"].includes(q.board.getRole(at(a))!)) continue;
    const b = after(q, a);
    if (!b.isCheck()) continue;
    const answers = legal(b);
    if (!answers.length || answers.length > 3) continue;
    const ends = answers.map((x) => {
      const c = after(b, x);
      return legal(c).find((y) => after(c, y).isCheckmate());
    });
    if (ends.every(Boolean)) return sans(q, [a, answers[0], ends[0]!]);
  }
  return [];
}
/** Whether a piece could be won, because nobody guards it or not enough do. */
export function weak(p: Chess, s: Square) {
  const { color } = p.board.get(s)!,
    b = turnOf(p, other(color));
  return (
    p.kingAttackers(s, color, p.board.occupied).isEmpty() ||
    (!!b && exchange(b, s) >= 1)
  );
}
/** Whether a piece is safe only because this one guards it. */
export function needed(p: Chess, by: Square, s: Square) {
  const b = turnOf(p, other(p.board.get(s)!.color));
  if (!b || exchange(b, s) >= 1) return false;
  const without = b.clone();
  without.board.take(by);
  return exchange(without, s) >= 1;
}
export type Pin = { s: Square; role: Role; to: "king" | "queen"; by: Square };
/** Pieces of a side that stand between a bigger one and an enemy piece. */
export function pins(p: Chess, side: Color): Pin[] {
  const out: Pin[] = [],
    all = p.board.occupied,
    foe = other(side);
  for (const to of ["king", "queen"] as const)
    for (const big of p.board.pieces(side, to))
      for (const by of p.board[foe]) {
        const slider = p.board.get(by)!;
        if (
          !sliders.includes(slider.role) ||
          // A queen that is hit by a queen can take it.
          (to === "queen" && slider.role === "queen")
        )
          continue;
        const shut = between(by, big).intersect(all);
        if (shut.size() !== 1) continue;
        const s = shut.first()!,
          piece = p.board.get(s)!;
        if (
          piece.color !== side ||
          piece.role === "pawn" ||
          piece.role === "king" ||
          !attacks(slider, by, all.without(s)).has(big) ||
          // A piece that can take back along the line is not stuck.
          attacks(piece, s, all).has(by)
        )
          continue;
        out.push({ s, role: piece.role, to, by });
      }
  return out;
}
const pawns = (p: Chess, side: Color) => [...p.board.pieces(side, "pawn")];
/** No enemy pawn can ever attack the square, and an own pawn guards it. */
export function outpost(p: Chess, s: Square, side: Color) {
  const rank = rankOf(s, side);
  if (rank < 3 || rank > 5) return false;
  const chased = pawns(p, other(side)).some(
      (x) => Math.abs(file(x) - file(s)) === 1 && rankOf(x, side) > rank,
    ),
    held = pawns(p, side).some(
      (x) => Math.abs(file(x) - file(s)) === 1 && rankOf(x, side) === rank - 1,
    );
  return held && !chased;
}
/** Pawns with no enemy pawn in the way or beside the way. */
export const passed = (p: Chess, side: Color) =>
  pawns(p, side).filter(
    (s) =>
      !pawns(p, other(side)).some(
        (x) =>
          Math.abs(file(x) - file(s)) <= 1 && rankOf(x, side) > rankOf(s, side),
      ) &&
      // Of two on one file only the front one is free.
      !pawns(p, side).some(
        (x) => file(x) === file(s) && rankOf(x, side) > rankOf(s, side),
      ),
  );
/** Files with more than one pawn of a side, as letters. */
export const doubled = (p: Chess, side: Color) => {
  const count = Array(8).fill(0);
  for (const s of pawns(p, side)) count[file(s)]++;
  return [...count.keys()]
    .filter((f) => count[f] > 1)
    .map((f) => "abcdefgh"[f]);
};
export const isolated = (p: Chess, side: Color) =>
  pawns(p, side).filter(
    (s) => !pawns(p, side).some((x) => Math.abs(file(x) - file(s)) === 1),
  );
const homes = {
  white: { knight: [1, 6], bishop: [2, 5] },
  black: { knight: [57, 62], bishop: [58, 61] },
} as const;
/** Knights and bishops that have not moved yet. */
export const asleep = (p: Chess, side: Color) =>
  (["knight", "bishop"] as const).flatMap((r) =>
    homes[side][r].filter((s) => p.board.pieces(side, r).has(s)),
  );
/** Whether the king went to a wing, with a rook no longer behind it. */
export function tucked(p: Chess, side: Color) {
  const k = p.board.kingOf(side)!;
  return rankOf(k, side) === 0 && [0, 1, 2, 6, 7].includes(file(k));
}
export const mayCastle = (p: Chess, side: Color) =>
  p.castles.castlingRights.intersects(p.board[side]);
/** The king can no longer castle and stands in the middle, queens still on. */
export const stuck = (p: Chess, side: Color) => {
  const k = p.board.kingOf(side)!;
  return (
    !mayCastle(p, side) &&
    rankOf(k, side) <= 1 &&
    [3, 4].includes(file(k)) &&
    p.board.pieces(other(side), "queen").nonEmpty()
  );
};
/** The king has hardly a pawn around it, with a queen to go after it. */
export function exposed(p: Chess, side: Color) {
  const k = p.board.kingOf(side)!,
    foe = other(side);
  if (p.board.pieces(foe, "queen").isEmpty()) return false;
  // A castled king lives behind all three pawns of its wing.
  const wing = (s: Square) =>
    Math.abs(file(s) - file(k)) <= 1 ||
    (tucked(p, side) && (file(k) < 4 ? file(s) <= 2 : file(s) >= 5));
  const guards = pawns(p, side).filter(
    (s) =>
      wing(s) &&
      rankOf(s, side) > rankOf(k, side) &&
      rankOf(s, side) <= rankOf(k, side) + 2,
  ).length;
  return tucked(p, side) ? guards <= 1 : rankOf(k, side) <= 2 && guards === 0;
}
/** Pieces that look at the squares around the enemy king. */
export function attackers(p: Chess, side: Color) {
  const king = p.board.kingOf(other(side))!,
    ring = attacks({ role: "king", color: side }, king, p.board.occupied).with(
      king,
    );
  return [...p.board[side]].filter((s) => {
    const x = p.board.get(s)!;
    return (
      x.role !== "king" &&
      x.role !== "pawn" &&
      attacks(x, s, p.board.occupied).intersects(ring)
    );
  });
}
/** Squares a piece can go to, or hit something on. */
export const reachOf = (p: Chess, s: Square) => {
  const x = p.board.get(s)!;
  return attacks(x, s, p.board.occupied).diff(p.board[x.color]).size();
};
/** Whether the king has no square to run to from a check on the back rank. */
export function boxed(p: Chess, side: Color) {
  const k = p.board.kingOf(side)!;
  if (rankOf(k, side) !== 0) return false;
  const front = [
    ...attacks({ role: "king", color: side }, k, p.board.occupied),
  ].filter((s) => rankOf(s, side) === 1);
  return front.every(
    (s) =>
      p.board[side].has(s) ||
      p.kingAttackers(s, other(side), p.board.occupied).nonEmpty(),
  );
}
/** Whether a rook or a queen could give a check on the back rank right away. */
export function backRank(p: Chess, side: Color) {
  const q = turnOf(p, other(side));
  if (!q || !boxed(p, side)) return false;
  return legal(q).some(
    (m) =>
      rankOf(at(m, true), side) === 0 &&
      ["rook", "queen"].includes(q.board.getRole(at(m))!) &&
      after(q, m).isCheck(),
  );
}
/**
 * A piece of the side to move that is attacked and has nowhere to go: wherever
 * it moves, and where it stands, it falls.
 */
export function trapped(p: Chess, last?: Square): Square | undefined {
  if (p.isCheck()) return;
  const side = p.turn,
    moves = legal(p);
  return loose(p, side)
    .filter((x) => x.gain >= 2 && worth[x.role] >= 3)
    .map((x) => x.s)
    .find(
      (s) =>
        s !== last &&
        moves
          .filter((m) => at(m) === s)
          .every((m) => {
            const to = at(m, true),
              took = p.board.getRole(to);
            return exchange(after(p, m), to) - (took ? worth[took] : 0) >= 2;
          }),
    );
}
export type Swap = { got: Role[]; gave: Role[]; net: number };
const order = ["queen", "rook", "bishop", "knight", "pawn"] as const;
/**
 * What changed hands between two positions, as one side sees it. Equal pieces
 * cancel out, and so do a knight and a bishop.
 */
export function swapped(p: Chess, q: Chess, side: Color): Swap {
  const got: Role[] = [],
    gave: Role[] = [];
  for (const r of order) {
    const gone = (c: Color) =>
        p.board.pieces(c, r).size() - q.board.pieces(c, r).size(),
      n = gone(other(side)) - gone(side);
    for (let i = 0; i < Math.abs(n); i++) (n > 0 ? got : gave).push(r);
  }
  for (const [x, y] of [
    [got, gave],
    [gave, got],
  ])
    while (x.includes("bishop") && y.includes("knight")) {
      x.splice(x.indexOf("bishop"), 1);
      y.splice(y.indexOf("knight"), 1);
    }
  const sum = (x: Role[]) => x.reduce((n, r) => n + worth[r], 0);
  return { got, gave, net: sum(got) - sum(gave) };
}
/** "a rook and two pawns" */
export const bag = (roles: Role[]) =>
  list(
    order
      .map((r) => [roles.filter((x) => x === r).length, r] as const)
      .filter(([n]) => n)
      .map(([n, r]) => some(n, r)),
  );
const counted =
  "|a|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve".split("|");
/**
 * The difference in material as a player says it: "a pawn", "the exchange",
 * "a piece for two pawns". Empty when it is even or cannot be put simply.
 */
export function ahead(p: Chess, side: Color) {
  const foe = other(side),
    more = (r: Role) =>
      p.board.pieces(side, r).size() - p.board.pieces(foe, r).size();
  const pawn = more("pawn"),
    minor = more("knight") + more("bishop"),
    rook = more("rook"),
    queen = more("queen");
  const total = pawn + 3 * minor + 5 * rook + 9 * queen;
  if (total < 1) return "";
  const forPawns = (what: string) =>
    pawn >= 0
      ? what + (pawn > 0 ? " and " + some(pawn, "pawn") : "")
      : what + " for " + some(-pawn, "pawn");
  if (!minor && !rook && !queen) return some(pawn, "pawn");
  if (!rook && !queen && minor > 0)
    return forPawns(
      minor === 1
        ? more("knight") === 1 && !more("bishop")
          ? "a knight"
          : more("bishop") === 1 && !more("knight")
            ? "a bishop"
            : "a piece"
        : some(minor, "piece"),
    );
  if (rook === 1 && minor === -1 && !queen) return forPawns("the exchange");
  if (!minor && !queen && rook > 0) return forPawns(some(rook, "rook"));
  if (!minor && !rook && queen === 1) return forPawns("a queen");
  // Two trades in one: both sides of it, piece by piece.
  if (total < 2) return "";
  const got: Role[] = [],
    gave: Role[] = [];
  const put = (n: number, r: Role) => {
    for (let i = 0; i < Math.abs(n); i++) (n > 0 ? got : gave).push(r);
  };
  put(queen, "queen");
  put(rook, "rook");
  // A knight against a bishop is nothing to talk about.
  const bishops = more("bishop"),
    knights = more("knight");
  if (bishops * knights >= 0) {
    put(bishops, "bishop");
    put(knights, "knight");
  } else
    put(minor, Math.sign(minor) === Math.sign(bishops) ? "bishop" : "knight");
  put(pawn, "pawn");
  return bag(got) + (gave.length ? " for " + bag(gave) : "");
}
const some = (n: number, what: string) =>
  (counted[n] || String(n)) + " " + what + (n > 1 ? "s" : "");
export const count = (n: number) => (n === 1 ? "one" : counted[n] || String(n));
/** Whether nobody is in check and nothing hangs, so pieces can be counted. */
export const calm = (p: Chess) =>
  !p.isCheck() && !loose(p, "white").length && !loose(p, "black").length;
