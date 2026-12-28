// Why a piece goes to a square in the opening. Each reason is checked on the
// board before the coach says it.
import type { Chess } from "chessops/chess";
import type { Color, Square } from "chessops/types";
import { attacks, pawnAttacks } from "chessops/attacks";
import { makeSquare, parseSquare } from "chessops/util";
import { list } from "./explain";
import { asleep, mayCastle, other, pins, rankOf, tucked } from "./sense";
type Names = { my: string; op: string };
/**
 * What a quiet opening move is good for, in one sentence, or nothing. `q` is
 * the position after the move.
 */
export function squareNote(
  p: Chess,
  q: Chess,
  from: Square,
  to: Square,
  names: Names,
  pick: <T>(options: T[]) => T,
  /** The coach already said that the move defends something. */
  guarded = false,
): string {
  const side = p.turn,
    foe = other(side),
    b = q.board,
    { my, op } = names,
    role = b.getRole(to)!;
  // Squares as White counts them, so one table does for both sides.
  const real = (name: string) => {
      const s = parseSquare(name)!;
      return side === "white" ? s : s ^ 56;
    },
    here = makeSquare(side === "white" ? to : to ^ 56),
    say = (name: string) => makeSquare(real(name)),
    has = (name: string, r: string, c: Color) => {
      const x = b.get(real(name));
      return x?.role === r && x.color === c;
    },
    sees = attacks(b.get(to)!, to, b.occupied),
    looks = (name: string) => sees.has(real(name));
  if (role === "knight") {
    if (here === "f3")
      return pick([
        "from " +
          say("f3") +
          " it watches " +
          say("e5") +
          " and " +
          say("d4") +
          ", the squares most openings are fought over",
        say("f3") +
          " is its best square: it covers " +
          say("d4") +
          " and " +
          say("e5") +
          (mayCastle(q, side) ? ", and castling is one step closer" : ""),
        "it takes part in the fight for the center and keeps an eye on " +
          say("g5") +
          " and " +
          say("h4") +
          " as well",
      ]);
    if (here === "c3")
      return (
        "from " +
        say("c3") +
        " it bears down on " +
        say("d5") +
        " and " +
        say("e4") +
        (has("c2", "pawn", side) && p.fullmoves <= 4
          ? ". The price is that " + my + " c-pawn has to wait behind it"
          : "")
      );
    if (here === "d2") {
      const next = ["f3", "c4"].filter(
        (x) =>
          !b.occupied.has(real(x)) &&
          !pawnAttacks(side, real(x)).intersects(b.pieces(foe, "pawn")),
      );
      return has("c1", "bishop", side)
        ? "it’s a modest square, because it stands in the way of " +
            my +
            " bishop on " +
            say("c1") +
            ", but it leaves the c-pawn free to move"
        : next.length
          ? "from " +
            say("d2") +
            " it can go on to " +
            next.map(say).join(" or ") +
            " later"
          : "";
    }
    if (
      here === "e2" &&
      b.pieces(side, "pawn").has(real("f2")) &&
      !b.occupied.has(real("f3")) &&
      !b.occupied.has(real("g3"))
    )
      return (
        "on " +
        say("e2") +
        " it leaves the f-pawn free to move, and it can go on to " +
        [say("g3"), ...(b.occupied.has(real("f4")) ? [] : [say("f4")])].join(
          " or ",
        ) +
        " later"
      );
    return "";
  }
  if (role === "bishop") {
    if (pins(q, foe).some((x) => x.by === to)) return "";
    if (here === "c4" && has("f7", "pawn", foe) && looks("f7"))
      return pick([
        "it points straight at " +
          say("f7") +
          ", the pawn that only " +
          op +
          " king protects at the start",
        "from " +
          say("c4") +
          " it stares at " +
          say("f7") +
          ", the softest spot in " +
          op +
          " camp",
      ]);
    if (here === "b5" && has("c6", "knight", foe))
      return (
        "it leans on the knight on " +
        say("c6") +
        ", and that knight has a center to guard"
      );
    if (
      (here === "g2" || here === "b2") &&
      !b.occupied.has(real(here === "g2" ? "e4" : "d4"))
    )
      return "from there it looks along the whole diagonal, and it gets stronger with every pawn that leaves the center";
    if (here === "g2" || here === "b2")
      return "the diagonal is blocked for now, but the moment the center opens this bishop wakes up";
    if (
      (here === "f4" || here === "g5") &&
      has("c1", "bishop", side) === false &&
      b.pieces(side, "pawn").has(real("e2"))
    )
      return "it gets outside before the e-pawn moves and shuts it in";
    if (here === "d3" && looks("h7") && has("g8", "king", foe))
      return "it aims at " + say("h7") + ", right beside " + op + " king";
    if (here === "d3" && looks("h7") && mayCastle(q, foe))
      return (
        "it aims at " +
        say("h7") +
        ", the pawn beside " +
        op +
        " king once it castles short"
      );
    if (here === "e2")
      return (
        "it’s modest there but solid" +
        (mayCastle(q, side) && !tucked(q, side)
          ? ", and " + my + " king can castle behind it"
          : "")
      );
    if (here === "e3" && b.pieces(side, "pawn").has(real("d4")) && !guarded)
      return "it gives " + my + " pawn on " + say("d4") + " another guard";
    if (here === "d2") {
      const ways = ["c3", "e3"].filter((x) => !b.occupied.has(real(x)));
      return ways.length
        ? "it’s quiet there, but it can come out " +
            (ways.length > 1 ? "along either diagonal " : "") +
            "later"
        : "";
    }
    return "";
  }
  if (role === "pawn") {
    const guards = attacks({ role: "pawn", color: side }, to, b.occupied);
    if (here === "a3" || here === "h3") {
      const s = real(here === "a3" ? "b4" : "g4"),
        spot = makeSquare(s),
        shade = (x: Square) => ((x >> 3) + x) % 2;
      // Only what could really have come there is kept away.
      const kept = [
        [...b.pieces(foe, "bishop")].some((x) => shade(x) === shade(s))
          ? "bishop"
          : "",
        [...b.pieces(foe, "knight")].some((x) =>
          attacks(b.get(x)!, x, b.occupied).has(s),
        )
          ? "knight"
          : "",
      ].filter(Boolean);
      return b.occupied.has(s) || !kept.length
        ? ""
        : pick([
            "it keeps " + op + " " + list(kept) + " off " + spot,
            op + " " + kept[0] + " can’t settle on " + spot + " now",
          ]);
    }
    if (
      rankOf(to, side) === 2 &&
      (here === "e3" || here === "d3" || here === "c3")
    ) {
      const held = [...guards].filter((s) => b.pieces(side, "pawn").has(s));
      if (held.length)
        return (
          "it’s a solid move that keeps a pawn behind " +
          list(held.map(makeSquare))
        );
      const up = side === "white" ? 8 : -8,
        // The pawn that is to go there has to be on its way.
        goal = [...guards].filter(
          (s) =>
            [27, 28, 35, 36].includes(s) &&
            !b.occupied.has(s) &&
            [s - up, s - 2 * up].some((x) => b.pieces(side, "pawn").has(x)),
        );
      if (goal.length)
        return (
          "it prepares to put a pawn on " +
          makeSquare(goal[0]) +
          " and to take back with a pawn there"
        );
    }
    if ((here === "e4" || here === "d4") && from !== to) {
      const eyes = [...guards]
        .filter((s) => !b.occupied.has(s))
        .map(makeSquare);
      if (eyes.length < 2) return "";
      return (
        "it takes " +
        list(eyes) +
        " away from " +
        op +
        " pieces and gives " +
        my +
        " own room to breathe"
      );
    }
    if (here === "c4" && b.pieces(side, "pawn").has(real("d4")))
      return (
        "with pawns on " +
        say("c4") +
        " and " +
        say("d4") +
        ", there’s pressure on " +
        say("d5") +
        " and plenty of room on the queenside"
      );
    return "";
  }
  if (
    role === "queen" &&
    rankOf(to, side) > 1 &&
    asleep(q, side).length >= 2 &&
    p.fullmoves <= 8
  )
    return "a queen that comes out this early can be chased around, and every time the other side gets a move for free";
  return "";
}
