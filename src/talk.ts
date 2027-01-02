// The coach in a review. It says what a move was after, what the board says
// about it, what the threats are, how the game goes on from there and what to
// remember. Every claim is checked on the board or follows an engine line.
//
// Rules it keeps to, because a coach that is wrong once is not believed again:
// material is counted when the captures are over, a reason has to be missing
// from the other line to explain a difference, a word about who stands better
// always says who, and a move nobody played is told in the conditional.
//
// A move that belongs to a line is written as [[a1|Qxd5]]: the second move of
// the line that was played. The screen makes it a button that shows the
// position. plain() gives the text without the marks.
import type { Chess } from "chessops/chess";
import type { Color, Role, Square } from "chessops/types";
import { attacks } from "chessops/attacks";
import { makeSquare } from "chessops/util";
import {
  THEY,
  YOU,
  color,
  exchange,
  list,
  loose,
  material,
  purpose,
  quiet,
  reasons,
  say,
  upper,
  worth,
  type Party,
} from "./explain";
import { legal, play, sans } from "./game";
import { ep, given, type Row } from "./review";
import {
  after,
  ahead,
  asleep,
  at,
  attackers,
  backRank,
  bag,
  boxed,
  calm,
  count,
  doubled,
  exposed,
  isolated,
  mayCastle,
  needed,
  other,
  outpost,
  passed,
  pins,
  raid,
  rankOf,
  reachOf,
  stuck,
  swapped,
  threatOf,
  trapped,
  tucked,
  weak,
  type Swap,
  type Threat,
} from "./sense";
import { again, habits } from "./habits";
import { squareNote } from "./squares";
import { limits, PLENTY, TROUBLE } from "./pace";
import { cause, trick } from "./weakness";

export type Talk = {
  /** What there is to say about the move. */
  why: string;
  /** The engine's move and where it leads, when it is a different one. */
  better?: string;
  /** What to do next time, for a student who slipped. */
  tip?: string;
  /** The heart of a slip as a clause: "Nxd5 simply takes your knight". */
  point?: string;
  /** What to aim for where the known moves end. */
  plan?: string;
  /** The same story in the order a coach shows it on a board. */
  told: Told[];
};
/** One thing a coach shows: what a move was for, or what came of it. */
export type Told = { part: "idea" | "catch"; text: string };
export type Scene = {
  /** The position before the move. */
  p: Chess;
  r: Row;
  /** The move before this one, as written. */
  prev?: string;
  /** The side of the student. */
  you?: Color;
  /** The name of the opening, on the move that reaches it. */
  opening?: string;
  /** What the lessons say about this opening move. */
  note?: string;
  /** A plan for the time after the known moves, on the last of them. */
  plan?: string;
  /** The whole game, to know what came before and what came of it. */
  rows?: Row[];
  /** The first move the two played themselves, in a game taken up later. */
  from?: number;
  history?: Chess[];
  /**
   * "short" leaves out what became of the game, for a move tried in an
   * exercise. "board" has no engine line behind it, as in an opening lesson.
   */
  mode?: "short" | "board";
  /** Seconds the move took, seconds left before it, and the time control. */
  clock?: { spent: number; before: number; base: number; plus: number };
};
/** The lines a move can belong to. */
export type Source = "a" | "b" | "k" | "t";
const MARK = /\[\[([abkt])(\d+)\|([^\]]+)\]\]/g;
const MOVE = /\[\[[abkt]\d+\|/;
export const plain = (text: string) => text.replace(MARK, "$3");
/** What speaks for the better move, where a title has named it already. */
export function because(better: string) {
  const rest = better.replace(
    /^\[\[b0\|[^\]]+\]\] was (the move|stronger|better)[:.] /,
    "",
  );
  return rest === better ? better : sentence(rest);
}
export type Bit = { text: string; of?: Source; n?: number };
/** The text in pieces, with the moves of a line on their own. */
export function bits(text: string): Bit[] {
  const out: Bit[] = [];
  let from = 0;
  for (const m of text.matchAll(MARK)) {
    if (m.index > from) out.push({ text: text.slice(from, m.index) });
    out.push({ text: m[3], of: m[1] as Source, n: +m[2] });
    from = m.index + m[0].length;
  }
  if (from < text.length) out.push({ text: text.slice(from) });
  return out;
}
/** The moves behind a mark. */
export const lineOf = (r: Row, of: Source) =>
  of === "a"
    ? r.actual.pv
    : of === "b"
      ? r.best.pv
      : of === "k"
        ? r.acceptance || r.actual.pv
        : [r.actual.pv[0], ...(r.threat?.pv || [])];

const sentence = (s: string) => {
  const clean = s.replace(/\s+/g, " ").trim();
  return (
    // Pawn moves start with a file letter and must stay lower case.
    (/^(\[\[|[a-h](x[a-h])?[1-8])/.test(clean) ? clean : upper(clean)) +
    (/[.!?]$/.test(clean) ? "" : ".")
  );
};
const a = (role: Role) => "a " + role;
/** "win{s} {op} rook" as "winning {op} rook". */
const doing = (phrase: string) =>
  phrase.replace(/^(\w+)(\{e?s\})?/, (_, verb: string) =>
    /^(win|put|shut|get|step|pin|stop)$/.test(verb)
      ? verb + verb.at(-1) + "ing"
      : verb.replace(/e$/, "") + "ing",
  );
const wrong = /Inaccuracy|Mistake|Miss|Blunder/;
/** What comes before a word about space or the center. */
const loud =
  /^(deliver|win|fork|pin|attack|give|get|save|defend|break|ease|stop|take\{s\} (back|en|\{op\}|a pawn)|trade|offer|uncover|shut|promote|push|come|step|block|send)/;
/** A capture. Whoever hears about a move hears first that it took something. */
const takes = /^(win|get|take\{s\} (back|en|\{op\}|a pawn)|trade|come)/;
/** A reply that hurts by itself, not one that only moves out of the way. */
const sharp =
  /^(deliver|win|get|fork|pin|attack|uncover|promote|take\{s\} (\{op\}|a pawn))/;
/** Things that concern a pawn, next to something bigger. */
const small = /pawns?( on [a-h][1-8])?$/;

type End = {
  q: Chess;
  /** What the mover is up by then, and how many moves it took. */
  net: number;
  n: number;
  swap: Swap;
};
/**
 * The last quiet position of a line, when all captures are over, or the first
 * one from a move on.
 */
function settle(p: Chess, pv: string[], limit = 8, first = 0): End {
  const q = p.clone(),
    side = p.turn,
    start = material(p, side);
  let end: End = { q: p, net: 0, n: 0, swap: { got: [], gave: [], net: 0 } };
  for (const [i, m] of pv.slice(0, limit).entries()) {
    try {
      play(q, m);
    } catch {
      break;
    }
    if (q.isCheckmate()) break;
    if (!calm(q) || (pv[i + 1] && at(pv[i + 1], true) === at(m, true)))
      // Somebody takes back next, so nothing can be counted yet.
      continue;
    end = {
      q: q.clone(),
      net: material(q, side) - start,
      n: i + 1,
      swap: swapped(p, q, side),
    };
    if (first && i + 1 >= first) break;
  }
  return end;
}
/**
 * Winning, better, level, worse or losing, as a number from 4 to 0. Two
 * players of the same strength see nothing in the middle fifth.
 */
const level = (x: number) =>
  x >= 0.72 ? 4 : x >= 0.56 ? 3 : x > 0.44 ? 2 : x > 0.28 ? 1 : 0;
const stands = ["losing", "worse", "level", "better", "winning"] as const;
const turned = (b: Chess, c: Color) => {
  if (b.turn === c) return b;
  const n = b.clone();
  n.turn = c;
  n.epSquare = undefined;
  return n;
};

/** The played line goes on with the best answer of the next search. */
export function joined(s: Pick<Scene, "r" | "rows">): Row {
  const { r, rows } = s,
    next = rows?.[r.i + 1],
    [move, reply] = r.actual.pv,
    best = next && next.i === r.i + 1 ? next.best?.pv : undefined;
  return !best?.length ||
    !reply ||
    best[0] === reply ||
    r.actual.mate ||
    next!.best.mate
    ? r
    : { ...r, actual: { ...r.actual, pv: [move, ...best] } };
}
export function talk(s: Scene): Talk {
  const { p, prev } = s,
    r = joined(s),
    side = p.turn,
    enemy = other(side),
    you = s.you,
    me = you === undefined ? color(side) : side === you ? YOU : THEY,
    foe = you === undefined ? color(enemy) : side === you ? THEY : YOU,
    mine = side === you,
    move = r.actual.pv[0],
    q = after(p, move),
    role = p.board.getRole(at(move))!,
    to = at(move, true),
    taken = p.board.getRole(to),
    rows = s.rows || [],
    played = sans(p, r.actual.pv),
    best = sans(p, r.best.pv),
    error = /Mistake|Miss|Blunder/.test(r.label),
    // An opening lesson has moves, but nobody has counted them out.
    known = s.mode !== "board";
  const lines = {
    a: played,
    b: best,
    k: r.acceptance ? sans(p, r.acceptance) : played,
    t: r.threat ? [played[0], ...sans(q, r.threat.pv)] : [],
  };
  const mv = (of: Source, n: number) =>
      "[[" + of + n + "|" + lines[of][n] + "]]",
    run = (of: Source, from: number, end: number) =>
      lines[of]
        .slice(from, end)
        .map((_, i) => mv(of, from + i))
        .join(" ");
  /** The same thing in other words, by the number of the move. */
  const vary = <T>(options: T[]) => options[(r.i >> 1) % options.length];
  const against = (x: Party) => (x === me ? foe : me),
    verb = (x: Party, phrase: string) =>
      say(phrase, { ...x.tone, my: x.pos, op: against(x).pos }),
    does = (x: Party, phrase: string) => x.low + " " + verb(x, phrase),
    /** "wins their rook", said of a move. */
    it = (x: Party, phrase: string) =>
      phrase === "castle{s}"
        ? "brings " + x.pos + " king to safety"
        : say(phrase, { s: true, my: x.pos, op: against(x).pos }),
    /** "winning their rook", for what follows a move in the same sentence. */
    ing = (x: Party, phrase: string) =>
      phrase === "castle{s}"
        ? "bringing " + x.pos + " king to safety"
        : /^take\{s\} back/.test(phrase)
          ? "taking back"
          : say(doing(phrase), { ...x.tone, my: x.pos, op: against(x).pos }),
    /** "to take the open file" */
    aim = (x: Party, phrase: string) =>
      phrase === "castle{s}"
        ? "to bring " + x.pos + " king to safety"
        : "to " + say(phrase, { s: false, my: x.pos, op: against(x).pos }),
    act = (x: string[]) =>
      me.act +
      " " +
      reasons(x.map((y) => say(y, { ...me.tone, my: me.pos, op: foe.pos })));
  const named = (b: Chess, sq: Square, x?: Party, square = true) =>
    (x ? x.pos + " " : "the ") +
    (b.board.getRole(sq) === "pawn"
      ? makeSquare(sq) + " pawn"
      : b.board.getRole(sq) + (square ? " on " + makeSquare(sq) : ""));
  /** "queen and rook", or "both rooks" with the word of the side before it. */
  const pair = (x: Party, roles: Role[]) => {
    const two = [...roles].sort((c, d) => worth[d] - worth[c]).slice(0, 2);
    return two[0] === two[1]
      ? "both " + x.pos + " " + two[0] + "s"
      : x.pos + " " + list(two);
  };
  const partyOf = (c: Color) => (c === side ? me : foe);
  const was = (x: Party) => x.low + (x.tone.s ? " was" : " were"),
    has = (x: Party) => (x.tone.s ? x.low + " has" : x.low + "’ve"),
    would = (x: Party) => (x.tone.s ? x.low + " would" : x.low + "’d");

  // ---- What changed hands. ----
  /** What the last captures of the other side cost, when this is the answer. */
  const owed = (b: Chess) => {
    const now = material(p, side);
    // Who is ahead gets nothing back, and who is behind does.
    if (b !== p) return Math.max(0, -material(b, b.turn));
    if (now >= 1) return 0;
    if (now <= -1) return -now;
    return s.history
      ? Math.max(
          0,
          // On turns of the same side, never in the middle of an exchange.
          ...[2, 4].map((n) => {
            const then = s.history![r.i - n];
            return then ? material(then, side) - now : 0;
          }),
        )
      : 0;
  };
  /** "win{s} a rook", "lose{s} a pawn", "get{s} a rook for a bishop". */
  const deal = ({ got, gave, net }: Swap, b?: Chess) =>
    !got.length && !gave.length
      ? ""
      : b && net >= 1 && owed(b) >= net - 1 && owed(b) >= 1
        ? // What was just lost is not a prize.
          "get{s} back " + bag(got) + (gave.length ? " for " + bag(gave) : "")
        : !gave.length
          ? "win{s} " + bag(got)
          : !got.length
            ? "lose{s} " + bag(gave)
            : net >= 1
              ? "win{s} " + bag(got) + " for " + bag(gave)
              : net >= 0
                ? "get{s} " + bag(got) + " for " + bag(gave)
                : "give{s} up " + bag(gave) + " for " + bag(got);
  /** "you’ve won a rook" */
  const dealt = (x: Party, d: Swap, b?: Chess) =>
    has(x) +
    " " +
    deal(d, b)
      .replace("win{s}", "won")
      .replace("lose{s}", "lost")
      .replace("get{s}", "got")
      .replace("give{s}", "given");
  /** "you’re a pawn up", "you have the exchange for a pawn" */
  const lead = (x: Party, up: string, tense: "now" | "then" = "now") =>
    / for /.test(up)
      ? tense === "then"
        ? would(x) + " have " + up
        : x.low + " " + x.have + " " + up
      : (tense === "then" ? would(x) + " be " : x.be + " ") + up + " up";

  /**
   * Phrases that hold for the whole line and not only for its first capture:
   * a rook that costs a queen two moves later is not won.
   */
  /** The most the side to move can take at once. */
  const best1 = (b: Chess) =>
    b.isEnd() ? 0 : Math.max(0, ...loose(b, other(b.turn)).map((x) => x.gain));
  const honest = (b: Chess, line: string[], phrases: string[]) => {
    if (!known || !phrases.some((x) => /^(win|come|trade)/.test(x)))
      return phrases;
    const soon = settle(b, line, 6, 1),
      late = settle(b, line, 10),
      end = late.n && late.net < soon.net ? late : soon,
      from = b.board.getRole(at(line[0], true)),
      simply = "take{s} " + (from === "pawn" ? "a pawn" : "{op} " + from),
      even =
        from === "pawn" && b.board.getRole(at(line[0])) === "pawn"
          ? "trade{s} pawns"
          : simply,
      // Where nothing comes to rest, the last position of the line counts.
      last = after(b, ...line),
      open =
        !soon.n && line.length > 2
          ? material(last, b.turn) -
            material(b, b.turn) +
            (last.turn === b.turn ? 0 : -best1(last))
          : 0;
    return phrases.map((x) => {
      if (/^trade/.test(x)) {
        // Nobody takes back, so it is no trade.
        if (line[1] && at(line[1], true) !== at(line[0], true) && !soon.n)
          return simply;
        if (!soon.n) return x;
        // More falls in this trade than the first two pieces.
        if (end.net >= 1) return deal(end.swap, b);
        return / for /.test(x) && !/(bishop|knight).*(bishop|knight)/.test(x)
          ? simply
          : x;
      }
      // The line breaks off here, so the board has to say who takes back.
      if (
        /^(win|come)/.test(x) &&
        !soon.n &&
        from &&
        (line.length > 2
          ? open < 1
          : exchange(after(b, line[0]), at(line[0], true)) >= 1)
      )
        return even;
      if (!/^(win|come)/.test(x) || !soon.n) return x;
      if (end.net < 1) return even;
      // The same count, but by what is really left at the end.
      return (end.n > 1 && end.swap.gave.length && end.swap.got.length) ||
        /^come/.test(x) ||
        owed(b) >= 1
        ? deal(end.swap, b)
        : x;
    });
  };
  /** What a move does to pins: a new one for them, or one of its own gone. */
  const pinning = (b: Chess, line: string[]) => {
    const c = b.turn,
      n = after(b, line[0]);
    if (n.isEnd()) return [];
    const old = new Set(pins(b, other(c)).map((x) => x.s + x.to)),
      still = new Set(pins(n, c).map((x) => x.s));
    const pin = pins(n, other(c))
        .sort((x) => (x.by === at(line[0], true) ? -1 : 1))
        .find(
          (x) =>
            !old.has(x.s + x.to) &&
            !(line[1] && at(line[1], true) === x.by) &&
            exchange(n, x.by) <= 0,
        ),
      free = pins(b, c).find(
        (x) =>
          !still.has(x.s) &&
          x.s !== at(line[0]) &&
          n.board.getColor(x.s) === c &&
          !b.isCheck(),
      );
    return [
      pin
        ? "pin{s} {op} " +
          pin.role +
          " on " +
          makeSquare(pin.s) +
          " to {op} " +
          pin.to
        : "",
      free ? "break{s} the pin on {my} " + free.role : "",
    ].filter(Boolean);
  };
  const what = (b: Chess, line: string[], last?: string) => {
    const end = known && line.length > 2 ? settle(b, line, 8) : undefined,
      // Nobody takes a piece that cannot be taken.
      sure = !!end?.n && end.n > 1 && end.net >= 0 && !!line[1],
      said = honest(b, line, purpose(b, line[0], last, true, sure)).filter(
        (x) =>
          !/room for \{my\} bishop/.test(x) ||
          !line.some(
            (m, i) =>
              i > 0 &&
              i % 2 === 0 &&
              m.slice(2, 4) === line[0].slice(0, 2) &&
              after(b, ...line.slice(0, i)).board.getRole(at(m)) !== "bishop",
          ),
      ),
      extra = pinning(b, line),
      pinned = extra.find((x) => x.startsWith("pin"));
    // "Attacks their knight on c6" is less than "pins their knight on c6".
    const held = pins(b, other(b.turn)).map(
        (x) => x.role + " on " + makeSquare(x.s),
      ),
      list = said.map((x) =>
        held.some((y) => x === "attack{s} {op} " + y)
          ? x.replace("{op} ", "{op} pinned ")
          : x,
      );
    const swapped0 =
      b.board.get(at(line[0], true)) &&
      (line[1]
        ? at(line[1], true) === at(line[0], true)
        : exchange(after(b, line[0]), at(line[0], true)) >=
          worth[b.board.getRole(at(line[0]))!]);
    const rest = pinned
        ? list.filter(
            (x) =>
              !(
                /^attack/.test(x) &&
                x.includes(pinned.split(" to ")[0].slice(7))
              ),
          )
        : list,
      first = rest.filter((x) => takes.test(x) || /^(deliver|fork)/.test(x));
    return [...first, ...extra, ...rest.filter((x) => !first.includes(x))]
      .filter((x) => !(swapped0 && /^(attack|fork|uncover)/.test(x)))
      .slice(0, 3);
  };

  /** What was said before in other words is left out. */
  const once = (parts: string[]) => {
    const known = new Set<string>();
    let counted = false;
    return parts.filter((x, i) => {
      if (!x || parts.indexOf(x) < i) return false;
      const text = plain(x),
        facts =
          text.match(
            /(queen|rook|bishop|knight|king) on [a-h][1-8]|[a-h][1-8] pawn|both (your|their) \w+/g,
          ) || [],
        sum =
          (/\b(up|down|ahead)\b/.test(text) &&
            !/\b(set|step|keep) up/.test(text)) ||
          /\b(have|has) [^.]* for (a|one|two|three) /.test(text),
        // "You win a bishop. … After Rxd1 bxc4 you’ve won a bishop."
        won = /’(?:ve|s) won (an? \w+|two \w+)$/.exec(text)?.[1];
      const again =
        (i > 0 &&
          facts.length > 0 &&
          facts.every((f) => known.has(f)) &&
          /looks at|guards|pressure|^the next threat|attack|trade/.test(text) &&
          !MOVE.test(x)) ||
        (i > 0 && !!won && plain(parts[0] || "").includes(" " + won)) ||
        (counted && sum && !/ but |turns/.test(text));
      facts.forEach((f) => known.add(f));
      counted ||= sum;
      return !again;
    });
  };
  /** Strongest first, and small things only when there is nothing bigger. */
  const tell = (phrases: string[], most = 2) => {
    const big = phrases.filter((x) => loud.test(x)),
      main = (big.length ? big : phrases).filter(
        (x) =>
          takes.test(x) ||
          !(small.test(x) && big.some((y) => y !== x && !small.test(y))),
      );
    return main.slice(0, most);
  };
  /** Where a piece is heading, when it moves on by its own choice. */
  const heading = (pv: string[], from: Square) => {
    const [, m1, m2] = pv;
    return m1 &&
      m2 &&
      at(m2) === from &&
      at(m2, true) !== at(pv[0]) &&
      at(m1, true) !== from &&
      !(pv[3] && at(pv[3], true) === at(m2, true)) &&
      !legal(p).includes(pv[0].slice(0, 2) + m2.slice(2, 4)) &&
      !purpose(after(p, pv[0]), m1, undefined, true).some((x) =>
        /^(attack|fork|win|give|uncover)/.test(x),
      )
      ? makeSquare(at(m2, true))
      : "";
  };
  /**
   * What a piece looks at from its new square and did not see before: enemy
   * pieces, guarded or not, and own ones that need a guard.
   */
  function gaze(b0: Chess, m: string, x: Party) {
    const b = after(b0, m),
      c = b0.turn,
      z = at(m, true),
      piece = b.board.get(z)!;
    if (piece.role === "pawn" || piece.role === "king" || b.isEnd()) return "";
    const fresh = attacks(piece, z, b.board.occupied)
        .diff(attacks(piece, at(m), b0.board.occupied))
        .without(at(m)),
      top = (list: Square[]) =>
        list
          .filter((y) => b.board.getRole(y) !== "king")
          .sort(
            (d, e) => worth[b.board.getRole(e)!] - worth[b.board.getRole(d)!],
          )[0];
    const guards = (y: Square, d: Color) =>
        b.kingAttackers(y, d, b.board.occupied).size(),
      foes = [...fresh.intersect(b.board[other(c)])],
      // A guarded piece is nothing to look at, unless there are more of us.
      hit = top(foes.filter((y) => weak(b, y))),
      press =
        hit === undefined
          ? top(
              foes.filter(
                (y) =>
                  guards(y, c) >= 2 &&
                  guards(y, c) >= guards(y, other(c)) &&
                  b.board.getRole(y) !== "pawn",
              ),
            )
          : undefined,
      held = top(
        [...fresh.intersect(b.board[c])].filter((y) => needed(b, z, y)),
      ),
      room =
        reachOf(b, z) - reachOf(b0, at(m)) >= 5 && reachOf(b, z) >= 7
          ? "has a lot more room"
          : "";
    return reasons(
      [
        hit === undefined ? "" : "looks at " + named(b, hit, against(x)),
        press === undefined
          ? ""
          : "puts more pressure on " + named(b, press, against(x)),
        held === undefined ? "" : "guards " + named(b, held, x),
        room,
      ]
        .filter(Boolean)
        .slice(0, 2),
    );
  }
  /** What a move does when it attacks, guards and develops nothing. */
  function simply(b: Chess, pv: string[], x: Party, lone = false) {
    const m = pv[0],
      from = at(m),
      s = at(m, true),
      r0 = b.board.getRole(from)!,
      c = b.turn,
      my = x.pos + " " + r0,
      mid = [27, 28, 35, 36].includes(s),
      back = rankOf(s, c) < rankOf(from, c),
      next =
        known &&
        r0 !== "pawn" &&
        r0 !== "king" &&
        // Taking back there one day is no way to go.
        (lone || !pv[2] || !b.board.get(at(pv[2], true)))
          ? heading(pv, s)
          : "",
      late = b.board.queen.isEmpty() || b.fullmoves > 30;
    const view = next || r0 === "pawn" ? "" : gaze(b, m, x);
    if (view && lone) return ": from " + m.slice(2, 4) + " it " + view;
    if (next)
      return lone
        ? b.board.getColor(at(pv[2], true)) === other(c)
          ? ": the " +
            r0 +
            " goes after " +
            named(b, at(pv[2], true), against(x))
          : ": the " + r0 + " is on its way to " + next
        : x.act +
            " " +
            say("bring{s} " + my + " to " + m.slice(2, 4), x.tone) +
            ", on the way to " +
            next;
    const phrase =
      r0 === "pawn"
        ? late
          ? "move{s} " + x.pos + " " + m[0] + "-pawn up"
          : quiet(b, m)
        : r0 === "rook"
          ? m[0] === m[2]
            ? "move{s} " + my + " along the " + m[2] + "-file"
            : "put{s} " + my + " on the " + m[2] + "-file"
          : r0 === "king"
            ? "move{s} " + my + " to " + m.slice(2, 4)
            : back
              ? "bring{s} " + my + " back to " + m.slice(2, 4)
              : "bring{s} " +
                my +
                " to " +
                m.slice(2, 4) +
                (mid && !view ? ", right in the middle of the board" : "");
    return lone
      ? // Where a piece went is on the board already.
        mid && r0 !== "pawn" && r0 !== "rook"
        ? ": it " + it(x, phrase)
        : ""
      : x.act +
          " " +
          say(phrase, { ...x.tone, my: x.pos }) +
          (view ? ", where it " + view : "");
  }
  const deeds = what(p, r.actual.pv, prev),
    main = tell(
      p.fullmoves <= 12 && deeds.length === 1 && /^cover/.test(deeds[0])
        ? []
        : deeds,
    );
  const tellIt = (x: string[]) =>
    x.length
      ? act(x)
      : // What such a pawn keeps away is the whole story, see squareNote().
        deeds.length && p.fullmoves <= 12
        ? ""
        : simply(p, r.actual.pv, me);

  // What a threat is, said of the side that makes it.
  const threatens = (t: Threat, b: Chess, x: Party) => {
    const y = against(x);
    return t.kind === "mate"
      ? t.san + (/#/.test(t.san) ? "" : " mate")
      : t.kind === "fork"
        ? t.san + ", a fork of " + pair(y, t.roles)
        : t.san +
          ", winning " +
          // The move names the square.
          (b.board.getRole(t.squares[0]) === "pawn"
            ? "a pawn"
            : named(b, t.squares[0], y, false));
  };

  // ---- The state of the game, and the reasons for it. ----
  function edge(b: Chess, x: Color): string[] {
    const y = other(x),
      px = partyOf(x),
      py = partyOf(y),
      out: string[] = [],
      up = ahead(b, x),
      even = material(b, x) === 0,
      early = b.fullmoves <= 16;
    if (up) out.push(lead(px, up));
    const far = passed(b, x).find((z) => rankOf(z, x) >= 4);
    if (far !== undefined && rankOf(far, x) >= 5)
      out.push(
        px.pos +
          " pawn on " +
          makeSquare(far) +
          " is " +
          (rankOf(far, x) === 6 ? "one step" : "two steps") +
          " from promoting",
      );
    if (exposed(b, y)) out.push(py.pos + " king has little cover left");
    else if (stuck(b, y) && b.fullmoves <= 25)
      out.push(py.pos + " king is stuck in the middle");
    const late = asleep(b, y).length - asleep(b, x).length;
    if (early && late >= 2)
      out.push(
        py.low +
          " still " +
          py.have +
          " " +
          count(asleep(b, y).length) +
          " pieces at home",
      );
    for (const z of b.board.pieces(x, "rook"))
      if (
        rankOf(z, x) === 6 &&
        rankOf(b.board.kingOf(y)!, x) === 7 &&
        out.length < 3
      ) {
        out.push(px.pos + " rook sits on the seventh rank");
        break;
      }
    for (const z of b.board.pieces(x, "knight"))
      if (outpost(b, z, x)) {
        out.push(
          "no pawn can chase " + px.pos + " knight from " + makeSquare(z),
        );
        break;
      }
    if (far !== undefined && rankOf(far, x) === 4)
      out.push(
        px.pos + " passed pawn on " + makeSquare(far) + " is on its way",
      );
    const pinned = pins(b, y)[0];
    if (pinned)
      out.push(named(b, pinned.s, py) + " is pinned to the " + pinned.to);
    const twins = doubled(b, y).filter((f) => !doubled(b, x).includes(f));
    if (twins.length && !doubled(b, x).length)
      out.push(py.pos + " " + twins[0] + "-pawns are doubled");
    if (
      even &&
      b.board.pieces(x, "bishop").size() === 2 &&
      b.board.pieces(y, "bishop").size() < 2 &&
      b.board.pieces(x, "knight").size() < b.board.pieces(y, "knight").size() &&
      !early
    )
      out.push(px.low + " " + px.have + " both bishops");
    return out;
  }
  /** "You’re better: you’re a pawn up and their king is stuck in the middle." */
  function state(b: Chess, x: number, later = false) {
    // In the middle of a trade there is nothing to count yet.
    if (!calm(b)) return "";
    const l = level(x);
    if (l === 2)
      return !ahead(b, side) && !ahead(b, enemy)
        ? "it’s still an even game"
        : "";
    const up = l > 2 ? side : enemy,
      down = ahead(b, other(up)),
      // The material is counted once.
      told = out.some((x) => /\b(up|ahead)\b/.test(plain(x))),
      sum = ahead(b, up) && lead(partyOf(up), ahead(b, up)),
      why = edge(b, up)
        .filter((x) => !(told && x === sum) && (!later || x === sum))
        .slice(0, 2);
    return why.length
      ? partyOf(up).be +
          (l === 4 || l === 0 ? " winning" : " better") +
          " here" +
          (down && !/ for /.test(down) ? ", even " + down + " down" : "") +
          ": " +
          // What still has to be taken back is not on the board yet.
          (b !== q && why.includes(sum) ? "once the captures are over " : "") +
          list(why)
      : "";
  }

  /** "you’d have won a rook" */
  const wouldHave = (d: Swap) =>
    would(me) +
    " have " +
    deal(d, p)
      .replace("win{s}", "won")
      .replace("lose{s}", "lost")
      .replace("get{s}", "got")
      .replace("give{s}", "given");

  // ---- What goes wrong. ----
  /** A line can break off in the middle of a trade. Then the board counts. */
  function prizeOf(pv: string[], end: End) {
    const s1 = at(pv[0], true);
    return end.n ? end.net : p.board.get(s1) ? exchange(p, s1) : 0;
  }
  const done = settle(p, r.actual.pv),
    hoped = settle(p, r.best.pv),
    /** What the played move costs, as far as both lines can be counted. */
    lost =
      done.n && hoped.n
        ? hoped.net - done.net
        : prizeOf(r.best.pv, hoped) - prizeOf(r.actual.pv, done);
  /** Whether the answer to the played move is there after the best one too. */
  /** The same answer comes in the better line too, a move later. */
  const later = (reply?: string) => !!reply && r.best.pv[3] === reply;
  const anyway = (reply?: string) => {
    if (!reply || r.best.pv[0] === move) return false;
    if (r.best.pv[1] === reply) return true;
    const b = after(p, r.best.pv[0]),
      sq = at(reply, true);
    return (
      !!p.board.get(sq) &&
      b.board.getColor(sq) === side &&
      legal(b).includes(reply) &&
      exchange(b, sq) >= Math.max(1, exchange(q, sq))
    );
  };
  /** A capture that costs more than it takes. */
  const sham = (k: number) => {
    const b = after(p, ...r.actual.pv.slice(0, k)),
      z = at(r.actual.pv[k], true),
      prize = b.board.getRole(z);
    return !!prize && exchange(after(b, r.actual.pv[k]), z) - worth[prize] >= 1;
  };
  /** "that leaves you a knight down", when it says more than the capture. */
  const bill = (told: string) => {
    if (!done.n || done.net > -1) return "";
    const down = ahead(done.q, enemy),
      { got, gave } = done.swap;
    if (got.length && gave.length)
      return "in the end " + me.low + " " + verb(me, deal(done.swap));
    const minor = (x: string) => x.replace(/knight|bishop/, "piece");
    return down && !/ for | and /.test(down) && minor(down) !== minor(told)
      ? "that leaves " + me.obj + " " + minor(down) + " down"
      : "";
  };
  /** What the best move would have won, as "win a rook for a bishop". */
  const prize = () => {
    const { got, gave, net } = hoped.swap;
    return !got.length
      ? "win " + (hoped.net >= 1.5 ? "material" : "a pawn")
      : net >= 1 && gave.length
        ? say(deal(hoped.swap, p), { s: false, my: "", op: "" })
        : say(deal({ got, gave: [], net }, p), { s: false, my: "", op: "" });
  };
  /** The line up to the move that settles it, "Bxa8 Rxa8 dxe5". */
  const until = (pv: string[], end: End, most = 6) => {
    const first = [...pv.keys()].find((i) => {
      const x = settle(p, pv, 8, i + 1);
      return x.n && Math.abs(x.net - end.net) < 0.5 && x.n >= i + 1;
    });
    const n = first === undefined ? end.n : settle(p, pv, 8, first + 1).n;
    return n <= most ? n : 0;
  };
  /** The story of a slip in one or two clauses. */
  let vague = false;
  function trouble(): string[] {
    const pv = r.actual.pv,
      reply = pv[1],
      mate = r.actual.mate,
      old = threatOf(p, enemy);
    if (mate && mate < 0) {
      const n = -mate,
        seen = reply && old?.kind === "mate" && old.uci === reply;
      if (r.best.mate && r.best.mate < 0)
        return [
          "mate can’t be stopped any more" +
            (reply ? ". The quickest way is " + mv("a", 1) : ""),
        ];
      if (seen)
        return [
          was(foe) +
            " already threatening " +
            mv("a", 1) +
            ", and this does nothing about it",
        ];
      if (n === 1 && reply)
        return ["this lets in " + mv("a", 1) + ", and the game is over"];
      const then = reply && n > 3 ? after(q, reply) : undefined,
        idea = then && !then.isCheck() ? threatOf(then, enemy) : undefined;
      const whole =
        n <= 3 && played.length >= 2 * n && /#/.test(played[2 * n - 1]);
      return [
        "this runs into mate in " +
          count(n) +
          (whole
            ? ": " + run("a", 1, 2 * n)
            : reply
              ? ", starting with " +
                mv("a", 1) +
                (idea?.kind === "mate" ? ", and the threat is " + idea.san : "")
              : ""),
      ];
    }
    if (!reply) return [];
    const target = at(reply, true),
      victim = q.board.get(target),
      banked = taken ? worth[taken] : 0,
      gain = victim?.color === side ? exchange(q, target) : 0,
      first = after(p, r.best.pv[0]),
      same =
        first.board.getColor(target) === side &&
        !first.isEnd() &&
        exchange(first, target) >= gain,
      next = after(q, reply);
    // How much is really gone when the dust has settled.
    const soon = settle(p, pv, 8, 2),
      real = Math.max(
        done.n ? -done.net : gain - banked,
        soon.n && soon.n <= 4 ? -soon.net : 0,
      ),
      /** The same piece falls in the better line, a little later. */
      falls =
        lost < 1 &&
        r.best.pv
          .slice(1, 6)
          .some((m, i) => i % 2 === 0 && at(m, true) === target);
    if (
      victim &&
      gain - banked >= 1 &&
      real >= 1 &&
      !(hoped.net >= 2 && hoped.net > real) &&
      !(same && lost < 1) &&
      !falls
    ) {
      const guarded = attacks(
          p.board.get(at(move))!,
          at(move),
          p.board.occupied,
        ).has(target),
        still = attacks(q.board.get(to)!, to, q.board.occupied).has(target),
        hung = loose(p, side).some((x) => x.s === target),
        bare = q.kingAttackers(target, side, q.board.occupied).isEmpty(),
        thing = named(q, target, me),
        { got } = done.swap;
      const text =
        target === to
          ? banked
            ? mv("a", 1) +
              " takes back" +
              (done.swap.gave.length && got.length
                ? ", and " +
                  me.low +
                  " end" +
                  (me.tone.s ? "s" : "") +
                  " up giving " +
                  bag(done.swap.gave) +
                  " for " +
                  bag(got)
                : deal(done.swap)
                  ? ", and " + dealt(me, done.swap)
                  : "")
            : mv("a", 1) +
              (exchange(next, target) > 0 &&
              next.board.getColor(target) === enemy
                ? " takes "
                : " simply takes ") +
              me.pos +
              " " +
              role +
              (got.length
                ? ", and all " +
                  me.low +
                  " " +
                  verb(me, "get{s}") +
                  " for it is " +
                  bag(got)
                : "")
          : guarded && !still && !hung
            ? bare
              ? me.pos +
                " " +
                role +
                " was the one guarding " +
                thing +
                ". Now " +
                mv("a", 1) +
                " picks it up"
              : me.pos +
                " " +
                role +
                " was needed to guard " +
                thing +
                ", and now " +
                mv("a", 1) +
                " takes it"
            : hung
              ? thing +
                " was already under attack, and " +
                (still && !guarded
                  ? "one more guard isn’t enough"
                  : "this does nothing about it") +
                ": " +
                mv("a", 1)
              : "this leaves " +
                thing +
                (bare ? " hanging" : " without enough protection") +
                ", and " +
                mv("a", 1) +
                " takes it";
      return [
        text,
        target === to && (banked || got.length) ? "" : bill(a(victim.role)),
      ];
    }
    // Something was in the air already, and it still is.
    if (old && old.kind !== "win" && old.uci === reply && !anyway(reply))
      return [
        was(foe) +
          " already threatening " +
          mv("a", 1) +
          (old.kind === "fork" ? ", a fork of " + pair(me, old.roles) : "") +
          ", and this lets it happen",
        bill(""),
      ];
    // A tactic, right away or two moves later.
    const steep = error && r.b - r.a >= 0.14;
    if ((done.net <= -1 && lost >= 1) || steep)
      for (const k of [1, 3] as const) {
        const from =
            k === 1 ? q : played[3] ? after(p, ...pv.slice(0, k)) : undefined,
          t = from && trick(from, pv.slice(k));
        if (!t || (k === 1 && anyway(reply))) continue;
        // It was pinned before.
        if (
          t.kind === "pin" &&
          pins(from, side).some((x) => t.marks.includes(x.s))
        )
          continue;
        const now = after(from, pv[k]),
          hit = t.marks.map((z) => now.board.getRole(z)!).filter(Boolean),
          by = now.board.getRole(at(pv[k], true))!,
          lead =
            k === 3
              ? "after " + run("a", 1, 3) + " comes " + mv("a", 3)
              : mv("a", 1);
        const words =
          t.kind === "fork"
            ? lead +
              (k === 3 ? ", and" : " is a fork:") +
              " the " +
              by +
              " hits " +
              pair(me, hit) +
              " at the same time"
            : t.kind === "pin"
              ? lead +
                (k === 3 ? ", which pins " : " pins ") +
                me.pos +
                " " +
                hit[0] +
                " to the king, and a pinned piece can’t run"
              : t.kind === "skewer"
                ? lead +
                  (k === 3 ? ", a skewer: " : " is a skewer: ") +
                  me.pos +
                  " " +
                  hit[0] +
                  " has to step aside, and the " +
                  hit[1] +
                  " behind it falls"
                : lead +
                  (k === 3 ? ", which opens" : " opens") +
                  " a second attack from behind, and " +
                  me.low +
                  " can’t answer both";
        return [words, bill("")];
      }
    // A piece with nowhere to go.
    const cut = error ? trapped(next, target) : undefined,
      hunters = (b: Chess) =>
        cut === undefined
          ? 0
          : b.kingAttackers(cut, enemy, b.board.occupied).size(),
      shut = hunters(next) > hunters(q) ? cut : undefined,
      stuckBy = pins(next, side).find((x) => x.s === shut),
      safe =
        shut !== undefined &&
        !first.isEnd() &&
        legal(first).includes(reply) &&
        trapped(after(first, reply), target) === shut;
    if (shut !== undefined && !safe)
      return [
        "after " +
          mv("a", 1) +
          " " +
          named(next, shut, me) +
          (stuckBy
            ? " is attacked, and it can’t move: it’s pinned to the " +
              stuckBy.to
            : " has no square left to go to"),
        bill(""),
      ];
    // Nothing is lost, but there was something to win.
    if (
      lost >= 1 &&
      prizeOf(r.best.pv, hoped) >= 1 &&
      (done.net > -1 || (hoped.net >= 2 && hoped.net > -done.net))
    ) {
      const m = r.best.pv[0],
        s1 = at(m, true),
        there = p.board.getRole(s1);
      if (prev?.includes("x" + makeSquare(s1)) && s1 !== to)
        return ["the first thing to do was to take back on " + makeSquare(s1)];
      if (there && s1 === to) {
        const n = until(r.best.pv, hoped, 7);
        return [
          me.low +
            " " +
            verb(me, "take{s}") +
            " the right " +
            (there === "pawn" ? "pawn" : "piece") +
            " with the wrong one",
          n > 1 ? "after " + run("b", 0, n) + " " + wouldHave(hoped.swap) : "",
        ];
      }
      if (there && exchange(p, s1) >= Math.max(1, worth[there] - 1)) {
        const open = turned(q, side),
          // Perhaps it can still be taken a move later.
          on =
            !q.isCheck() &&
            q.board.getColor(s1) === enemy &&
            exchange(open, s1) >= 1;
        return [
          named(p, s1, foe) +
            " was there for the taking" +
            (!on
              ? ", and this leaves it alone"
              : at(reply) === s1 && !(pv[2] && at(pv[2], true) === target)
                ? ", and now it gets away with " + mv("a", 1)
                : anyway(reply)
                  ? ", and this leaves it alone"
                  : ", and this gives " + foe.obj + " time for " + mv("a", 1)),
        ];
      }
      const checks = [0, 2, 4].filter((i) => /[+#]/.test(best[i] || ""));
      if (hoped.net < 2 && r.b - r.a >= 0.2 && checks.length > 1)
        return [
          mv("b", 0) +
            " was the start of a hunt for " +
            foe.pos +
            " king, and this lets it off",
        ];
      return [
        vary([
          "there was a way to " + prize() + " here, and this lets it go",
          me.low + " had the chance to " + prize() + " here",
        ]),
      ];
    }
    if (lost >= 1 && done.net <= -1) {
      const n = until(pv, done);
      // Nobody has to take there, so the threat is the reason.
      if (n > 2 && [2, 4].some((k) => k < n && pv[k] && sham(k))) {
        const hurt = tell(what(q, pv.slice(1), played[0]));
        if (hurt.length)
          return [
            (mine ? "it runs into " : "it allows ") +
              mv("a", 1) +
              ", " +
              reasons(hurt.map((x) => ing(foe, x))) +
              ", and there’s no good answer to that",
          ];
      }
      return [
        (n > 1
          ? "after " + run("a", 1, n) + " "
          : "it doesn’t show at once, but ") + dealt(me, done.swap),
        bill("") === "" || /for/.test(deal(done.swap))
          ? ""
          : bill(bag(done.swap.gave)),
      ];
    }
    // From here on nothing falls. The reason has to be a better square, a
    // safer king or a stronger threat, and it must not be there in both lines.
    const more: string[] = [];
    if (victim && target === to && banked && !anyway(reply)) {
      const taker = q.board.getRole(at(reply))!,
        home =
          rankOf(at(reply), enemy) === 0 &&
          taker !== "king" &&
          taker !== "pawn";
      if (home)
        more.push(
          "the trade helps " +
            foe.obj +
            ": " +
            mv("a", 1) +
            " takes back and brings " +
            foe.pos +
            " " +
            taker +
            " into the game",
        );
    }
    if (
      mayCastle(p, side) &&
      !mayCastle(q, side) &&
      !p.isCheck() &&
      role === "king" &&
      !played[0].startsWith("O-O") &&
      p.board.queen.size() > 1
    )
      more.push(
        me.low +
          " gave up the right to castle, so the king stays in the middle",
      );
    if (!more.length && !anyway(reply)) {
      const t = next.isCheck() ? undefined : threatOf(next, enemy),
        there = !!t && threatOf(q, enemy)?.uci === t.uci,
        big = tell(what(q, pv.slice(1), played[0])).filter(
          (x) => !/^take\{s\} back/.test(x),
        );
      const coming =
        next.isCheck() || threatOf(q, enemy) ? [] : raid(next, enemy);
      if (
        t &&
        !there &&
        (t.kind !== "win" || t.gain >= 2) &&
        !loose(next, enemy).some((x) => x.s === at(t.uci)) &&
        !(pv[2] && at(pv[2], true) === target)
      )
        more.push(
          // A piece that is hit can still step aside.
          t.kind === "win" && at(t.uci) === target
            ? mv("a", 1) +
                " hits " +
                named(next, t.squares[0], me) +
                (pv[3] && at(pv[3], true) === t.squares[0]
                  ? ", and it can’t get away"
                  : ", and " + foe.low + " " + verb(foe, "win{s}") + " time")
            : "after " +
                mv("a", 1) +
                " the threat is " +
                threatens(t, turned(next, enemy), foe),
        );
      else if (coming.length)
        more.push("after " + mv("a", 1) + " the threat is " + coming.join(" "));
      else if (big.some((x) => sharp.test(x)) && !later(reply) && !sham(1))
        more.push(
          (mine ? "it runs into " : "it allows ") +
            mv("a", 1) +
            ", " +
            reasons(big.map((x) => ing(foe, x))),
        );
    }
    // A doubled pawn does not explain a lost game.
    const slow = worsens(done, hoped, r.b - r.a >= 0.2);
    if (slow && more.length < 2)
      more.push(
        more.length || done.n < 3 ? slow : "play it on a few moves and " + slow,
      );
    if (!more.length && done.n && hoped.n) {
      // Whatever speaks for them at the end, and would not have otherwise.
      const other = [...edge(hoped.q, enemy), ...edge(p, enemy)],
        [fact] = edge(done.q, enemy).filter(
          (x) => !other.includes(x) && !/pinned/.test(x),
        );
      const k = fact
        ? since(pv, (b) => edge(b, enemy).includes(fact), done.n)
        : 0;
      // What they had before in material is no news.
      const news =
        !/ (up|for) /.test(fact || "") && !/ up$/.test(fact || "")
          ? true
          : done.net <= -1;
      if (k && news && !(r.b - r.a >= 0.2 && /doubled|at home/.test(fact)))
        more.push(
          (k > 3
            ? "a few moves later "
            : k > 1
              ? "after " + run("a", 1, k) + " "
              : "") + fact,
        );
    }
    if (!more.length && error && played.length > 4) {
      const own = [2, 4, 6].filter((i) => pv[i]);
      const moved = (x: Role) => {
        const b = after(next);
        let n = 0;
        for (const i of own) {
          const m = pv[i];
          // Chased means that it had to go.
          if (
            b.board.getRole(at(m)) === x &&
            !b.board.get(at(m, true)) &&
            (x === "king"
              ? b.isCheck()
              : loose(b, side).some((y) => y.s === at(m)))
          )
            n++;
          play(b, m);
          if (!pv[i + 1]) break;
          play(b, pv[i + 1]);
        }
        return n;
      };
      const hunted = (["king", "queen"] as const).find((x) => moved(x) >= 2);
      if (hunted)
        more.push(
          me.pos +
            " " +
            hunted +
            " gets chased around: " +
            run("a", 1, Math.min(6, played.length)),
        );
    }
    // What they get to do now says more than "there was something better".
    for (const k of [1, 3] as const) {
      if (
        more.length ||
        !pv[k] ||
        (k === 1 ? anyway(reply) || later(reply) : r.best.pv.includes(pv[k])) ||
        sham(k)
      )
        continue;
      const b = k === 1 ? q : after(p, ...pv.slice(0, k));
      if (b.isEnd()) break;
      const all = what(b, pv.slice(k), played[k - 1]).filter(
          (x) =>
            // Getting out of the way is no reason why the move was bad.
            !/^(step|save|bring|take\{s\} back)/.test(x) &&
            !(x.startsWith("block") && !x.includes("develop")),
        ),
        good = k === 1 ? all : all.filter((x) => sharp.test(x)),
        view =
          good.length || k === 3 || b.board.get(at(pv[k], true))
            ? ""
            : gaze(b, pv[k], foe);
      if (!good.length && !view) continue;
      vague = true;
      const words =
        ", " +
        (good.length
          ? reasons(tell(good).map((x) => ing(foe, x)))
          : "and from there it " + view);
      more.push(
        k === 3
          ? "after " + run("a", 1, 3) + " comes " + mv("a", 3) + words
          : vary(
              [
                foe.low +
                  " " +
                  (foe === YOU ? "can answer" : verb(foe, "answer{s}")) +
                  " " +
                  mv("a", 1),
                "it gives " + foe.obj + " time for " + mv("a", 1),
              ].slice(0, deeds.some((x) => /attack|check|pin/.test(x)) ? 1 : 2),
            ) + words,
      );
    }
    if (!more.length) {
      const left = worsens(done, hoped);
      if (left) more.push((done.n > 3 ? "a few moves later " : "") + left);
    }
    return more;
  }
  /** From which move on a line shows this, and still does when it ends. */
  function since(pv: string[], fact: (b: Chess) => boolean, last: number) {
    if (!fact(after(p, ...pv))) return 0;
    for (let k = 1; k <= last; k++)
      if (fact(after(p, ...pv.slice(0, k)))) return k;
    return 0;
  }
  /** What the played line leaves behind that the better one does not. */
  function worsens({ q: now, n }: End, { q: then, n: m }: End, big = false) {
    if (!n || !m) return "";
    const twins = doubled(now, side).filter(
        (f) => !doubled(then, side).includes(f),
      ),
      alone = isolated(now, side).length - isolated(then, side).length,
      home = asleep(now, side).length - asleep(then, side).length,
      behind = asleep(now, side).length - asleep(now, enemy).length;
    if (
      tucked(now, side) &&
      exposed(now, side) &&
      !exposed(then, side) &&
      !exposed(p, side)
    )
      return me.pos + " king ends up with hardly a pawn around it";
    if (stuck(now, side) && !stuck(then, side) && !stuck(p, side))
      return me.pos + " king ends up stuck in the middle";
    const runner = passed(now, enemy).find(
      (z) =>
        rankOf(z, enemy) >= 4 &&
        !passed(then, enemy).includes(z) &&
        !passed(p, enemy).some((x) => x % 8 === z % 8),
    );
    if (runner !== undefined)
      return (
        foe.low +
        " " +
        say("get{s}", foe.tone) +
        " a passed pawn on " +
        makeSquare(runner)
      );
    if (big) return "";
    if (
      twins.length &&
      !doubled(p, side).includes(twins[0]) &&
      doubled(after(p, ...r.actual.pv), side).includes(twins[0])
    )
      return me.pos + " " + twins[0] + "-pawns end up doubled";
    const knight = [...now.board.pieces(enemy, "knight")].find(
      (z) =>
        outpost(now, z, enemy) && !then.board.pieces(enemy, "knight").has(z),
    );
    if (knight !== undefined && !p.board.pieces(enemy, "knight").has(knight))
      return (
        foe.pos +
        " knight settles on " +
        makeSquare(knight) +
        ", where no pawn can chase it"
      );
    if (home > 0 && behind >= 2 && p.fullmoves <= 14)
      return me.low + " " + say("fall{s}", me.tone) + " behind in development";
    const lone = isolated(now, side).find(
      (z) => !isolated(p, side).some((x) => x % 8 === z % 8),
    );
    if (alone > 0 && lone !== undefined && !error)
      return (
        me.pos +
        " " +
        makeSquare(lone) +
        " pawn is left without a neighbor to guard it"
      );
    return "";
  }
  /** What the better line has at its end and the played one has not. */
  function brings({ q: then, n }: End, { q: now, n: m }: End) {
    if (n < 2 || !m || material(then, side) <= material(p, side) - 1) return "";
    const queens = !then.board.queen.isEmpty();
    if (queens && tucked(then, side) && !tucked(now, side) && !tucked(p, side))
      return me.pos + " king gets to safety";
    if (
      tucked(then, enemy) &&
      exposed(then, enemy) &&
      !exposed(now, enemy) &&
      !exposed(p, enemy)
    )
      return foe.pos + " king loses its cover";
    const runner = passed(then, side).find(
      (z) =>
        rankOf(z, side) >= 4 &&
        !passed(now, side).some((x) => x % 8 === z % 8) &&
        !passed(p, side).some((x) => x % 8 === z % 8),
    );
    if (runner !== undefined)
      return (
        me.low +
        " " +
        verb(me, "get{s}") +
        " a passed " +
        "abcdefgh"[runner % 8] +
        "-pawn"
      );
    const knight = [...then.board.pieces(side, "knight")].find(
      (z) =>
        outpost(then, z, side) &&
        z !== at(r.best.pv[0], true) &&
        !now.board.pieces(side, "knight").has(z) &&
        !p.board.pieces(side, "knight").has(z),
    );
    if (knight !== undefined)
      return (
        me.pos +
        " knight gets to " +
        makeSquare(knight) +
        ", where no pawn can chase it"
      );
    const lane = (b: Chess, z: Square) =>
      ![...b.board.pawn].some((x) => x % 8 === z % 8);
    const rook = [...then.board.pieces(side, "rook")].find(
      (z) =>
        lane(then, z) &&
        !lane(p, z) &&
        ![...now.board.pieces(side, "rook")].some(
          (x) => x % 8 === z % 8 && lane(now, x),
        ) &&
        ![...p.board.pieces(side, "rook")].some(
          (x) => x % 8 === z % 8 && lane(p, x),
        ),
    );
    if (rook !== undefined)
      return (
        "one of " +
        me.pos +
        " rooks gets the open " +
        "abcdefgh"[rook % 8] +
        "-file"
      );
    const twins = doubled(then, enemy).find(
      (f) => !doubled(now, enemy).includes(f) && !doubled(p, enemy).includes(f),
    );
    if (twins) return foe.pos + " " + twins + "-pawns end up doubled";
    if (
      then.board.pieces(side, "bishop").size() === 2 &&
      now.board.pieces(side, "bishop").size() < 2 &&
      then.board.pieces(enemy, "bishop").size() < 2
    )
      return me.low + " " + verb(me, "keep{s}") + " both bishops";
    const had = [...edge(now, side), ...edge(p, side)],
      here = makeSquare(at(r.best.pv[0], true));
    return (
      edge(then, side).find(
        (x) =>
          !had.includes(x) &&
          !/pinned/.test(x) &&
          !(/chase/.test(x) && x.endsWith(here)),
      ) || ""
    );
  }
  /** Where the slip takes the game, told from the student's side. */
  function swing() {
    const x = you === undefined || mine ? me : foe,
      own = x === me,
      from = level(own ? r.b : 1 - r.b),
      now = level(own ? r.a : 1 - r.a),
      then = x.be + " " + stands[now];
    // A line that is crossed by a hair is no turning point.
    if (from !== now && r.loss < 0.07 && !error)
      return own && you !== undefined && lost < 1
        ? [
            "it’s a small thing, not a disaster",
            "",
            "",
            "nothing dramatic, but these add up",
          ][(r.i >> 1) % 4]
        : "";
    if (from === now)
      return own
        ? from === 4 && error
          ? vary([
              x.be + " still winning, only less clearly",
              "it doesn’t throw the win away, but it makes the road longer",
            ])
          : from && r.label === "Inaccuracy" && lost < 1
            ? [
                "it’s a small thing, not a disaster",
                "",
                "",
                "nothing dramatic, but these add up",
              ][(r.i >> 1) % 4]
            : from === 0 && error
              ? "the game was hard to save already, and this doesn’t help"
              : error
                ? [
                    "",
                    "that makes a hard game harder",
                    "it’s still level, but " +
                      foe.pos +
                      " side is easier to play now",
                    x.be + " still better, only with less in hand",
                  ][from] || ""
                : ""
        : from === 4 && error
          ? x.be + " winning anyway, and this makes it easier"
          : error && from === 3
            ? was(x) + " better already, and this helps"
            : "";
    // The opponent slipped, so things look up.
    if (!own)
      return from === 3
        ? was(x) + " better already, and now " + then
        : from === 2
          ? vary([
              "it was level until here, and now " + then,
              "that tips the balance: " + then + " now",
            ])
          : now === 1
            ? was(x) + " losing, and this gives " + x.obj + " a chance again"
            : was(x) +
              " " +
              stands[from] +
              ", and now " +
              (now === 2 ? "it’s level again" : then);
    if (now === 3)
      return vary([
        x.be + " still better, but the win isn’t clear any more",
        x.low +
          " " +
          say("keep{s}", x.tone) +
          " an edge, but the win has to be earned again",
      ]);
    if (now === 2)
      return vary([
        x.pos + " advantage is gone, and it’s an even game again",
        "with that " + x.pos + " advantage is gone",
      ]);
    const rival = foe.be + (now ? " better" : " winning");
    return from >= 3
      ? vary([
          "that turns the game around: now " + rival,
          "a moment ago " + was(x) + " " + stands[from] + ", and now " + rival,
        ])
      : from === 2
        ? vary([
            "it was level until here, and now " + rival,
            "until this move it was an even game. Now " + rival,
          ])
        : was(x) + " a bit worse before, and now " + rival;
  }

  // ---- What there is to like about a move. ----
  type Note = { weight: number; text: string };
  /**
   * What a move changes on the board. The better move was never played, so
   * everything about it is said with "would".
   */
  function merits(of: "a" | "b" = "a"): Note[] {
    const { pv } = of === "a" ? r.actual : r.best,
      move = pv[0],
      b = of === "b",
      written = lines[of][0],
      q = after(p, move),
      to = at(move, true),
      role = p.board.getRole(at(move))!,
      deeds = what(p, pv, prev),
      taken = p.board.getRole(to),
      reply = pv[1],
      chance = b ? r.b : r.a,
      end = settle(p, pv, 4),
      late = settle(p, pv),
      rank = rankOf(to, side),
      queens = !p.board.queen.isEmpty(),
      /** Whether the piece is still on its square when the line ends. */
      stays =
        late.n < 2 ||
        (late.q.board.getRole(to) === role &&
          late.q.board.getColor(to) === side);
    const out: Note[] = [],
      add = (weight: number, text: string) =>
        text && out.push({ weight, text });
    const now = threatOf(p, enemy),
      // A check only puts a threat off.
      still = q.isEnd() || q.isCheck() ? now : threatOf(q, enemy),
      ahead0 = q.isEnd() ? undefined : threatOf(q, side),
      // A piece that is taken next threatens nothing.
      next =
        ahead0 && reply && at(reply, true) === at(ahead0.uci)
          ? undefined
          : ahead0;
    // A danger that is over.
    if (
      now &&
      now.kind !== "win" &&
      now.uci !== reply &&
      (!still || still.kind === "win")
    )
      add(
        now.kind === "mate" ? 10 : 7,
        b
          ? "that also takes care of the threat of " + threatens(now, p, foe)
          : was(foe) +
              " threatening " +
              threatens(now, p, foe) +
              ", " +
              vary([
                "and this puts a stop to it",
                "and that’s off the table now",
              ]),
      );
    // A danger that is new.
    if (next?.kind === "mate")
      add(
        9,
        b
          ? "it would have threatened " + next.san
          : mine || you === undefined
            ? "the threat is " +
              next.san +
              ", so " +
              foe.low +
              (foe.tone.s ? " has" : " have") +
              " to deal with that first"
            : "watch out: the threat is " + next.san,
      );
    else if (next?.kind === "fork")
      add(
        6,
        (b
          ? "the next threat would be "
          : mine || you === undefined
            ? "there’s more to come: "
            : "keep an eye on ") + threatens(next, turned(q, side), me),
      );
    else if (
      next &&
      next.gain >= 2 &&
      threatOf(p, side)?.uci !== next.uci &&
      !deeds.some(
        (x) =>
          /^(attack|fork|uncover)/.test(x) &&
          x.includes(makeSquare(next.squares[0])),
      )
    )
      add(
        6,
        (b
          ? "the next threat would be "
          : mine || you === undefined
            ? "now the threat is "
            : "watch out for ") + threatens(next, turned(q, side), me),
      );
    // A rook that is about to come down an open file.
    if (!ahead0 || ahead0.kind === "win") {
      const coming = b || q.isCheck() ? [] : raid(q, side);
      if (coming.length)
        add(
          8.5,
          (mine || you === undefined
            ? "the threat is "
            : "watch out: the threat is ") + coming.join(" "),
        );
    }
    // A piece with nowhere to go, when the line shows that it falls.
    const prey = late.net >= 1.5 ? trapped(q) : undefined;
    if (prey !== undefined)
      add(
        8,
        named(q, prey, foe) +
          (b ? " would have nowhere to go" : " has nowhere left to go"),
      );
    // A piece that is stuck.
    const before = new Set(pins(p, enemy).map((x) => x.s)),
      pin = pins(q, enemy).find((x) => !before.has(x.s));
    if (
      pin &&
      !(reply && at(reply, true) === pin.by) &&
      !deeds.some((x) => /^pin/.test(x))
    )
      add(
        6,
        b
          ? named(q, pin.s, foe) + " would be pinned to the " + pin.to
          : named(q, pin.s, foe) +
              " is pinned to the " +
              pin.to +
              " now" +
              (pin.to === "king"
                ? pin.role === "knight"
                  ? " and can’t move at all"
                  : ""
                : ": if it moves, the queen is hit"),
      );
    // What the counting says, once nothing hangs any more.
    const up = ahead(end.q, side),
      swap = deeds.some((x) => /^(trade|offer|take\{s\} back)/.test(x));
    if (
      taken &&
      end.n &&
      end.net >= 1 &&
      up &&
      !(deeds.some((x) => / for /.test(x)) && material(p, side) === 0) &&
      up !== ahead(p, side) &&
      // "You win a pawn. You’re a pawn up now."
      up !== a(taken)
    )
      add(
        8,
        b
          ? "with that " + lead(me, up, "then")
          : end.n === 1
            ? lead(me, up) + " now"
            : "when the dust settles " +
              lead(me, up) +
              (level(chance) === 2 && material(end.q, side) >= 2
                ? ", but there’s enough for it on the other side"
                : ""),
      );
    else if (
      taken &&
      !swap &&
      end.n &&
      end.net >= 1 &&
      material(end.q, side) === 0 &&
      material(p, side) < 0
    )
      add(
        8,
        b
          ? "that would even the material again"
          : "that evens the material again",
      );
    else if (
      swap &&
      !b &&
      taken !== "pawn" &&
      end.n &&
      up &&
      material(end.q, side) >= 2 &&
      chance > 0.7
    )
      add(
        5.5,
        mine || you === undefined
          ? vary([
              "trading is right when " +
                me.be +
                " ahead: with every pair that goes, the extra material counts for more",
              "every trade brings " +
                me.obj +
                " closer, because the extra material stays",
            ])
          : "every trade suits them, because they’re ahead",
      );
    if (written.startsWith("O-O")) {
      const k = q.board.kingOf(side)!,
        // Pawns that run at that wing make it no safe place.
        stormed = [...q.board.pieces(enemy, "pawn")].some(
          (z) => Math.abs((z % 8) - (k % 8)) <= 1 && rankOf(z, enemy) >= 3,
        );
      add(
        6,
        b
          ? stormed
            ? "the rook would be in the game"
            : "the king would be safe, and the rook in the game"
          : (stormed
              ? "the rook joins the game, but keep an eye on the pawns coming at that side"
              : vary([
                  "the king is out of the middle, and the rook gets a job at last",
                  "the king is safer there, and the rook comes toward the center",
                ])) +
              (stuck(q, enemy) && queens
                ? ". " +
                  upper(foe.pos) +
                  " king has no such luck: it has to stay in the center"
                : ""),
      );
    }
    const slept = asleep(q, side),
      woke = asleep(p, side).length > slept.length;
    if (woke && !b && p.fullmoves <= 14 && !p.isCheck()) {
      if (!slept.length)
        add(
          4,
          "all of " +
            me.pos +
            " knights and bishops are out now" +
            (legal(turned(q, side)).some(
              (x) =>
                q.board.getRole(at(x)) === "king" &&
                Math.abs(at(x) - at(x, true)) === 2,
            ) && !tucked(q, side)
              ? ", so castling can follow"
              : ""),
        );
      else if (slept.length === 1)
        add(4, "only " + named(q, slept[0]) + " is still waiting for its turn");
      else if (asleep(q, enemy).length - slept.length >= 2)
        add(
          4,
          me.low +
            " " +
            me.have +
            " more pieces out than " +
            foe.low +
            (foe.tone.s ? " does" : " do"),
        );
    }
    if (
      (role === "knight" || role === "bishop") &&
      !taken &&
      !q.isCheck() &&
      stays &&
      !outpost(p, at(move), side) &&
      outpost(q, to, side) &&
      exchange(q, to) <= 0
    )
      add(
        6,
        b
          ? "no pawn could chase it away from there"
          : vary([
              "it’s hard to get rid of there, because no pawn can attack it",
              "that’s a home for it: no pawn can ever chase it from " +
                makeSquare(to),
            ]),
      );
    if (
      role === "pawn" &&
      stays &&
      passed(q, side).includes(to) &&
      move.length === 4
    ) {
      const fresh = !passed(p, side).includes(at(move));
      if (rank === 6)
        add(
          5,
          b
            ? "one more step and it would be a queen"
            : "one more step and it’s a queen",
        );
      else if (fresh && rank >= 3)
        add(
          5,
          "no pawn " +
            (b ? "could" : "can") +
            " stop " +
            me.pos +
            " " +
            makeSquare(to)[0] +
            "-pawn any more, only pieces can",
        );
    }
    if (role === "rook" && !taken && !b) {
      const sight = attacks(q.board.get(to)!, to, q.board.occupied);
      if (
        rank === 6 &&
        rankOf(at(move), side) !== 6 &&
        rankOf(q.board.kingOf(enemy)!, side) === 7
      )
        add(
          5,
          "the rook keeps " +
            foe.pos +
            " king on the back rank and hits the pawns from the side",
        );
      else if (
        at(move) % 8 !== to % 8 &&
        rankOf(to, side) <= 4 &&
        !swap &&
        ![...q.board.pawn].some((z) => z % 8 === to % 8) &&
        [...sight].some((z) => z % 8 === to % 8 && rankOf(z, side) >= 6)
      )
        add(
          4,
          "there are no pawns on the " +
            makeSquare(to)[0] +
            "-file, so the rook looks right into " +
            foe.pos +
            " camp",
        );
    }
    if (
      role === "king" &&
      !queens &&
      !b &&
      !p.isCheck() &&
      p.board.occupied.size() <= 16 &&
      rank > rankOf(at(move), side)
    )
      add(
        3,
        "with the queens gone the king is a strong piece, so it should join in",
      );
    if (
      !b &&
      taken === "bishop" &&
      p.board.pieces(side, "bishop").size() === 2 &&
      end.n &&
      end.q.board.pieces(side, "bishop").size() === 2 &&
      end.q.board.pieces(enemy, "bishop").size() < 2
    )
      add(
        3,
        me.low +
          " " +
          me.have +
          " both bishops and " +
          foe.low +
          (foe.tone.s ? " doesn’t" : " don’t"),
      );
    // What the square is good for.
    const spot =
      p.fullmoves <= 12 && !b && !taken && !q.isCheck() && !p.isCheck()
        ? squareNote(
            p,
            q,
            at(move),
            to,
            { my: me.pos, op: foe.pos },
            vary,
            deeds.some((x) => /^defend/.test(x)),
          )
        : "";
    // A pin that is gone matters more than the square.
    if (
      !deeds.some((x) => /^(break|fork|win|attack.*(queen|rook))/.test(x)) &&
      !(/prepares to put/.test(spot) && deeds.some((x) => /control/.test(x)))
    )
      add(4.5, spot);
    if (
      !b &&
      reply &&
      taken &&
      at(reply, true) === to &&
      q.board.getRole(at(reply)) === "pawn"
    ) {
      const then = after(q, reply),
        fresh = doubled(then, enemy).find(
          (f) =>
            !doubled(p, enemy).includes(f) &&
            // They may be gone again a move later.
            (!late.n || doubled(late.q, enemy).includes(f)),
        );
      if (fresh)
        add(
          4,
          "taking back leaves " +
            foe.obj +
            " with doubled pawns on the " +
            fresh +
            "-file",
        );
    }
    const ring = attackers(q, side);
    if (
      !b &&
      tucked(q, enemy) &&
      queens &&
      stays &&
      ring.length >= 3 &&
      ring.includes(to) &&
      attackers(p, side).length < ring.length
    )
      add(
        5,
        "that makes " +
          count(ring.length) +
          " pieces looking at " +
          foe.pos +
          " king",
      );
    if (
      role === "pawn" &&
      p.fullmoves > 10 &&
      boxed(p, side) &&
      !boxed(q, side) &&
      backRank(p, side)
    )
      add(
        5,
        b
          ? "it would give the king a way out, so a check on the back rank isn’t mate"
          : "the king has a way out now, so a check on the back rank isn’t mate",
      );
    // Old wisdom, where the board bears it out.
    const lane = (x: Square, y: Square) =>
      x % 8 === y % 8 &&
      attacks({ role: "rook", color: side }, x, q.board.occupied).has(y);
    if (!b && role === "rook") {
      const own = passed(q, side).find(
        (z) => rankOf(z, side) >= 3 && lane(to, z) && rank < rankOf(z, side),
      );
      const theirs = passed(q, enemy).find(
        (z) => rankOf(z, enemy) >= 3 && lane(to, z) && rank > rankOf(z, side),
      );
      if (own !== undefined)
        add(
          5,
          "a rook belongs behind a passed pawn, and there it pushes the one on " +
            makeSquare(own) +
            " all the way",
        );
      else if (theirs !== undefined)
        add(
          5,
          "from behind, the rook keeps hold of " +
            foe.pos +
            " passed pawn on " +
            makeSquare(theirs) +
            ", however far it goes",
        );
    }
    if (!b && role !== "pawn" && stays) {
      const held = passed(q, enemy).find(
        (z) => rankOf(z, enemy) >= 3 && to === z + (enemy === "white" ? 8 : -8),
      );
      if (held !== undefined)
        add(
          5,
          "the " +
            role +
            " stands right in front of " +
            foe.pos +
            " passed pawn, so the pawn isn’t going anywhere",
        );
    }
    if (
      !b &&
      role === "king" &&
      q.board.occupied.diff(q.board.pawn).size() === 2 &&
      !q.board.pawn.isEmpty()
    ) {
      const k = q.board.kingOf(enemy)!;
      if (
        (k % 8 === to % 8 && Math.abs(k - to) === 16) ||
        (k >> 3 === to >> 3 && Math.abs(k - to) === 2)
      )
        add(
          6,
          "the kings face each other and it’s " +
            foe.pos +
            " turn, so " +
            foe.pos +
            " king has to give way",
        );
    }
    if (!b && p.fullmoves <= 25 && !taken && queens) {
      const linked = (x: Chess) => {
        const [c, d] = [...x.board.pieces(side, "rook")];
        return (
          d !== undefined &&
          rankOf(c, side) === 0 &&
          rankOf(d, side) === 0 &&
          attacks({ role: "rook", color: side }, c, x.board.occupied).has(d)
        );
      };
      if (linked(q) && !linked(p))
        add(3.5, "the rooks are connected now, with nothing left between them");
    }
    if (!b && role === "pawn" && !taken && !q.isCheck() && !spot) {
      // Squares a knight or a bishop could have used until now.
      const shut = attacks(q.board.get(to)!, to, q.board.occupied).diff(
        q.board.occupied,
      );
      const barred = [...q.board[enemy]]
        .filter((z) => ["knight", "bishop"].includes(q.board.getRole(z)!))
        .map((z) => ({
          z,
          list: [
            ...attacks(q.board.get(z)!, z, q.board.occupied).intersect(shut),
          ].filter(
            (x) =>
              rankOf(x, side) >= 2 &&
              rankOf(x, side) <= 5 &&
              // Another pawn covered it before.
              ![...p.board.pieces(side, "pawn")].some((y) =>
                attacks(p.board.get(y)!, y, p.board.occupied).has(x),
              ),
          ),
        }))
        .filter((x) => x.list.length)
        .sort((x, y) => y.list.length - x.list.length)[0];
      if (barred)
        add(
          3.2,
          "it takes " +
            list(barred.list.map(makeSquare)) +
            " away from " +
            named(q, barred.z, foe, false),
        );
    }
    if (role === "pawn" && !taken && !b) {
      const freed = [...q.board[side]].find(
        (z) =>
          (q.board.getRole(z) === "bishop" || q.board.getRole(z) === "queen") &&
          rankOf(z, side) === 0 &&
          reachOf(q, z) - reachOf(p, z) >= 3,
      );
      if (freed !== undefined)
        add(3, "it opens the way for " + named(q, freed, me));
    }
    return out.sort((x, y) => y.weight - x.weight);
  }

  // ---- How the game goes on. ----
  /** What the student should answer, and why. A move without a why is left out. */
  function answer(of: "a" | "b") {
    const { pv } = of === "a" ? r.actual : r.best,
      b0 = after(p, pv[0]),
      m1 = pv[1],
      all = legal(b0);
    if (all.length === 1) return mv(of, 1) + " is your only legal move";
    const w1 = what(b0, pv.slice(1), lines[of][0]),
      point =
        w1.find((x) => loud.test(x) && !/^(give|step|block)/.test(x)) ||
        w1.find((x) => !loud.test(x));
    if (b0.isCheck())
      return (
        (/check/.test(main[0] || "") ? "" : "You’re in check, and ") +
        mv(of, 1) +
        " is the best way out" +
        (point ? ", " + ing(foe, point) : "")
      );
    if (point && /^take\{s\} back/.test(point))
      return "Take back with " + mv(of, 1);
    if (point && /^trade/.test(point) && /^offer/.test(main[0] || ""))
      return mv(of, 1) + " is the right answer: take the trade";
    // The move after it is often the reason.
    const b1 = after(b0, m1),
      plot = b1.isEnd() || b1.isCheck() ? undefined : threatOf(b1, enemy);
    if (plot?.kind === "mate")
      return "Your best answer is " + mv(of, 1) + ", threatening " + plot.san;
    if (plot?.kind === "fork" && !sharp.test(point || ""))
      return (
        "Your best answer is " +
        mv(of, 1) +
        ", with the idea of " +
        threatens(plot, turned(b1, enemy), foe)
      );
    if (point)
      return "Your best answer is " + mv(of, 1) + ", " + ing(foe, point);
    const m3 = pv[3],
      again = m3 && !b1.isCheck() ? turned(b1, enemy) : undefined;
    if (again && legal(again).includes(m3)) {
      const [big] = purpose(again, m3, undefined, true).filter((x) =>
        /^(deliver|win|fork|give|attack|double|castle)/.test(x),
      );
      if (big)
        return (
          "Your best answer is " +
          mv(of, 1) +
          ", with " +
          mv(of, 3) +
          " to follow"
        );
    }
    const view = gaze(b0, m1, foe);
    return view
      ? "Your best answer is " + mv(of, 1) + ": from there it " + view
      : "";
  }
  /** How the game goes on from a move, and how the moves hang together. */
  function sequel(of: "a" | "b") {
    const { pv } = of === "a" ? r.actual : r.best,
      line = lines[of];
    // What the student should have said to a move nobody made is no lesson.
    if (line.length < 2 || (of === "b" && foe === YOU)) return "";
    if (foe === YOU && known) return answer(of);
    const b0 = after(p, pv[0]),
      [, m1, m2, , m4] = pv,
      t0 = at(pv[0], true),
      f1 = at(m1),
      t1 = at(m1, true),
      prey = b0.board.getRole(t1),
      runs = b0.board.getRole(f1)!,
      b1 = after(b0, m1),
      then = m2 && line[2] ? m2 : "",
      w1 = what(b0, pv.slice(1), line[0]).filter((y) => sharp.test(y)),
      all2 = then ? what(b1, pv.slice(2), line[1]) : [],
      w2 = all2.filter((y) => loud.test(y) && !/^(give|step|block)/.test(y)),
      they = upper(foe.low),
      replies = legal(b0);
    /** What the second move does, or nothing worth saying. */
    const follow = (lead: string) =>
      w2.length
        ? lead + mv(of, 2) + " " + it(me, w2[0])
        : all2[0] && !/^(give|step|block)/.test(all2[0])
          ? lead + mv(of, 2) + " " + it(me, all2[0])
          : "";
    // Captures are followed to the end before anything is said about them.
    if (prey) {
      const took = !!p.board.get(t0) && t1 === t0,
        end = known ? settle(p, pv, 7, 2) : undefined;
      if (!end)
        return took && foe !== YOU
          ? they +
              (foe.tone.s ? " takes" : "’ll take") +
              " back with " +
              mv(of, 1)
          : then && at(then, true) === t1
            ? "If " +
              does(foe, "take{s}") +
              (t1 === t0 ? "" : " on " + makeSquare(t1)) +
              ", " +
              mv(of, 2) +
              " takes back"
            : "";
      if (!end.n) return "";
      const gone = end.swap.got.length + end.swap.gave.length > 0;
      if (took && end.n === 2)
        return (
          they +
          (foe.tone.s ? " takes" : "’ll take") +
          " back with " +
          mv(of, 1) +
          (w2.length && !/^take\{s\} back/.test(w2[0])
            ? ", and then " + mv(of, 2) + " " + it(me, w2[0])
            : "")
        );
      // A loss is no word for the better move.
      if (of === "b" && end.net <= -1) return "";
      if (gone && Math.abs(end.net) >= 1 && end.n > 2)
        return (
          "After " +
          run(of, 1, end.n) +
          " " +
          (of === "b" ? wouldHave(end.swap) : dealt(me, end.swap, p))
        );
      if (end.net > -1 && then && at(then, true) === t1)
        return (
          "If " +
          does(foe, "take{s}") +
          (t1 === t0 ? "" : " on " + makeSquare(t1)) +
          ", " +
          mv(of, 2) +
          " takes back" +
          (gone || Math.abs(material(end.q, side)) >= 1
            ? ""
            : ", and the material is level")
        );
      return "";
    }
    if (b0.isCheck()) {
      const kings = replies.every((m) => b0.board.getRole(at(m)) === "king"),
        next =
          w2.length && !/^take\{s\} back/.test(w2[0])
            ? ", and then " + mv(of, 2) + " " + it(me, w2[0])
            : /[+]$/.test(line[2] || "")
              ? ", and " + mv(of, 2) + " keeps the checks coming"
              : "";
      return !next
        ? ""
        : replies.length === 1
          ? mv(of, 1) + " is the only legal answer" + next
          : (kings
              ? "The king has to move, say to " + makeSquare(t1)
              : "The best answer is " + mv(of, 1)) + next;
    }
    const plot = b1.isEnd() || b1.isCheck() ? undefined : threatOf(b1, enemy),
      scheme =
        plot && plot.kind !== "win" && !/^(win|fork|deliver)/.test(w1[0] || "")
          ? (plot.kind === "mate" ? "threatening " : "with the idea of ") +
            threatens(plot, turned(b1, enemy), foe)
          : "";
    if (!w1.length && !scheme && /[+]$/.test(line[1] || "") && of === "a")
      return (foe.tone.s ? "First comes " : "But first comes ") + mv(of, 1);
    const chased =
      worth[runs] > worth[role] &&
      purpose(p, pv[0], prev, true).some(
        (x) => /^(attack|fork|uncover)/.test(x) && x.includes(makeSquare(f1)),
      );
    if (chased && then && !w1.length) {
      const why = follow("");
      return why
        ? upper(foe.pos) +
            " " +
            runs +
            " has to move, say " +
            mv(of, 1) +
            ", and " +
            vary(["then ", "that gives " + me.obj + " time: "]) +
            // It is the same piece again.
            why.replace(
              foe.pos + " " + runs + " on " + makeSquare(t1),
              "it again",
            )
        : "";
    }
    if (w1.length || scheme)
      return (
        upper(foe.pos) +
        " best reply is " +
        mv(of, 1) +
        ", " +
        (scheme || ing(foe, w1[0])) +
        (then && w2.length
          ? ", and " +
            mv(of, 2) +
            " " +
            (/^save/.test(w2[0]) ? "gets it out of the way" : it(me, w2[0]))
          : "")
      );
    // "Qxf3 takes their knight" is half the story when they take next.
    if (
      /^take/.test(w2[0] || "") &&
      pv[3] &&
      b1.board.getColor(at(pv[3], true)) === side
    )
      return "";
    if (w2.length && !(/^trade/.test(w2[0]) && /^offer/.test(main[0] || "")))
      return (
        "If " +
        does(foe, "play{s} ") +
        mv(of, 1) +
        ", " +
        mv(of, 2) +
        " " +
        it(me, w2[0])
      );
    // A plan is made of moves that would be good without the moves between.
    const free = (b: Chess, m?: string) => {
      const x = m && !b.isCheck() && !b.isEnd() ? turned(b, side) : undefined;
      return x && legal(x).includes(m!) ? x : undefined;
    };
    const calmMove = (n: number) => line[n] && !/[x+#=]/.test(line[n]);
    if (
      then &&
      calmMove(1) &&
      calmMove(2) &&
      !/x/.test(line[3] || "") &&
      r.label !== "Book" &&
      level(of === "a" ? r.a : r.b) > 1
    ) {
      const v1 = free(b0, m2),
        why1 = v1 && purpose(v1, m2, undefined, true)[0],
        kept = b0.board.getRole(at(m2)) === p.board.getRole(at(m2)),
        idle = !purpose(b0, m1, line[0], true).some((x) =>
          /^(attack|challenge|uncover)/.test(x),
        );
      if (
        v1 &&
        why1 &&
        kept &&
        idle &&
        !/^(save|defend|shut|step|block)/.test(why1) &&
        purpose(b1, m2, line[1], true).includes(why1) &&
        // Castling was talked about already.
        !(why1 === "castle{s}" && /castl/.test(out.join()))
      ) {
        const v2 =
            calmMove(3) && calmMove(4) ? free(after(v1, m2), m4) : undefined,
          real = v2 && after(p, ...pv.slice(0, 4)),
          idea2 =
            v2 &&
            at(m4) !== at(m2, true) &&
            purpose(v2, m4, undefined, true)[0],
          why2 =
            idea2 &&
            purpose(real!, m4, line[3], true).includes(idea2) &&
            !(idea2 === why1)
              ? idea2
              : "";
        return (
          vary([
            "Next " +
              (of === "b" ? would(me) + " like " : does(me, "want{s} ")),
            "The plan is ",
          ]) +
          mv(of, 2) +
          " " +
          aim(me, why1) +
          (why2 && !/^(save|defend|shut|step|block)/.test(why2) && why2 !== why1
            ? ", and then " + mv(of, 4) + " " + aim(me, why2)
            : "")
        );
      }
    }
    return "";
  }

  // ---- The better move. ----
  function stronger() {
    const m = r.best.pv[0],
      first = after(p, m),
      mate = r.best.mate && r.best.mate > 0 ? r.best.mate : 0;
    if (mate) {
      const whole =
        mate <= 3 &&
        best.length >= 2 * mate - 1 &&
        /#/.test(best[2 * mate - 2]);
      return mate === 1
        ? mv("b", 0) + " was mate on the spot"
        : mv("b", 0) +
            " was mate in " +
            count(mate) +
            (whole
              ? mate === 2
                ? ": after " + mv("b", 1) + " comes " + mv("b", 2)
                : ": " + run("b", 0, 2 * mate - 1)
              : "");
    }
    const head =
        mv("b", 0) + vary([" was the move", " was stronger", " was better"]),
      wins = hoped.n > 0 && hoped.net >= 1 && hoped.net > done.net,
      t = wins && !p.board.get(at(m, true)) ? trick(p, r.best.pv) : undefined,
      seen = threatOf(p, enemy),
      still = first.isEnd() || first.isCheck() ? seen : threatOf(first, enemy),
      stops = seen?.kind === "mate" && still?.kind !== "mate";
    // What both moves do is no reason to prefer one of them.
    const good = tell(
      what(p, r.best.pv, prev).filter((x) => !deeds.includes(x)),
    );
    const parts: string[] = [];
    if (stops) parts.push("stops " + seen.san);
    else if (
      r.actual.mate &&
      r.actual.mate < 0 &&
      !(r.best.mate && r.best.mate < 0)
    )
      // There was none before, only the played move lets it in.
      parts.push("doesn’t allow the mate");
    if (t && t.kind !== "discovery") {
      const hit = t.marks.map((z) => first.board.getRole(z)!).filter(Boolean);
      parts.push(
        t.kind === "fork"
          ? "forks " + pair(foe, hit)
          : t.kind === "pin"
            ? "pins " + foe.pos + " " + hit[0] + " to the king"
            : "skewers " +
              foe.pos +
              " " +
              hit[0] +
              " and the " +
              hit[1] +
              " behind it",
      );
    } else parts.push(...good.map((x) => it(me, x)));
    // A move that can simply be taken needs the move after it.
    const [, b1, b2] = r.best.pv,
      gift =
        !!b1 &&
        !!b2 &&
        known &&
        !p.board.get(at(m, true)) &&
        at(b1, true) === at(m, true) &&
        at(b2, true) !== at(m, true) &&
        exchange(first, at(m, true)) >= 1,
      then = gift
        ? what(after(first, b1), [b2, ...r.best.pv.slice(3)], best[1])
        : [],
      [main2] = then.filter((x) => sharp.test(x));
    if (main2)
      return (
        sentence(
          head +
            ", even though " +
            mv("b", 1) +
            " takes the " +
            first.board.getRole(at(m, true)),
        ) +
        " " +
        sentence("then " + mv("b", 2) + " " + it(me, main2))
      );
    const text =
        head + (parts.length ? ": it " + reasons(parts.slice(0, 2)) : ""),
      out = [text];
    if (!parts.length) {
      const twin =
        alike(m, first) || prevents(m, first) || simply(p, r.best.pv, me, true);
      if (twin) out[0] += twin;
    }
    // The gain at the end of the line, when the first move does not show it.
    const n = wins ? until(r.best.pv, hoped, 7) : 0,
      clear = parts.some((x) => /^(wins|gets|comes|takes back)/.test(x));
    if (wins && n > 1 && !clear)
      out.push("after " + run("b", 1, n) + " " + wouldHave(hoped.swap));
    const [note] = merits("b").filter(
      (x) =>
        x.weight >= 5 &&
        !(stops && x.weight === 10) &&
        // The gain is told already, and so is castling.
        !(x.weight === 8 && wins && (n > 1 || clear)) &&
        !(/safe/.test(x.text) && /safety/.test(text)),
    );
    if (note)
      out.push(
        out[0] === head
          ? note.text.replace("that also takes", "it takes")
          : note.text,
      );
    if (out.length < 3 && !(wins && n > 1)) {
      const more = sequel("b");
      if (more) out.push(more);
    }
    if (out.length < 3 && !wins) {
      const gain = brings(hoped, done),
        k = gain
          ? [1, 2, 3].find(
              (n) =>
                brings(
                  { ...hoped, q: after(p, ...r.best.pv.slice(0, n)), n: 2 },
                  done,
                ) === gain,
            )
          : 0;
      if (gain && !(/safety/.test(gain) && /safety/.test(out.join())))
        out.push(
          /both bishops/.test(gain)
            ? "that way " + gain.replace(me.low, would(me))
            : (!k
                ? "a few moves on, "
                : k > 1 && !out.some((x, i) => i > 0 && x.includes("[[b1|"))
                  ? "after " + run("b", 1, k) + " "
                  : "") + gain,
        );
    }
    const bare = !parts.some((x) => !/^gives check/.test(x)) && out[0] === text;
    if (bare && out.length === 1 && best[2]) {
      const [, m1, m2] = r.best.pv,
        b1 = after(first, m1);
      // Only a move that goes on with the game, not one that answers a threat.
      if (
        at(m2, true) !== at(m1, true) &&
        !b1.isCheck() &&
        !what(b1, [m2], best[1]).some((x) => /^(save|step|block|take)/.test(x))
      )
        out[0] += ", with " + mv("b", 2) + " to follow";
    }
    if (out.length < 3 && level(r.b) > level(r.a))
      out.push(
        [
          "",
          would(me) + " still be in the game",
          "that would keep the balance",
          would(me) + " keep the better game",
          would(me) + " still be winning",
        ][level(r.b)],
      );
    return once(out).map(sentence).join(" ");
  }

  /** What the reply to the played move cannot do after the better one. */
  function prevents(m: string, first: Chess) {
    const reply = r.actual.pv[1];
    if (!reply || first.isEnd()) return "";
    const from0 = at(reply),
      sq = at(reply, true),
      who = q.board.getRole(from0);
    // The same piece still stands there, but the move is gone.
    if (
      !first.isCheck() &&
      first.board.getRole(from0) === who &&
      first.board.getColor(from0) === enemy &&
      !legal(first).includes(reply) &&
      sq !== to &&
      threatOf(p, enemy)?.uci !== reply
    )
      return sq === at(m, true)
        ? ": it takes that square away from " + foe.pos + " " + who
        : ": it doesn’t allow " + mv("a", 1);
    if (
      threatOf(p, enemy)?.uci !== reply &&
      legal(first).includes(reply) &&
      !first.board.get(sq) &&
      !q.board.get(sq) &&
      exchange(after(first, reply), sq) >= 1 &&
      exchange(after(q, reply), sq) < 1
    )
      return (
        ": now " +
        mv("a", 1) +
        " would just lose " +
        (who === "pawn" ? "a pawn" : foe.pos + " " + who)
      );
    // A piece that stands in the way of a center pawn.
    const own = at(m),
      up = side === "white" ? 8 : -8,
      behind = p.board.get(own - up);
    if (
      rankOf(own, side) === 2 &&
      [3, 4].includes(own % 8) &&
      behind?.role === "pawn" &&
      behind.color === side &&
      p.board.getRole(own) !== "pawn"
    )
      return (
        ": it lets " + me.pos + " " + "abcdefgh"[own % 8] + "-pawn move again"
      );
    return "";
  }
  /** An own piece that is safe only while the moved piece guards it. */
  function leaves() {
    const from = at(move),
      gone = attacks(p.board.get(from)!, from, p.board.occupied)
        .diff(attacks(q.board.get(to)!, to, q.board.occupied))
        .intersect(q.board[side])
        .without(to);
    const z = [...gone]
      .filter(
        (z) =>
          q.board.getRole(z) !== "king" &&
          exchange(q, z) >= 1 &&
          needed(p, from, z),
      )
      .sort(
        (c, d) => worth[q.board.getRole(d)!] - worth[q.board.getRole(c)!],
      )[0];
    return z === undefined ? "" : named(q, z, me);
  }
  /** Two moves with the same idea, and what makes one of them the better one. */
  function alike(m: string, first: Chess) {
    const reply = r.actual.pv[1],
      x = p.board.getRole(at(m))!,
      s1 = at(m, true),
      square = makeSquare(s1);
    if (at(m) !== at(move)) {
      if (s1 !== to || (!taken && (x === "pawn" || role === "pawn"))) return "";
      const kept = leaves();
      return (
        (taken
          ? ". Taking is right, but take with the "
          : ". It’s the right square, but for the ") +
        (x === role ? "other " + x : x) +
        (kept ? ": " + me.pos + " " + role + " still has to guard " + kept : "")
      );
    }
    const hurts = (b: Chess, z: Square) =>
      purpose(b, reply, undefined, true).some(
        (y) =>
          /^(attack|fork|win)/.test(y) &&
          (y.includes(" on " + makeSquare(z)) || at(reply, true) === z),
      );
    if (
      reply &&
      !first.isEnd() &&
      hurts(q, to) &&
      legal(first).includes(reply) &&
      !hurts(first, s1)
    )
      return ": there " + mv("a", 1) + " doesn’t bother the " + x;
    // What it looks at from there, and not from where it went.
    const sight = (b: Chess, z: Square) =>
        attacks(b.board.get(z)!, z, b.board.occupied),
      sees = sight(first, s1).diff(sight(q, to));
    const hits = [...sees.intersect(first.board[enemy])]
        .filter((z) => first.board.getRole(z) !== "king" && weak(first, z))
        .sort(
          (c, d) =>
            worth[first.board.getRole(d)!] - worth[first.board.getRole(c)!],
        )[0],
      keeps = [...sees.intersect(first.board[side])]
        .filter(
          (z) => first.board.getRole(z) !== "king" && needed(first, s1, z),
        )
        .sort(
          (c, d) =>
            worth[first.board.getRole(d)!] - worth[first.board.getRole(c)!],
        )[0];
    const reason = [
      hits !== undefined ? "it looks at " + named(first, hits, foe) : "",
      keeps !== undefined ? "it guards " + named(first, keeps, me) : "",
    ].filter(Boolean);
    return reason.length
      ? ": from " +
          square +
          " " +
          reasons([
            reason[0],
            ...(reason[1] ? [reason[1].replace(/^it /, "")] : []),
          ])
      : "";
  }

  // ---- What to remember. ----
  function lesson() {
    if (!mine || !error || r.forced) return;
    const found = cause(p, r)?.kind;
    if (!found) return;
    // The same slip before, in this game.
    let times = 1;
    if (s.history)
      for (const x of rows.slice(s.from ?? 0, r.i))
        if (
          x &&
          x.white === r.white &&
          /Mistake|Miss|Blunder/.test(x.label) &&
          s.history[x.i] &&
          cause(s.history[x.i], x)?.kind === found
        )
          times++;
    // The advice has to fit what happened, not only the kind of slip.
    const pool = habits[found],
      reply = r.actual.pv[1],
      pick = (list: string[]) => list[(times - 1) % list.length];
    let text = pick(pool);
    if (found === "hung") {
      const left =
        reply &&
        at(reply, true) !== to &&
        attacks(p.board.get(at(move))!, at(move), p.board.occupied).has(
          at(reply, true),
        );
      text = left ? pool[1] : pick(pool.filter((_, i) => i !== 1));
    } else if (
      found === "forked" &&
      reply &&
      q.board.getRole(at(reply)) !== "knight"
    )
      text = pool[1];
    else if (found === "free") {
      const prize = at(r.best.pv[0], true),
        bare =
          !!p.board.get(prize) &&
          p.kingAttackers(prize, enemy, p.board.occupied).isEmpty();
      // A piece with a guard falls to counting, not to looking.
      text = bare
        ? pick(pool.slice(0, 2))
        : worth[p.board.getRole(at(r.best.pv[0]))!] <
            worth[p.board.getRole(prize) || "pawn"]
          ? "When something cheap can take something dear, look at that first. It doesn’t matter how well the piece is guarded."
          : "Count both sides on every piece you attack: how many of mine, how many of theirs. One more attacker is all it takes.";
    } else if (found === "opening") {
      const threat = threatOf(p, enemy),
        before = s.history?.[r.i - 1];
      if (
        threat &&
        threat.kind !== "fork" &&
        threatOf(q, enemy)?.uci === threat.uci &&
        !(before && threatOf(before, enemy)?.uci === threat.uci)
      )
        text = pool[2];
      else if (
        asleep(p, side).length >= 2 &&
        asleep(q, side).length === asleep(p, side).length &&
        !played[0].startsWith("O-O") &&
        !taken
      )
        text = pool[(times - 1) % 2];
      else return;
    }
    return times > 1 && again[found]
      ? "That’s " + again[found](times) + " in this game. " + text
      : text;
  }

  // ---- Putting it together. ----
  const out: string[] = [];
  let point: string | undefined, shown: [string[], string[]] | undefined;
  /** Repeats go, whichever of the two parts they stand in. */
  const parts = ([first, then]: [string[], string[]]): Told[] => {
    const kept = once([...first, ...then]),
      // What stands in both is said where it comes first.
      idea = kept.filter((x) => first.includes(x)),
      rest = kept.filter((x) => !idea.includes(x)),
      text = (list: string[]) => list.map(sentence).join(" ");
    return [
      ...(idea.length ? [{ part: "idea" as const, text: text(idea) }] : []),
      ...(rest.length ? [{ part: "catch" as const, text: text(rest) }] : []),
    ];
  };
  const mate = r.actual.mate;
  if (mate === 1 || q.isCheckmate()) {
    out.push(mine ? "Checkmate, well done" : "Checkmate", net());
    const why = out.filter(Boolean).map(sentence).join(" ");
    return { why, told: [{ part: "idea", text: why }] };
  }
  const last = rows[r.i - 1],
    slipped = last && /Mistake|Blunder/.test(last.label);
  if (r.forced) {
    out.push(
      vary([
        "There’s only one legal move here, so nothing to think about",
        "Forced: no other move is legal",
      ]),
    );
    if (mate && mate < 0)
      out.push(foe.low + " " + foe.have + " mate in " + count(-mate));
    else if (main.length) out.push(act(main));
  } else if (r.label === "Book") {
    if (s.opening) out.push("This is the " + s.opening);
    if (s.note) out.push(s.note);
    else {
      out.push(tellIt(main));
      const [m] = merits();
      if (m) out.push(m.text);
      out.push(sequel("a"));
    }
  } else if (r.label === "Brilliant") {
    brilliant();
  } else if (r.label === "Great") {
    great();
  } else if (mate && mate > 0) {
    out.push(
      tellIt(main),
      // This move is the first of them, and it is on the board already.
      (mate === 2
        ? "Mate comes on the next move"
        : "It’s mate in " + count(mate - 1) + " from here") +
        (mate <= 3 &&
        played.length >= 2 * mate - 1 &&
        /#/.test(played[2 * mate - 2])
          ? ": " + run("a", 1, 2 * mate - 1)
          : ""),
    );
  } else if (
    !wrong.test(r.label) &&
    !(mate && mate < 0 && !(r.best.mate && r.best.mate < 0))
  ) {
    fine();
  } else {
    slip();
  }

  /** How the pieces work together in a mate. */
  function net() {
    const k = q.board.kingOf(enemy)!,
      around = attacks({ role: "king", color: enemy }, k, q.board.occupied),
      open = around.diff(q.board[enemy]),
      without = q.board.occupied.without(k),
      piece = q.board.get(to)!,
      own = attacks(piece, to, without);
    const helps = [...q.board[side]].filter((z) => z !== to);
    const guard = around.has(to)
      ? helps.find((z) =>
          attacks(q.board.get(z)!, z, without.without(to)).has(to),
        )
      : undefined;
    const covers = helps
      .map((z) => ({
        role: q.board.getRole(z)!,
        z,
        squares: [
          ...attacks(q.board.get(z)!, z, without).intersect(open).diff(own),
        ].filter((x) => x !== to),
      }))
      .filter((x) => x.squares.length)
      .sort((x, y) => y.squares.length - x.squares.length)[0];
    const parts: string[] = [];
    if (guard !== undefined)
      parts.push("the " + q.board.getRole(guard) + " protects it");
    if (covers)
      parts.push(
        (covers.z === guard
          ? "also covers "
          : (covers.role === piece.role ? "the other " : "the ") +
            covers.role +
            " covers ") + list(covers.squares.slice(0, 2).map(makeSquare)),
      );
    if (!parts.length)
      return open.isEmpty()
        ? "The king is shut in by its own pieces"
        : "The " + role + " does it all alone";
    return (
      "The " +
      piece.role +
      " gives the check, " +
      (parts.length > 1 && covers?.z === guard
        ? parts.join(" and ")
        : list(parts))
    );
  }
  function offered() {
    if (
      q.isEnd() ||
      role === "pawn" ||
      exchange(q, to) - (taken ? worth[taken] : 0) < 1
    )
      return "";
    const what = " {my} " + role + (taken ? " for " + a(taken) : ""),
      takes = r.actual.pv[1] && at(r.actual.pv[1], true) === to;
    return r.a < 0.45 && (takes ? done.net <= -1 || !done.n : !taken)
      ? takes
        ? "give{s} up" + what
        : "leave{s} {my} " + role + " where it can be taken"
      : "offer{s}" + what;
  }
  function brilliant() {
    const on = given(r),
      line = lines.k,
      end = settle(p, r.acceptance || r.actual.pv),
      sq = on ? at(on) : to;
    out.push(
      on === move.slice(2, 4) || !on
        ? act(["sacrifice{s} {my} " + role + " on " + makeSquare(to)])
        : q.board.getColor(sq) === side
          ? act([
              "leave{s} {my} " +
                q.board.getRole(sq) +
                " on " +
                makeSquare(sq) +
                " to be taken, on purpose",
            ])
          : tellIt(main),
    );
    if (line[2])
      out.push(
        "The point is " +
          mv("k", 1) +
          " " +
          mv("k", 2) +
          (line[2].endsWith("#")
            ? ", and it’s checkmate"
            : mate && mate > 0
              ? ", and mate can’t be stopped"
              : end.net >= 1
                ? ", and in the end " + me.low + " " + verb(me, deal(end.swap))
                : r.a >= 0.6
                  ? ", and " + me.pos + " game is worth more than the piece"
                  : follow3()),
      );
    if (r.acceptance && played[1] && r.actual.pv[1] !== r.acceptance[1])
      out.push(
        foe.low +
          " " +
          (foe.tone.s ? "does" : "do") +
          " better not to take: " +
          mv("a", 1) +
          " is the best answer",
      );
    if (mine)
      out.push(
        vary([
          "That takes courage",
          "Not many players would even look at it",
          "Moves like this win games",
        ]),
      );
  }
  /** What the second move of a sacrifice does. */
  function follow3() {
    const pv = r.acceptance || r.actual.pv,
      [does3] = what(after(p, ...pv.slice(0, 2)), pv.slice(2), lines.k[1]);
    return does3 ? ", which " + it(me, does3) : "";
  }
  /** The one good move, and what happens to the others. */
  function great() {
    const offer = offered();
    out.push(offer ? act([offer]) : tellIt(main));
    const [m] = merits();
    if (m) out.push(m.text);
    if (!offer) out.push(haul());
    const pv = r.second?.pv || [],
      alt = r.second && sans(p, pv)[0],
      worse = r.second ? level(ep(r.second)) : level(r.b - r.gap),
      now = level(r.a);
    // Why the next best one is no good, when one answer shows it.
    let fails = "";
    if (alt && pv[1]) {
      const b = after(p, pv[0]),
        t = at(pv[1], true),
        hit = b.board.getColor(t) === side ? exchange(b, t) : 0,
        won = p.board.getRole(at(pv[0], true)),
        name = sans(p, pv)[1];
      const too =
        !q.isEnd() &&
        q.board.getColor(t) === side &&
        legal(q).includes(pv[1]) &&
        exchange(q, t) >= hit;
      if (r.second!.mate && r.second!.mate < 0) fails = "runs into mate";
      // What falls after both moves tells nothing about this one.
      else if (
        !too &&
        hit - (won ? worth[won] : 0) >= 1 &&
        settle(p, pv).net <= 1 - hit + (won ? worth[won] : 0) &&
        settle(p, pv).net <= -1
      )
        fails =
          "loses " +
          (t === at(pv[0], true) ? "it" : named(b, t, me, false)) +
          " to " +
          name;
      if (/ it /.test(fails))
        fails = fails.replace(" it ", " the " + b.board.getRole(t) + " ");
    }
    if (worse < now)
      out.push(
        "It’s the only move that " +
          [
            "holds out",
            "keeps " + me.obj + " in the game",
            "holds the balance",
            "keeps " + me.pos + " advantage",
            "keeps " + me.obj + " winning",
          ][now] +
          (fails
            ? ". The next best, " + alt + ", " + fails
            : alt
              ? ". After " +
                alt +
                ", the next best, " +
                (worse === 2
                  ? "it would be level"
                  : worse === 3
                    ? would(me) + " only be a bit better"
                    : foe.low +
                      (foe.tone.s ? " would" : "’d") +
                      " be " +
                      (worse === 1 ? "better" : "winning"))
              : ""),
      );
    else if (fails) out.push("The next best, " + alt + ", " + fails);
    else
      out.push("Nothing else comes close" + (alt ? ", not even " + alt : ""));
    if (mine && slipped && last && last.loss > 0.05)
      out.push("Good eye: they gave you a chance, and you took it");
  }
  /** What a line brings in, when the move alone does not tell. */
  function haul() {
    const n =
      done.net >= 2 && !/^(win|get)/.test(main[0] || "")
        ? until(r.actual.pv, done, 3)
        : 0;
    return n > 1
      ? "after " + run("a", 1, n) + " " + dealt(me, done.swap, p)
      : "";
  }
  function fine() {
    const offer = offered(),
      idea = offer ? [offer] : main,
      swap = main.length === 1 && /^take\{s\} back/.test(main[0]),
      notes = merits(),
      full = () => out.filter(Boolean).length >= 3;
    if (r.a < 0.16 && r.best.pv[0] === move && !idea.length && !notes.length) {
      out.push(
        "Nothing really saves " +
          me.obj +
          " any more, but this holds out longest",
      );
      return;
    }
    out.push(tellIt(idea));
    // No move could stop the mate any more, and nothing else counts next to it.
    const n = r.actual.mate && r.actual.mate < 0 ? -r.actual.mate : 0;
    if (n) {
      out.push(
        foe.low +
          " " +
          foe.have +
          " mate in " +
          count(n) +
          (n <= 3 && played.length >= 2 * n && /#/.test(played[2 * n - 1])
            ? ": " + run("a", 1, 2 * n)
            : ""),
      );
      if (mine) out.push("nothing could stop it any more");
      return;
    }
    const before = thread();
    if (before) out[out.length - 1] += before;
    // Something falls all the same, and nobody should hear it from the board.
    const reply = r.actual.pv[1],
      hit = reply && !offer ? q.board.get(at(reply, true)) : undefined,
      cost = settle(p, r.actual.pv, 8, 2);
    if (
      hit?.color === side &&
      at(reply!, true) !== to &&
      cost.n > 0 &&
      cost.n <= 6 &&
      cost.net <= -2
    )
      out.push(
        "but " +
          mv("a", 1) +
          " takes " +
          named(q, at(reply!, true), me) +
          (level(r.a) === 0 ? ", and there’s no saving everything" : ""),
      );
    for (const n of notes.slice(0, 2))
      if (
        n.weight >= 5 ||
        out.filter(Boolean).length < 2 ||
        (n.weight >= 3 && out.filter(Boolean).length < 3)
      )
        out.push(n.text);
    // Where a piece went says something even when the move is about more.
    if (
      known &&
      !offer &&
      idea.length &&
      !q.isCheck() &&
      out.filter(Boolean).length < 3 &&
      p.fullmoves > 12 &&
      !(r.actual.pv[1] && at(r.actual.pv[1], true) === to)
    ) {
      const view = gaze(p, move, me);
      if (
        view &&
        !idea.some((x) => /^(attack|fork|defend|uncover|double)/.test(x))
      )
        out.push("from " + makeSquare(to) + " the " + role + " " + view);
    }
    if (
      offer &&
      known &&
      played[2] &&
      at(r.actual.pv[1], true) === to &&
      (done.n || r.a >= 0.45)
    )
      out.push(
        "if " +
          does(foe, "take{s}") +
          ", " +
          mv("a", 2) +
          " follows" +
          (done.n > 2 && done.net > -1
            ? done.net >= 1
              ? ", and " + me.low + " " + verb(me, "come{s}") + " out ahead"
              : ", and " + me.low + " " + verb(me, "get{s}") + " it all back"
            : done.n > 2 && !/^You give up|^They give up| gives up/.test(out[0])
              ? ", but in the end " + dealt(me, done.swap)
              : ""),
      );
    // An obvious recapture is no trap.
    if (foe === YOU && known && !offer && !/dust/.test(out.join()))
      out.push(haul());
    const bite = r.threat ? settle(q, r.threat.pv) : undefined,
      tempting =
        !!r.threat &&
        !q.isEnd() &&
        (!!q.board.get(at(r.threat.pv[0], true)) ||
          /[+]/.test(lines.t[1] || ""));
    const bait =
      r.threat &&
      lines.t[1] &&
      // A trap needs something to bite on, and something that snaps.
      tempting &&
      (r.threat.mate ||
        (bite!.n && bite!.net <= -1 && bite!.swap.gave.length)) &&
      !(taken && at(r.actual.pv[1] || "a1a1", true) === to);
    if (bait && !full()) {
      const end = bite!;
      out.push(
        "there’s a trap in it too: " +
          mv("t", 1) +
          (r.threat!.mate
            ? " looks natural and runs into mate"
            : " looks natural and loses " +
              bag(end.swap.gave) +
              (end.swap.got.length ? " for " + bag(end.swap.got) : "")),
      );
    }
    // A lesson says by itself what the student plays next.
    else if (!offer && !full() && !(s.mode && foe === YOU)) {
      const more = sequel("a"),
        said = out.join(" ");
      const again =
        (!!played[2] && said.includes(played[2]) && more.includes(played[2])) ||
        (/aking back leaves/.test(said) && /take back/.test(more)) ||
        // The answer is part of the trade that was just added up.
        (/ for /.test(idea[0] || "") && done.n > 1);
      if (!again) out.push(more);
    }
    // Now and then a coach looks up from the move and at the whole board.
    const turn = last && level(last.a) !== level(last.b),
      words = out.filter(Boolean).length;
    if (s.mode) return;
    if (words < 2 || (words < 4 && (turn || p.fullmoves % 5 === 0)))
      out.push(state(!calm(q) && done.n && done.n <= 4 ? done.q : q, r.a));
    // After a trade the question is what is left.
    if (
      (swap || /^trade/.test(main[0] || "")) &&
      out.filter(Boolean).length < 4 &&
      cost.n &&
      !out.some((x) => x.includes("here: "))
    )
      out.push(state(cost.q, r.a, true));
    // One short sentence is no comment. Say at least where the game stands.
    if (out.filter(Boolean).length < 2) {
      const l = level(r.a);
      out.push(
        l === 2
          ? "the game is still level"
          : partyOf(l > 2 ? side : enemy).be +
              (level(r.b) === l ? " still " : " ") +
              (l === 4 || l === 0 ? "winning" : "better") +
              (level(r.b) === l ? "" : " now") +
              // The count is the first reason.
              (calm(q) && ahead(q, l > 2 ? side : enemy)
                ? ": " +
                  lead(
                    partyOf(l > 2 ? side : enemy),
                    ahead(q, l > 2 ? side : enemy),
                  )
                : ""),
      );
    }
    if (mine) out.push(praise(notes[0]));
  }
  /** Whether the student's last move had this one in mind already. */
  function thread() {
    const own = rows[r.i - 2],
      from = s.history?.[r.i - 2];
    if (!mine || !own || !from || s.mode || taken || p.isCheck() || q.isCheck())
      return "";
    // Nobody prepares anything by stepping out of a check.
    if (own.forced || from.isCheck()) return "";
    const { pv } = own.actual;
    if (
      own.label === "Book" ||
      wrong.test(own.label) ||
      pv[2] !== move ||
      // A capture prepares nothing, and neither does a move that this one
      // did not need.
      from.board.get(at(pv[0], true)) ||
      (at(pv[0], true) !== at(move) && legal(from).includes(move))
    )
      return "";
    // The same piece going on its way needs no explaining.
    return at(pv[0], true) === at(move)
      ? ", and that’s where it was heading"
      : ", just as you prepared with " + sans(from, [pv[0]])[0];
  }
  /** A word for the student, when there is a reason for one. */
  function praise(top?: Note) {
    const before = rows[r.i - 2];
    if (
      before &&
      /Mistake|Blunder/.test(before.label) &&
      r.loss <= 0.02 &&
      level(r.a) >= 2
    )
      return "good, you’re back on track";
    let row = 0;
    for (let i = r.i; rows[i] && rows[i].loss <= 0.02; i -= 2)
      if (rows[i].label !== "Book") row++;
    if (row === 6 || row === 10)
      return "that’s " + (row === 6 ? "six" : "ten") + " strong moves in a row";
    return top && top.weight >= 6 && r.label === "Best" && r.i % 3 === 0
      ? ["nicely seen", "that’s how it’s done", "good one"][(r.i / 3) % 3]
      : "";
  }
  /** What the clock says about a costly move. */
  function haste() {
    const t = s.clock;
    if (!t || !error || side !== you) return "";
    const n = Math.max(1, Math.round(t.spent)),
      left =
        t.before >= 90
          ? count(Math.round(t.before / 60)) + " minutes"
          : Math.round(t.before) + " seconds";
    if (t.spent <= limits(t.base, t.plus).fast && t.before >= t.base * PLENTY)
      return (
        "you played it in " +
        count(n) +
        (n > 1 ? " seconds" : " second") +
        " with " +
        left +
        " on the clock, and this was a moment to stop and look"
      );
    if (t.before <= t.base * TROUBLE)
      return (
        "with " +
        left +
        " left that can happen to anyone, so the clock is part of this one"
      );
    return "";
  }
  /** What the other side made of a slip, with the move they really played. */
  function answered(told: string) {
    const next = rows[r.i + 1];
    if (you === undefined || !error || !next || next.forced) return "";
    const uci = next.actual.pv[0],
      reply = r.actual.pv[1],
      same = uci === reply,
      near =
        !!reply &&
        at(uci, true) === at(reply, true) &&
        !!q.board.get(at(reply, true)),
      // It still wins, but there was a mate.
      slow =
        ((next.best.mate || 0) > 0 || (r.actual.mate || 0) < 0) &&
        !((next.actual.mate || 0) > 0),
      san = sans(q, [uci])[0],
      named = told.includes("[[a1|");
    if (!mine) {
      if (next.loss <= 0.02)
        return !same && Math.abs((rows[r.i + 2]?.b ?? r.a) - r.a) > 0.04
          ? ""
          : same
            ? named
              ? vary(["and you found it", "you saw that, and played it"])
              : "you found the answer: " + mv("a", 1)
            : named
              ? "you chose " +
                san +
                " instead, " +
                (slow
                  ? "which still wins, but the mate was there"
                  : "and that’s just as good")
              : "";
      return next.loss > 0.08 && named
        ? near
          ? "you took the right thing in the wrong way with " + san
          : "you played " + san + " instead, so have another look at this one"
        : "";
    }
    return next.label === "Miss" && named
      ? near
        ? "they went for it the wrong way with " + san + ", so you got lucky"
        : "luckily they played " + san + " instead"
      : "";
  }
  function slip() {
    const big = main.filter((x) => loud.test(x) || /^(develop|castle)/.test(x)),
      had =
        r.best.mate && r.best.mate > 0 && !(mate && mate > 0) ? r.best.mate : 0,
      told = trouble().filter(Boolean),
      // A mate that got away needs no second reason, unless it is a real one.
      problem = had && vague ? [] : told;
    point = had
      ? "there was mate " + (had === 1 ? "on the spot" : "in " + count(had))
      : // What they can play now is no answer to "why did it turn?", unless
        // something falls.
        vague && !sharp.test(problem[0] || "")
        ? undefined
        : problem[0];
    if (had)
      out.push(
        me.low +
          " had mate " +
          (had === 1 ? "on the spot" : "in " + count(had)) +
          ", and this isn’t it",
      );
    // Only somebody who could have stood better let something go.
    else if (r.label === "Miss" && level(r.b) >= 3)
      out.push(
        you === undefined
          ? "the move before was a mistake, and this lets it go"
          : mine
            ? vary([
                "they’d just slipped, and this was the moment to punish it",
                "their last move was a mistake, and there was " +
                  (hoped.n && hoped.net >= 1
                    ? "something to win"
                    : "a chance to take over"),
              ])
            : vary([
                "you’d just slipped, and they let you off",
                "lucky for you: your last move was a mistake, and they let it go",
              ]),
      );
    // A sentence that begins with the answer needs the move before it.
    const bare =
      !!problem[0] &&
      !had &&
      r.label !== "Miss" &&
      /^(\[\[|after|it (gives|allows|runs)|you can answer|they answer|(White|Black) answers)/.test(
        problem[0],
      );
    const idea =
        bare && !big.length
          ? tellIt(main)
          : big.length &&
              !had &&
              r.label !== "Miss" &&
              !/^you take the right|^they take the right/.test(problem[0] || "")
            ? act(big.slice(0, 1))
            : "",
      low =
        idea &&
        (/^(White|Black)/.test(idea)
          ? idea
          : idea[0].toLowerCase() + idea.slice(1));
    if (problem.length && idea)
      out.push(
        (mine
          ? vary([
              /castle|check/.test(low)
                ? idea + ", but "
                : "I see the idea: " + low + ". But ",
              idea + ", and that looks natural, but ",
              "it’s tempting, because " + low + ". But ",
              idea + ", but ",
            ])
          : idea + ", but ") + problem[0],
      );
    else
      out.push(
        problem[0] ||
          (idea || tellIt(main)) +
            vary([
              ", but there was something better",
              ", but there was a stronger move",
            ]),
      );
    const intro = out.slice(0, -1),
      aim = idea || (intro.length ? "" : tellIt(main));
    shown = [
      [...intro, aim],
      problem.length
        ? [problem[0].replace(/^it (?=gives|allows|runs)/, played[0] + " ")]
        : ["there was something better"],
    ];
    // After a sentence about the move before, "it" would be that one.
    const k = out.length - 1;
    if (k > 0 && /^it (gives|allows|runs)/.test(out[k]))
      out[k] = out[k].replace("it", played[0]);
    out.push(...problem.slice(1));
    if (s.mode) {
      return;
    }
    const from = out.length - problem.slice(1).length;
    // First where the game stands after the move, then what came of it.
    if (!mine && !mate && !had) {
      const danger = merits().find((x) => /^watch out/.test(x.text));
      if (danger) out.push(danger.text);
    }
    const text = out.join(" ");
    if (!/\bmate\b|game is over/.test(text)) out.push(swing());
    out.push(answered(text));
    out.push(haste());
    shown[1].push(...out.slice(from));
  }

  // Something is always said, even about a small move.
  if (!out.some(Boolean))
    out.push(deeds.length ? act(deeds) : simply(p, r.actual.pv, me));
  const show =
    r.best.pv[0] !== move &&
    r.label !== "Book" &&
    !r.forced &&
    (r.loss > 0.02 ||
      !!(r.best.mate && r.best.mate > 0 && !(mate && mate > 0)));
  return {
    why: once(out).map(sentence).join(" "),
    // The first sentence of praise is about the move, the rest says why.
    told: parts(shown ?? [out.slice(0, 1), out.slice(1)]),
    better: show ? sentence(stronger()) : undefined,
    tip: lesson(),
    point,
    plan: r.label === "Book" ? s.plan : undefined,
  };
}
