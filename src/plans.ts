// Plans the coach can read off a board, for the many openings no course covers.
// Everything is said to the student, who plays one of the two sides.
import type { Chess } from "chessops/chess";
import type { Color, Square } from "chessops/types";
import { pawnAttacks } from "chessops/attacks";
import { charToRole, makeSquare, parseSquare } from "chessops/util";
import { exchange, list } from "./explain";
import {
  ahead,
  asleep,
  calm,
  count,
  exposed,
  isolated,
  mayCastle,
  other,
  outpost,
  passed,
  rankOf,
  threatOf,
  tucked,
  turnOf,
} from "./sense";
export type Plan = {
  do: string;
  why: string;
  /** What must stand on the board for a written plan to make sense, see fits. */
  when?: string;
};
/**
 * Whether the board still fits a written plan. "Bc4/b3" is a bishop of the
 * student on one of these squares, "pf7" a pawn of the other side, "-pb7" no
 * such pawn, and "!O" a king that has yet to castle.
 */
export const fits = (p: Chess, side: Color, when = "") =>
  when
    .split(" ")
    .filter(Boolean)
    .every((x) => {
      if (x === "!O") return !tucked(p, side) && mayCastle(p, side);
      const [, none, k, squares] = /^(-?)([a-z])(.+)$/i.exec(x)!,
        own = k !== k.toLowerCase(),
        there = squares.split("/").some((s) => {
          const it = p.board.get(parseSquare(s)!);
          return (
            !!it &&
            it.role === charToRole(k) &&
            it.color === (own ? side : other(side))
          );
        });
      return there === !none;
    });
const name = (p: Chess, s: Square) =>
  p.board.getRole(s) + " on " + makeSquare(s);
const letter = (s: Square) => "abcdefgh"[s % 8];
/** Pawn steps that hit an enemy pawn, are safe to make and are not made yet. */
function breaks(p: Chess, side: Color) {
  const b = p.board,
    up = side === "white" ? 8 : -8,
    foe = other(side),
    out: { to: Square; hit: Square }[] = [];
  for (const s of b.pieces(side, "pawn")) {
    const steps = [s + up, ...(rankOf(s, side) === 1 ? [s + 2 * up] : [])];
    for (const [i, to] of steps.entries()) {
      if (b.occupied.has(steps[0]) || b.occupied.has(to)) break;
      if (![2, 3, 4, 5].includes(to % 8) || rankOf(to, side) < 3) continue;
      const hit = [
        ...pawnAttacks(side, to).intersect(b.pieces(foe, "pawn")),
      ][0];
      if (hit === undefined) continue;
      const guards = [
        ...pawnAttacks(foe, to).intersect(b.pieces(side, "pawn")),
      ];
      out.push({ to, hit });
      // A push that a neighbor supports comes first.
      if (guards.some((g) => g !== s)) out.unshift(out.pop()!);
    }
  }
  return out;
}
/** Whether a pawn can go there at once without being lost. */
function ready(p: Chess, side: Color, to: Square) {
  const q = turnOf(p, side)?.clone();
  if (!q) return false;
  const up = side === "white" ? 8 : -8,
    from = [to - up, to - 2 * up].find(
      (s) => q.board.getRole(s) === "pawn" && q.board.getColor(s) === side,
    );
  if (from === undefined || !q.dests(from).has(to)) return false;
  q.play({ from, to });
  return exchange(q, to) <= 0;
}
/** What to do from here, the most pressing thing first. */
export function plansOf(p: Chess, side: Color): Plan[] {
  const foe = other(side),
    b = p.board,
    out: Plan[] = [],
    add = (what: string, why: string) => out.push({ do: what, why });
  const home = asleep(p, side),
    queens = b.queen.size() === 2,
    pawnsOn = (f: number, c: Color) =>
      [...b.pieces(c, "pawn")].some((s) => s % 8 === f);
  const push = breaks(p, side).find(
    (x) => rankOf(x.to, side) === 3 || ready(p, side, x.to),
  );
  if (push) {
    const to = makeSquare(push.to),
      hit = makeSquare(push.hit);
    add(
      "Look for the push to " + to + ".",
      ready(p, side, push.to)
        ? "It attacks the pawn on " +
            hit +
            " and opens lines for the pieces behind it. You can play it already, but it’s at its best when your pieces are ready to use the open lines."
        : "It would attack the pawn on " +
            hit +
            " and open the game for you. Right now it would just lose a pawn, so bring pieces to guard " +
            to +
            " first.",
    );
  }
  const weak = (calm(p) ? isolated(p, foe) : []).find(
    (s) => rankOf(s, foe) >= 2 && !passed(p, foe).includes(s),
  );
  if (weak !== undefined)
    add(
      "Go after the pawn on " + makeSquare(weak) + ".",
      "No other pawn can ever guard it, so pieces have to do that job. Attack it with one piece more than they can defend it with, and trade the pieces that protect it.",
    );
  const post = [...b[side]].find(
    (s) => b.getRole(s) === "knight" && outpost(p, s, side),
  );
  if (post !== undefined)
    add(
      "Build around the knight on " + makeSquare(post) + ".",
      "No pawn can chase it away, so it can stay there for the whole game. Don’t trade it for just anything, and let the other pieces work with it.",
    );
  if (home.length || (mayCastle(p, side) && !tucked(p, side) && queens)) {
    const short = home.filter((s) => s % 8 > 4),
      castles = mayCastle(p, side) && !tucked(p, side) && queens,
      names = list(home.slice(0, 3).map((s) => name(p, s))),
      many = home.length > 1;
    add(
      !home.length
        ? "Castle now, before the center opens."
        : castles
          ? "Get the pieces out, then castle."
          : many
            ? "Bring out the rest of your pieces."
            : "Find a job for your last piece.",
      !home.length
        ? "Nothing stands in the way of it. Your king leaves the middle and your rook joins the game with the same move."
        : (short.length && castles
            ? "Start on the kingside: the " +
              list(short.map((s) => b.getRole(s)!)) +
              " there " +
              (short.length > 1 ? "have" : "has") +
              " to move before your king can leave the middle. "
            : "") +
            "Your " +
            names +
            (many ? " are" : " is") +
            " still at home, and every move with a piece that’s already out makes " +
            (many ? "them" : "it") +
            " wait longer.",
    );
  }
  const files = [...Array(8).keys()].filter(
      (f) => !pawnsOn(f, side) && b.pieces(side, "rook").nonEmpty(),
    ),
    open = files.find((f) => !pawnsOn(f, foe)) ?? files[0];
  if (
    open !== undefined &&
    ![...b.pieces(side, "rook")].some((s) => s % 8 === open)
  )
    add(
      "Put a rook on the " + "abcdefgh"[open] + "-file.",
      pawnsOn(open, foe)
        ? "Your own pawn is gone from it, so the rook looks straight at theirs. That ties down their pieces, because somebody has to guard it."
        : "There’s no pawn left on it, and whoever gets there first owns it. A rook on an open file can walk into their half of the board.",
    );
  if (exposed(p, foe))
    add(
      "Keep the queens on and go for their king.",
      "It has too little cover. Bring one more piece toward it with every move, and only start giving checks when they lead somewhere.",
    );
  const up = calm(p) ? ahead(p, side) : "";
  if (up && !/ for /.test(up))
    add(
      "Trade pieces, not pawns.",
      "You’re " +
        up +
        " up, and that counts for more with every pair of pieces that leaves the board.",
    );
  const free = passed(p, side)[0];
  if (free !== undefined && b.occupied.size() < 24)
    add(
      "Push the pawn on the " + letter(free) + "-file.",
      "No pawn can stop it any more. Put a rook behind it, and every step makes their pieces more passive.",
    );
  if (out.length < 3)
    add(
      "Improve your worst piece.",
      "When nothing is urgent, ask which of your pieces does the least and find it a better square. It’s the easiest way to come up with a good move in a quiet position.",
    );
  if (out.length < 2)
    add(
      "Ask what they want before every move.",
      "Look at their last move and find the idea behind it. Most games are decided by a threat somebody didn’t see, not by a deep plan.",
    );
  return out.slice(0, 3);
}
/** What they would do to the student next, if it is that bad. */
export function dangerOf(p: Chess, side: Color) {
  const t = threatOf(p, other(side));
  if (!t) return "";
  return t.kind === "mate"
    ? "Careful, they threaten " + t.san + "."
    : t.kind === "fork"
      ? "Keep an eye on " +
        t.san +
        ", because the knight would hit two pieces at once."
      : "Your " +
        (t.roles[0] === "pawn"
          ? "pawn on " + makeSquare(t.squares[0])
          : name(p, t.squares[0])) +
        " needs attention: " +
        t.san +
        " would simply take it.";
}
/** What the other side is after. */
export function watchOf(p: Chess, side: Color) {
  const foe = other(side),
    b = p.board,
    danger = dangerOf(p, side),
    out = danger ? [danger] : [];
  const push = breaks(p, foe).find((x) => rankOf(x.to, foe) < 5);
  if (push)
    out.push(
      "Their freeing move is the push to " +
        makeSquare(push.to) +
        ". It attacks your pawn on " +
        makeSquare(push.hit) +
        (ready(p, foe, push.to)
          ? ", and it can come at any time, so have an answer ready."
          : ". As long as you control that square, they stay a little cramped."),
    );
  const weak = isolated(p, side).find(
    (s) => rankOf(s, side) >= 2 && !danger.includes(makeSquare(s)),
  );
  if (weak !== undefined)
    out.push(
      "They’ll aim at your pawn on " +
        makeSquare(weak) +
        ", since no other pawn can guard it. Keep your pieces active around it instead of just sitting on it.",
    );
  const home = asleep(p, foe).length;
  if (home >= 2 && home > asleep(p, side).length)
    out.push(
      "They still have " +
        count(home) +
        " pieces to bring out. While that lasts, open positions are good for you.",
    );
  if (tucked(p, foe) && tucked(p, side)) {
    const mine = b.kingOf(side)! % 8 > 3,
      theirs = b.kingOf(foe)! % 8 > 3;
    if (mine !== theirs)
      out.unshift(
        "The kings live on opposite sides, so it’s a race: they’ll throw their pawns at your king, and you should do the same to theirs.",
      );
  }
  if (!out.length)
    out.push(
      "They have no quick threat, so this is a maneuvering game. Don’t rush, but check what every one of their moves attacks.",
    );
  return out.slice(0, 2).join(" ");
}
