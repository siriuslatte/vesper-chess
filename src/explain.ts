// Turns a move into plain words. Everything said here is checked on the board
// or follows an engine line, so the coach never claims what it cannot show.
import type { Chess } from "chessops/chess";
import type { Color, Role, Square } from "chessops/types";
import { attacks } from "chessops/attacks";
import { makeSquare, parseSquare } from "chessops/util";
import { legal, play, sans } from "./game";
import { ep, given, type Row } from "./review";
const worth: Record<Role, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 100,
};
const other = (c: Color): Color => (c === "white" ? "black" : "white");
const name = (c: Color) => (c === "white" ? "White" : "Black");
const at = (s: string): Square => parseSquare(s)!;
const list = (a: string[]) =>
  a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);
const upper = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Joins two things a move does. */
export const reasons = (a: string[]) =>
  a.length < 2
    ? a.join("")
    : a[0] + (a[0].includes(" and ") ? ", and " : " and ") + a[1];
const points = (n: number) =>
  n >= 8.5
    ? "a queen"
    : n >= 4.5
      ? "a rook"
      : n >= 2.5
        ? "a piece"
        : n >= 1.5
          ? "material"
          : "a pawn";
export function material(p: Chess, side: Color) {
  let sum = 0;
  for (const [, piece] of p.board)
    if (piece.role !== "king")
      sum += worth[piece.role] * (piece.color === side ? 1 : -1);
  return sum;
}
/** What the side to move wins by starting captures on one square. */
export function exchange(p: Chess, s: Square): number {
  const victim = p.board.get(s);
  if (!victim || victim.color === p.turn) return 0;
  const taker = legal(p)
    .filter((m) => at(m.slice(2, 4)) === s && !/[rbn]$/.test(m.slice(4)))
    .sort(
      (a, b) =>
        worth[p.board.getRole(at(a.slice(0, 2)))!] -
        worth[p.board.getRole(at(b.slice(0, 2)))!],
    )[0];
  if (!taker) return 0;
  const next = p.clone();
  play(next, taker);
  return worth[victim.role] - Math.max(0, exchange(next, s));
}
function passTurn(p: Chess) {
  const q = p.clone();
  q.turn = other(p.turn);
  q.epSquare = undefined;
  return q;
}
/** Pieces of one color that can be won by simple captures right now. */
export function loose(p: Chess, color: Color) {
  const q = p.turn === color ? passTurn(p) : p;
  // After passing, a side in check would be an impossible position.
  if (p.turn === color && p.isCheck()) return [];
  return [...q.board[color]]
    .filter((s) => q.board.getRole(s) !== "king")
    .map((s) => ({ s, role: q.board.getRole(s)!, gain: exchange(q, s) }))
    .filter((x) => x.gain >= 1)
    .sort((a, b) => b.gain - a.gain);
}
const piece = (p: Chess, s: Square) =>
  p.board.getRole(s)! + " on " + makeSquare(s);
/** Net material for the mover once the line has calmed down. */
function outcome(p: Chess, pv: string[], limit = 10) {
  const q = p.clone(),
    side = p.turn,
    start = material(p, side);
  let settled = 0,
    used = 0;
  for (const [i, m] of pv.slice(0, limit).entries()) {
    const noisy = q.isCheck();
    const san = play(q, m);
    if (q.isCheckmate())
      return { net: settled, mate: q.turn !== side, moves: i + 1, used: i + 1 };
    // Only count positions where no capture is hanging in the air.
    if (!noisy && !/[+#]/.test(san) && !loose(q, other(q.turn)).length) {
      settled = material(q, side) - start;
      used = i + 1;
    }
  }
  return { net: settled, mate: undefined, moves: 0, used };
}
const center = new Set(["d4", "e4", "d5", "e5"].map(at));
/**
 * How a phrase is spoken. "win{s} {op} rook" is "win the rook" to a student,
 * "win your rook" about their opponent and "wins the rook" about a move.
 */
export type Tone = {
  /** A move or a color takes the s of "wins". "You" and "they" do not. */
  s: boolean;
  /** Before a piece of the side that moves, and of the other side. */
  my: string;
  op: string;
};
export const tones = {
  you: { s: false, my: "your", op: "the" },
  they: { s: false, my: "their", op: "your" },
  it: { s: true, my: "the", op: "the" },
} satisfies Record<string, Tone>;
export function say(phrase: string, t: Tone) {
  return phrase
    .replace(/\{(e?s)\}/g, (_, x: string) => (t.s ? x : ""))
    .replaceAll("{my}", t.my)
    .replaceAll("{op}", t.op);
}
/**
 * What a move does, strongest first, as phrases for say(). Works from the
 * board alone, so it also serves the opening trainer.
 */
export function purpose(p: Chess, m: string, last?: string): string[] {
  const side = p.turn,
    foe = other(side),
    from = at(m.slice(0, 2)),
    to = at(m.slice(2, 4)),
    role = p.board.getRole(from)!,
    taken = p.board.getRole(to),
    q = p.clone(),
    san = play(q, m),
    why: string[] = [];
  if (q.isCheckmate()) return ["deliver{s} checkmate"];
  const rank = (s: Square) => (side === "white" ? s >> 3 : 7 - (s >> 3));
  const before = loose(p, side),
    threatened = before.find((x) => x.s === from),
    foeLooseBefore = new Set(loose(p, foe).map((x) => x.s));
  const passant = role === "pawn" && !taken && from % 8 !== to % 8;
  if (passant) why.push("take{s} en passant");
  else if (taken) {
    const gain = exchange(p, to),
      prize = taken === "pawn" ? "a pawn" : "{op} " + taken;
    if (last?.includes("x" + makeSquare(to))) why.push("take{s} back");
    else if (gain >= worth[taken]) why.push("win{s} " + prize);
    else if (gain > 0 && worth[taken] > worth[role])
      why.push("win{s} " + prize + " for {my} " + role);
    else if (gain > 0)
      why.push(
        gain >= 1.5 && gain < 2.5
          ? "win{s} material"
          : "come{s} out " + points(gain) + " ahead",
      );
    else if (gain === 0)
      why.push(
        taken === role
          ? "trade{s} " + taken + "s"
          : "trade{s} {my} " + role + " for {op} " + taken,
      );
  }
  if (san.startsWith("O-")) return ["castle{s}"];
  if (m.length === 5)
    why.push(
      "promote{s} to a " +
        { q: "queen", r: "rook", b: "bishop", n: "knight" }[m[4]],
    );
  const moved = q.board.get(to)!,
    hits = attacks(moved, to, q.board.occupied),
    safe = exchange(q, to) <= 0,
    view = passTurn(q);
  const targets = [...hits.intersect(q.board[foe])].filter((s) => {
    const r = q.board.getRole(s)!;
    if (r === "king" || worth[r] > worth[moved.role]) return true;
    return !q.isCheck() && !foeLooseBefore.has(s) && exchange(view, s) >= 1;
  });
  // The king first, then by value: "your king and rook".
  const rankOf = ["king", "queen", "rook", "bishop", "knight", "pawn"];
  const roles = targets
    .map((s) => q.board.getRole(s)!)
    .sort((a, b) => rankOf.indexOf(a) - rankOf.indexOf(b));
  if (targets.length > 1 && safe && moved.role !== "king")
    why.push(
      "fork{s} " +
        (new Set(roles).size === 1
          ? "both {op} " + roles[0] + "s"
          : "{op} " + list([...new Set(roles)])),
    );
  else if (san.endsWith("+")) why.push("give{s} check");
  else if (targets.length === 1 && safe) why.push("attack{s} {op} " + roles[0]);
  for (const s of q.board[side]) {
    const r = q.board.getRole(s)!;
    if (s === to || !["bishop", "rook", "queen"].includes(r)) continue;
    const fresh = attacks(q.board.get(s)!, s, q.board.occupied)
      .intersect(q.board[foe])
      .diff(attacks(q.board.get(s)!, s, p.board.occupied));
    const big = [...fresh].find(
      (t) => t !== to && worth[q.board.getRole(t)!] > worth[r],
    );
    if (big !== undefined)
      why.push("uncover{s} an attack on {op} " + q.board.getRole(big));
  }
  const after = loose(q, side);
  if (threatened && safe && !taken) why.push("save{s} {my} " + role);
  const saved = before.find(
    (x) => x.s !== from && q.board.get(x.s) && !after.some((y) => y.s === x.s),
  );
  if (saved && !p.isCheck())
    why.push(
      "defend{s} {my} " +
        (saved.role === "pawn" ? makeSquare(saved.s) + " pawn" : saved.role),
    );
  const opening = p.fullmoves <= 12;
  if ((role === "knight" || role === "bishop") && rank(from) === 0 && !taken) {
    const long = role === "bishop" && [1, 6].includes(to % 8) && rank(to) === 1;
    why.push(
      long
        ? "put{s} {my} bishop on the long diagonal"
        : "develop{s} {my} " + role,
    );
  }
  if (role === "pawn" && !taken && m.length === 4) {
    const touches = [...hits].filter((s) => center.has(s)),
      against = touches.filter((s) => q.board.pieces(foe, "pawn").has(s));
    if (opening && against.some((s) => !targets.includes(s)))
      why.push(
        against.length === 1
          ? "challenge{s} {op} " + makeSquare(against[0]) + " pawn"
          : "challenge{s} {op} pawns on " + list(against.map(makeSquare)),
      );
    if (opening && center.has(to)) why.push("take{s} space in the center");
    else if (opening && !against.length) {
      if (touches.length) why.push("support{s} {my} center");
      else if ([1, 6].includes(to % 8) && rank(to) === 2)
        why.push("make{s} room for {my} bishop on the long diagonal");
      else if ([0, 7].includes(to % 8) && rank(to) === 2)
        why.push(
          "cover{s} " +
            makeSquare(to + (to % 8 ? -1 : 1) + (side === "white" ? 8 : -8)),
        );
    }
    const blocked = [...q.board.pieces(foe, "pawn")].some(
      (s) => Math.abs((s % 8) - (to % 8)) <= 1 && rank(s) > rank(to),
    );
    if (!blocked && rank(to) >= 4) why.push("push{es} {my} passed pawn");
  }
  if (role === "rook" && !taken) {
    const file = [...q.board.pawn].filter((s) => s % 8 === to % 8);
    if (rank(to) === 6) why.push("put{s} {my} rook on the seventh rank");
    else if (!file.length) why.push("take{s} the open file");
    else if (!file.some((s) => q.board[side].has(s)))
      why.push("put{s} {my} rook on a half-open file");
  }
  if (role === "king" && !p.isCheck() && q.board.occupied.size() <= 12)
    why.push("bring{s} {my} king into the game");
  if (p.isCheck() && !why.length)
    why.push(role === "king" ? "step{s} out of check" : "block{s} the check");
  if (role === "queen" && !why.length && rank(from) === 0 && opening)
    why.push("bring{s} {my} queen out");
  // Guarding a pawn already says why its square matters.
  const guard = why.some((x) => /^defend.* pawn$/.test(x));
  return [...new Set(why)]
    .filter((x) => !(guard && x.startsWith("support")))
    .slice(0, 2);
}
/** Something true about a move that attacks, guards and develops nothing. */
export function quiet(p: Chess, m: string) {
  const role = p.board.getRole(at(m.slice(0, 2)))!,
    file = m.charCodeAt(2) - 97,
    far = p.turn === "white" ? Number(m[3]) : 9 - Number(m[3]);
  const wing =
    file < 3
      ? "on the queenside"
      : file > 4
        ? "on the kingside"
        : "in the center";
  return role === "pawn"
    ? (far >= 4 ? "gain{s} space " : "gain{s} a little space ") + wing
    : role === "rook"
      ? "move{s} {my} rook to the " + m[2] + "-file"
      : "improve{s} {my} " + role;
}
export function standing(x: number) {
  return x >= 0.92
    ? "completely winning"
    : x >= 0.705
      ? "winning"
      : x >= 0.6
        ? "clearly better"
        : x >= 0.54
          ? "slightly better"
          : x > 0.46
            ? "equal"
            : x > 0.4
              ? "slightly worse"
              : x > 0.295
                ? "clearly worse"
                : x > 0.08
                  ? "losing"
                  : "completely lost";
}
function after(p: Chess, m: string) {
  const q = p.clone();
  play(q, m);
  return q;
}
/**
 * One side, as the coach speaks of it. With a student, the coach says "you"
 * and "they". Without one it names the colors, as a book would.
 */
type Party = {
  /** The one who made the move: "You", "They", or the move itself, "This". */
  act: string;
  /** Inside a sentence: "you", "they", "White". */
  low: string;
  /** After a verb: "keeps you winning". */
  obj: string;
  /** "your", "their", "White’s". */
  pos: string;
  /** "you’re", "they’re", "White is". */
  be: string;
  have: string;
  tone: Tone;
};
const YOU: Party = {
  act: "You",
  low: "you",
  obj: "you",
  pos: "your",
  be: "you’re",
  have: "have",
  tone: tones.you,
};
const THEY: Party = {
  act: "They",
  low: "they",
  obj: "them",
  pos: "their",
  be: "they’re",
  have: "have",
  tone: tones.they,
};
const color = (c: Color): Party => ({
  act: "This",
  low: name(c),
  obj: name(c),
  pos: name(c) + "’s",
  be: name(c) + " is",
  have: "has",
  tone: tones.it,
});
/** Winning, better, equal, worse or losing, as a number from 4 to 0. */
const level = (x: number) =>
  x >= 0.705 ? 4 : x >= 0.54 ? 3 : x > 0.46 ? 2 : x > 0.295 ? 1 : 0;
/** What a slip did to the game, in plain words. */
function drift(b: number, a: number, me: Party, foe: Party) {
  const was = level(b),
    now = level(a);
  if (now > was) return "";
  if (now === was) return was === 4 ? upper(me.be) + " still winning" : "";
  return now === 0
    ? "Now " + foe.be + " winning"
    : now === 1
      ? "Now " + foe.be + " better"
      : now === 2
        ? upper(me.pos) + " advantage is gone"
        : upper(me.pos) + " win is no longer clear";
}
/** "keeps you winning", "holds the balance". */
function keeps(x: number, me: Party) {
  const l = level(x);
  return l === 4
    ? "keeps " + me.obj + " winning"
    : l === 3
      ? "keeps " + me.pos + " advantage"
      : l === 2
        ? "holds the balance"
        : "keeps " + me.obj + " in the game";
}
/** What goes wrong after a move that gives something away. */
function problem(p: Chess, r: Row, me: Party, foe: Party) {
  const side = p.turn,
    pv = r.actual.pv,
    from = at(pv[0].slice(0, 2)),
    to = at(pv[0].slice(2, 4)),
    q = after(p, pv[0]),
    line = sans(p, pv),
    reply = pv[1];
  if (r.actual.mate && r.actual.mate < 0)
    return r.actual.mate === -1 && reply
      ? "This allows " + line[1] + ", and that’s checkmate"
      : "This allows mate in " +
          -r.actual.mate +
          // An engine line can break off after the move.
          (reply ? ", starting with " + line[1] : "");
  if (!reply) return "";
  const target = at(reply.slice(2, 4)),
    victim = q.board.get(target),
    banked = p.board.getRole(to) ? worth[p.board.getRole(to)!] : 0;
  const mine = (s: Square) =>
    me.tone.my +
    " " +
    (q.board.getRole(s) === "pawn"
      ? makeSquare(s) + " pawn"
      : q.board.getRole(s));
  const gain = victim?.color === side ? exchange(q, target) : 0;
  if (victim && gain - banked >= 1) {
    const guarded = attacks(p.board.get(from)!, from, p.board.occupied).has(
      target,
    );
    return target === to
      ? line[1] + " simply takes " + mine(target)
      : guarded
        ? upper(me.tone.my) +
          " " +
          p.board.getRole(from) +
          " was guarding " +
          mine(target) +
          ", and now " +
          line[1] +
          " wins it"
        : "This leaves " +
          mine(target) +
          " hanging, and " +
          line[1] +
          " takes it";
  }
  // Only what falls within three moves. Further down an engine line, pieces
  // come and go in ways nobody would call "losing a piece".
  const kept = outcome(p, pv, 6).net,
    lost = outcome(p, r.best.pv, 6).net - kept;
  if (victim && target === to && banked && lost < 1) {
    // An even trade can still be wrong, when it helps the other side develop.
    const back = at(reply.slice(0, 2)),
      taker = q.board.getRole(back)!,
      home = (back >> 3) % 7 === 0 && taker !== "king" && taker !== "pawn";
    return home
      ? "This trade helps " +
          foe.obj +
          ": " +
          line[1] +
          " brings " +
          foe.tone.my +
          " " +
          taker +
          " out for free"
      : "This trade favors " + foe.obj;
  }
  // Nothing is lost, but there was something to win.
  if (lost >= 1 && kept >= 0)
    return (
      me.act + " " + say("miss{es} a chance to win ", me.tone) + points(lost)
    );
  // Only a reply with a point of its own explains anything: a capture or a
  // threat, not a bare check or a quiet developing move.
  const does = purpose(q, reply, line[0]).filter(
      (x) => loud.test(x) && !/^give/.test(x),
    ),
    what = does.length
      ? "After " + line[1] + " " + foe.low + " " + say(does[0], foe.tone)
      : "";
  const left = loose(q, side).find((x) => x.s !== target && x.gain >= 1);
  if (lost >= 1) {
    const cost = me.low + " " + say("lose{s} ", me.tone) + points(lost);
    return !what
      ? "After " + line[1] + ", " + cost
      : // Winning something already says who pays for it.
        /^(win|take|come)/.test(does[0]) && lost < 2.5
        ? what
        : what + ", and " + cost;
  }
  if (left) return "This leaves " + mine(left.s) + " hanging";
  return what;
}
const loud =
  /^(deliver|win|fork|attack|give|save|defend|take\{s\} (back|en)|trade|uncover|promote|push|come)/;
/** Next to a capture or a threat, "and supports the center" is only noise. */
const quieter = (does: string[]) =>
  does.length === 2 && loud.test(does[0]) && !loud.test(does[1])
    ? does.slice(0, 1)
    : does;
export type Story = {
  /** One or two short sentences about the played move. */
  why: string;
  /** The engine's move and its point, when it is a different one. */
  better?: string;
};
// Pawn moves start with a file letter and must stay lower case.
const sentence = (s: string) => {
  const clean = s.replace(/\s+/g, " ").trim();
  return (
    (/^[a-h](x[a-h])?[1-8]/.test(clean) ? clean : upper(clean)) +
    (/[.!?]$/.test(clean) ? "" : ".")
  );
};
/**
 * The coach's words about a move, short enough to read at a glance. With
 * \`you\`, the student's color, the coach talks to the student. Without it,
 * it talks about White and Black.
 */
export function explain(
  p: Chess,
  r: Row,
  prev?: string,
  opening?: string,
  note?: string,
  you?: Color,
): Story {
  const side = p.turn,
    me = you === undefined ? color(side) : side === you ? YOU : THEY,
    foe = you === undefined ? color(other(side)) : side === you ? THEY : YOU,
    move = r.actual.pv[0],
    line = sans(p, r.actual.pv),
    does = quieter(purpose(p, move, prev)),
    out: string[] = [];
  const act = (phrases: string[]) =>
    me.act + " " + reasons(phrases.map((x) => say(x, me.tone)));
  const best = sans(p, r.best.pv),
    mate = r.actual.mate,
    // The length of a mate that got away.
    missed =
      r.best.mate && r.best.mate > 0 && !(mate && mate > 0) ? r.best.mate : 0,
    // The label knows more than the loss: far ahead, a missed mate costs next
    // to nothing.
    error = /Mistake|Miss|Blunder/.test(r.label),
    role = p.board.getRole(at(move.slice(0, 2)))!;
  // An offer is the point of the move, whatever else it does.
  const offered = (() => {
    const to = at(move.slice(2, 4)),
      q = after(p, move),
      got = p.board.getRole(to);
    if (
      q.isEnd() ||
      role === "pawn" ||
      exchange(q, to) - (got ? worth[got] : 0) < 1
    )
      return "";
    const what = " {my} " + role + (got ? " for a " + got : ""),
      taken = r.actual.pv[1]?.slice(2, 4) === move.slice(2, 4);
    // Only a line shows what taking leads to. In a bad position a piece that
    // does not come back is simply gone.
    return taken && r.a < 0.475 && outcome(p, r.actual.pv).net <= -1
      ? "give{s} up" + what
      : "offer{s}" +
          what +
          (taken && line[2] ? ": after " + line[1] + " comes " + line[2] : "");
  })();
  const idea = act(offered ? [offered] : does.length ? does : [quiet(p, move)]);
  const stronger = () => {
    const good = quieter(purpose(p, r.best.pv[0], prev)),
      net = outcome(p, r.best.pv, 6).net;
    const extra =
      r.best.mate && r.best.mate > 0
        ? r.best.mate === 1
          ? ""
          : "force{s} mate in " + r.best.mate
        : // Taking back wins nothing new.
          net >= 1 && !/^(win|come|take\{s\} back|trade)/.test(good.join())
          ? "win{s} " + points(net) + " by force"
          : "";
    const all = [extra, ...good].filter(Boolean).slice(0, 2);
    // The move is the subject here: "Qxg7 wins a pawn".
    return sentence(
      best[0] +
        " " +
        // Saying the same of both moves would explain nothing.
        (all.length && all[0] === does[0]
          ? "was more accurate"
          : all.length
            ? reasons(
                all
                  .map((x) =>
                    // "O-O castles" would say it twice.
                    x === "castle{s}" ? "bring{s} the king to safety" : x,
                  )
                  .map((x) => say(x, { ...me.tone, s: true })),
              )
            : r.b < 0.295
              ? "holds out longer"
              : keeps(r.b, me)),
    );
  };
  if (mate === 1) {
    const q = after(p, move);
    const helpers = [
      ...new Set(
        [...q.board[side]]
          .filter(
            (s) => s !== at(move.slice(2, 4)) && q.board.getRole(s) !== "king",
          )
          .filter((s) =>
            attacks(q.board.get(s)!, s, q.board.occupied).intersects(
              attacks(
                { role: "king", color: other(side) },
                q.board.kingOf(other(side))!,
                q.board.occupied,
              ).with(at(move.slice(2, 4))),
            ),
          )
          .map((s) => q.board.getRole(s)!),
      ),
    ].slice(0, 2);
    return {
      why:
        "Checkmate." +
        (helpers.length
          ? " The " +
            list(helpers) +
            (helpers.length > 1 ? " cover" : " covers") +
            " the way out."
          : ""),
    };
  }
  if (r.forced) {
    out.push("The only legal move");
    if (mate && mate < 0)
      out.push(upper(foe.low) + " still " + foe.have + " mate in " + -mate);
  } else if (r.label === "Book") {
    if (opening) out.push("This is the " + opening);
    out.push(note || idea);
  } else if (r.label === "Brilliant") {
    const taken = sans(p, r.acceptance || r.actual.pv),
      end = outcome(p, r.acceptance || r.actual.pv),
      on = given(r),
      q = after(p, move);
    // The piece that moved, or one that stays where it can be taken. An older
    // review may not know which.
    out.push(
      on === move.slice(2, 4)
        ? act(["sacrifice{s} {my} " + role])
        : on && q.board.getColor(at(on)) === side
          ? act(["leave{s} {my} " + piece(q, at(on)) + " to be taken"])
          : idea,
    );
    if (taken[2])
      out.push(
        "After " +
          taken[1] +
          ", " +
          taken[2] +
          (taken[2].endsWith("#")
            ? " is checkmate"
            : (mate && mate > 0) || end.mate
              ? " forces mate"
              : end.net >= 1
                ? " wins back more"
                : " " + keeps(r.a, me)),
      );
  } else if (r.label === "Great") {
    if (offered || does.length) out.push(idea);
    // The second best move may keep the same standing, only not as well.
    out.push(
      level(r.b - r.gap) < level(r.a)
        ? "It’s the only move that " + keeps(r.a, me)
        : "No other move comes close",
    );
  } else if (mate && mate > 0) {
    out.push("This forces mate in " + mate);
  } else if (
    r.loss <= 0.05 &&
    !error &&
    !(mate && mate < 0 && !(r.best.mate && r.best.mate < 0))
  ) {
    out.push(
      r.a < 0.16 && !does.length && !offered
        ? "Nothing saves the game, but this holds out longest"
        : idea,
    );
    if (r.threat)
      out.push(
        "It also sets a trap: " +
          sans(after(p, move), r.threat.pv)[0] +
          (r.threat.mate ? " runs into mate" : " would be a mistake"),
      );
  } else {
    if (missed)
      out.push(
        (you === undefined ? "This misses mate" : me.act + " had mate") +
          (missed === 1
            ? " on the spot with "
            : " in " + missed + ", starting with ") +
          best[0],
      );
    else if (r.label === "Miss")
      out.push(
        you === undefined
          ? foe.low + " had just slipped, and this lets it go"
          : side === you
            ? "They’d just slipped, and this lets them off the hook"
            : "You’d just slipped, and they miss it",
      );
    const trouble = problem(p, r, me, foe);
    // The same loss is not said twice.
    if (!(out.length && /^(You|They|This) miss/.test(trouble)))
      out.push(trouble);
    const turn = drift(r.b, r.a, me, foe);
    if (
      turn &&
      !/mate/.test(out.join()) &&
      (!turn.includes("still") || /Mistake|Blunder/.test(r.label))
    )
      out.push(turn);
  }
  const said = out.filter(Boolean).slice(0, 2);
  if (!said.length)
    said.push(
      r.label === "Book"
        ? "A known move"
        : error
          ? "There was a much better move"
          : "Not quite the most accurate",
    );
  return {
    why: said.map(sentence).join(" "),
    better:
      r.best.pv[0] === move || (r.loss <= 0.02 && !missed) || r.label === "Book"
        ? undefined
        : stronger(),
  };
}
