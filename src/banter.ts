// When an opponent speaks during a game, and about what. What it says about
// the board is read from the moves. What it says about its own chances comes
// from the search it ran for its move, see Mood. The words are in lines.ts.
import type { Chess } from "chessops/chess";
import type { Color as Side, Role } from "chessops/types";
import { attacks } from "chessops/attacks";
import { parseSquare } from "chessops/util";
import { exchange, material, upper } from "./explain";
import { chance } from "./human";
import { turn, viewMatch, type Match } from "./match";
import { isMirror, kin, rivals, type Rival } from "./rivals";
import type { Mood } from "./shared";
import { common, own, type Kind } from "./lines";
import { count } from "./sense";

/** An earlier game against this opponent, from the player's side. */
export type Past = "won" | "lost" | "drawn";
/** What it remembers of the game before this one. */
export type Meeting = {
  result: Past;
  /** How it ended, in the words of match.ts. */
  how: string;
  /** The number of the last move. */
  moves: number;
  opening?: string;
};
export type Memory = {
  /** Lines used in this game, oldest first. */
  said: string[];
  /** Things it only says once. */
  once: Set<Kind>;
  /** How many moves were on the board when it last spoke. */
  spoke: number;
  /** Moves the player took back. */
  backs: number;
  /** Checks it has remarked on. */
  checks: number;
  /** Times it has waited for the player. */
  waits: number;
  /** What its search saw, by the number of moves played before that turn. */
  moods: Map<number, Mood>;
  /** The material balance it has already reacted to. */
  mark: number;
  /** A capture of its own that can still be answered on the same square. */
  owed?: { piece: Role; square: number };
  /** The opening it has named. */
  opening?: string;
  /** Whether it last called itself ahead (1) or behind (-1). */
  standing: number;
  /** The number of moves when it last spoke about its chances. */
  felt: number;
};
export type About = {
  /** Earlier results against this opponent, oldest first. */
  past?: Past[];
  last?: Meeting;
  /** The name of the opening after these moves. */
  title?: (sans: string[]) => string | undefined;
};
/** What a line needs filled in. The family is the opening it then knows. */
type Fill = {
  piece?: string;
  opening?: string;
  next?: string;
  family?: string;
  n?: string;
};

const other = (c: Side): Side => (c === "white" ? "black" : "white");
const sideOf = (m: Match): Side => (m.side === "White" ? "black" : "white");
const worth: Record<Role, number> = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 0,
};
/** A number from 0 to 1 that is always the same for the same text. */
function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function remember(m: Match): Memory {
  return {
    said: [],
    once: new Set(),
    spoke: m.moves.length,
    backs: 0,
    checks: 0,
    waits: 0,
    moods: new Map(),
    mark: material(viewMatch(m).p, sideOf(m)),
    standing: 0,
    felt: -9,
  };
}
/** The four lines in the roster count as the opponent's own. */
function mine(bot: Rival, kind: Kind) {
  const voice = own[kin(bot.id)] || {};
  const extra =
    kind === "hello"
      ? // An introduction that reacts to a move is no greeting.
        Object.values(voice).flat().includes(bot.intro)
        ? []
        : [bot.intro]
      : kind === "check"
        ? [bot.check]
        : kind === "take"
          ? [bot.capture]
          : kind === "endgame"
            ? [bot.endgame]
            : [];
  return [...(voice[kind] || []), ...extra];
}
/** Every line an opponent has for one occasion, its own ones first. */
export const linesFor = (bot: Rival, kind: Kind) => [
  ...mine(bot, kind),
  ...common[kind],
];
function speak(
  bot: Rival,
  kind: Kind,
  m: Match,
  memory: Memory,
  fill: Fill = {},
) {
  const voice = mine(bot, kind),
    // Its own lines are three times as likely as the ones everybody has, and
    // it always introduces itself in its own words.
    all =
      kind === "hello" && voice.length
        ? voice
        : [...voice, ...voice, ...voice, ...common[kind]],
    recent = memory.said.slice(-12);
  const pool = [
    all.filter((t) => !memory.said.includes(t)),
    all.filter((t) => !recent.includes(t)),
  ].find((x) => x.length);
  // Rather nothing than the same line again.
  if (!pool) return;
  const key = [m.id, m.moves.length, kind, memory.said.length].join("|");
  const text = pool[Math.floor(hash(key) * pool.length)];
  memory.said.push(text);
  memory.spoke = m.moves.length;
  const words = text.replace(/\{(\w+)\}/g, (_, k: string) =>
    // Names from the opening list come with straight apostrophes.
    (fill[k as keyof Fill] ?? "").replaceAll("'", "’"),
  );
  return upper(words);
}
/** How many games in a row ended the same way, up to the last one. */
function run(past: Past[]) {
  const last = past.at(-1),
    other = past.findLastIndex((x) => x !== last);
  return past.length - 1 - other;
}
/** Something it still knows of the games before this one. */
function recall(
  bot: Rival,
  m: Match,
  memory: Memory,
  past: Past[],
  last?: Meeting,
) {
  const row = run(past);
  if (row >= 3 && past.at(-1) !== "drawn" && hash(m.id + "|row") < 0.6)
    return speak(
      bot,
      past.at(-1) === "won" ? "streakYou" : "streakMe",
      m,
      memory,
      { n: count(row) },
    );
  const kind: Kind | undefined =
    last?.how === "Checkmate"
      ? last.result === "won"
        ? "youMated"
        : "iMated"
      : last?.how === "Resignation" && last.result === "lost"
        ? "youResigned"
        : undefined;
  if (kind && hash(m.id + "|recall") < 0.6)
    return speak(bot, kind, m, memory, { n: String(last!.moves) });
}

/** The first thing an opponent says when the board comes up. */
export function greet(
  bot: Rival,
  m: Match,
  memory: Memory,
  past: Past[] = [],
  before?: Meeting,
) {
  const last = past.at(-1);
  if (!m.moves.length && last) {
    const known = recall(bot, m, memory, past, before);
    if (known) return known;
  }
  const kind: Kind =
    m.moves.length === (m.from ?? m.book)
      ? "here"
      : m.moves.length
        ? "resume"
        : !last
          ? "hello"
          : hash(m.id + "|hello") < 0.6
            ? last === "won"
              ? "revenge"
              : last === "lost"
                ? "rematch"
                : "again"
            : hash(m.id + "|other") < 0.5
              ? "again"
              : "hello";
  return speak(bot, kind, m, memory) || bot.intro;
}

function farewell(bot: Rival, m: Match, memory: Memory, past: Past[]) {
  const end = m.end!,
    late = end.reason.startsWith("Time out");
  let kind: Kind;
  if (end.result === "1/2-1/2")
    kind =
      end.reason !== "Stalemate"
        ? end.reason === "Draw agreed"
          ? m.asked === m.moves.length
            ? "agreed"
            : "agree"
          : "draw"
        : viewMatch(m).p.turn === sideOf(m)
          ? "stalemateLucky"
          : "stalemateSad";
  else if ((end.result === "1-0") === (m.side === "Black"))
    kind =
      end.reason === "Resignation" ? "wonResign" : late ? "wonTime" : "won";
  else {
    const wins = past.filter((x) => x === "won").length,
      // Nobody is waiting behind the one at the student's own level.
      next = isMirror(bot.id) ? undefined : rivals[rivals.indexOf(bot) + 1];
    if (end.reason === "Resignation") return speak(bot, "resigns", m, memory);
    kind = late
      ? "lostTime"
      : !wins
        ? "lostFirst"
        : wins >= 2 && next && hash(m.id + "|up") < 0.6
          ? "moveUp"
          : "lost";
    if (kind === "moveUp")
      return speak(bot, kind, m, memory, { next: next!.name });
  }
  return speak(bot, kind, m, memory);
}

type Step = {
  to: number;
  role: Role;
  took?: Role;
  check: boolean;
  castle: boolean;
  promo: boolean;
};
function step(before: Chess, move: string, san: string): Step {
  const from = parseSquare(move.slice(0, 2))!,
    to = parseSquare(move.slice(2, 4))!,
    role = before.board.getRole(from)!,
    there = before.board.get(to);
  return {
    to,
    role,
    took:
      there && there.color !== before.turn
        ? there.role
        : // En passant lands on an empty square.
          role === "pawn" && (from & 7) !== (to & 7)
          ? "pawn"
          : undefined,
    check: /[+#]/.test(san),
    castle: san.startsWith("O-O"),
    promo: san.includes("="),
  };
}
/** One piece attacking two things that are worth taking. */
function forks(p: Chess, me: Side, s: number) {
  const piece = p.board.get(s);
  if (!piece || piece.color !== me || /queen|king/.test(piece.role))
    return false;
  // A piece that can simply be taken is no fork.
  if (exchange(p, s) > 0) return false;
  const turned = p.clone();
  turned.turn = me;
  turned.epSquare = undefined;
  let hits = 0;
  for (const t of attacks(piece, s, p.board.occupied).intersect(
    p.board[other(me)],
  )) {
    const role = p.board.getRole(t)!;
    if (role === "king" || (role !== "pawn" && exchange(turned, t) > 0)) hits++;
  }
  return hits >= 2;
}
/** Pieces of both sides, without pawns and kings. */
export function heavy(p: Chess) {
  let sum = 0;
  for (const [, piece] of p.board)
    if (piece.role !== "pawn") sum += worth[piece.role];
  return sum;
}
const order: Kind[][] = [
  ["queen", "myQueen"],
  ["mate", "doomed"],
  ["youPromote", "promote"],
  ["free", "ouch", "planned"],
  ["surprise", "relief", "regret", "gift"],
  ["queensOff"],
  ["ahead", "behind", "backIn", "slipped"],
  ["fork"],
  ["sameOpening", "favorite", "gambit", "opening"],
  ["endgame"],
  ["checked", "check"],
  ["castle", "youCastle"],
  ["trade", "pawn", "take", "pawnDown"],
  ["idle"],
];
const rank = (kind: Kind) => order.findIndex((row) => row.includes(kind));
const feelings: Kind[] = ["surprise", "relief", "regret", "gift"];

/**
 * What the opponent says after `before` became `now`, if anything. It speaks
 * when it has moved, when the game ends and when a move is taken back.
 */
export function react(
  bot: Rival,
  before: Match,
  now: Match,
  memory: Memory,
  about: About = {},
): string | undefined {
  const n = now.moves.length,
    me = sideOf(now);
  if (now.end)
    return before.end
      ? undefined
      : farewell(bot, now, memory, about.past || []);
  if (n < before.moves.length) {
    // A move was taken back. What it saw after that point never happened.
    for (const k of memory.moods.keys()) if (k >= n) memory.moods.delete(k);
    memory.mark = material(viewMatch(now).p, me);
    memory.owed = undefined;
    memory.spoke = Math.min(memory.spoke, n);
    memory.backs++;
    return memory.backs === 1
      ? speak(bot, "takeback", now, memory)
      : memory.backs % 2
        ? speak(bot, "takebacks", now, memory)
        : undefined;
  }
  // Nothing new, or the player has just moved and the opponent is thinking.
  if (n === before.moves.length || turn(now) !== now.side) return;
  const gap = n - memory.spoke,
    roll = (salt: string) => hash([now.id, n, salt].join("|"));
  const pass = (kind: Kind, tier: number) =>
    tier === 1 ||
    (tier === 2
      ? roll(kind) < (gap >= 4 ? 0.85 : 0.45)
      : gap >= 4 && roll(kind) < (gap >= 6 ? 0.5 : 0.25));
  const found = notice(bot, now, memory, about);
  // Its greeting stays up when it is the one to begin from a position.
  if (n - 1 === (now.from ?? now.book)) return;
  for (const [kind, tier, fill] of found) {
    if (!pass(kind, tier)) continue;
    const text = speak(bot, kind, now, memory, fill);
    if (!text) continue;
    if (["mate", "doomed", "endgame", "favorite", "sameOpening"].includes(kind))
      memory.once.add(kind);
    if (fill?.family) memory.opening = fill.family;
    if (kind === "check") memory.checks++;
    if (feelings.includes(kind)) memory.felt = n;
    if (kind === "ahead") memory.standing = 1;
    if (kind === "behind") memory.standing = -1;
    if (kind === "backIn" || kind === "slipped") memory.standing = 0;
    return text;
  }
}

/**
 * What stands out after the opponent's move, the most important first, and
 * how often each is worth a word: 1 always, 2 most of the time, 3 now and
 * then. The opponent also takes stock of the material here.
 */
export function notice(
  bot: Rival,
  now: Match,
  memory: Memory,
  about: About = {},
) {
  const n = now.moves.length,
    me = sideOf(now);
  const { p, history, notation } = viewMatch(now);
  const b = step(history[n - 1], now.moves[n - 1], notation[n - 1]),
    a =
      n > 1
        ? step(history[n - 2], now.moves[n - 2], notation[n - 2])
        : undefined;
  const gap = n - memory.spoke,
    roll = (salt: string) => hash([now.id, n, salt].join("|"));
  const found: [Kind, number, Fill?][] = [];
  const add = (kind: Kind, tier: number, fill?: Fill) =>
    found.push([kind, tier, fill]);

  // Its own view of the game, from the search behind its last two moves.
  const mood = memory.moods.get(n - 1),
    last = memory.moods.get(n - 3),
    here = mood && chance(mood.top),
    kept = mood && chance(mood.picked),
    hoped = last && chance(last.picked),
    slip = last ? chance(last.top) - hoped! : 0;

  // Material. A capture that can be answered on the same square is not won
  // yet, so the opponent waits a move before it counts it.
  const bal = material(p, me),
    owed = memory.owed,
    answered = !!owed && !!a?.took && a.to === owed.square;
  let piece = b.took,
    square = b.to,
    back = 0;
  if (b.took) back = Math.max(0, exchange(p, b.to));
  else if (owed && !answered) {
    // Nobody took back. Once its piece has left that square, it is safe.
    piece = owed.piece;
    square = owed.square;
    if (p.board.get(square)?.color === me)
      back = Math.max(0, exchange(p, square));
  }
  const up = bal - back - memory.mark,
    down = memory.mark - bal,
    swap =
      a?.took && b.took && a.to === b.to
        ? [a.took, b.took]
        : answered
          ? [a!.took!, owed!.piece]
          : undefined;
  if (swap && !back && Math.abs(bal - memory.mark) <= 1) {
    if (swap[0] === "queen" && swap[1] === "queen") add("queensOff", 1);
    else
      add(
        // When it made the last capture, it may also speak of that.
        b.took && roll("how") < 0.4 ? "take" : "trade",
        swap[1] === "pawn" ? 3 : 2,
      );
  } else if (piece && up >= 1) {
    // What it gave up on the way: a piece for a pawn is as good as free.
    const gave = swap ? worth[swap[0]] : 0;
    if (piece === "queen" && up >= 4) add("queen", 1);
    else if (up >= 2 && gave <= 1 && worth[piece] >= 3)
      add("free", 1, { piece });
    else add(piece === "pawn" ? "pawn" : "take", 2);
  } else if (a?.took && down >= 1) {
    // Nothing to mourn when it gave the material up on purpose: its last
    // move was no mistake, and it stands as well as it expected to.
    // Far ahead, the scores stop telling a gift from a blunder, so there
    // only a forced mate counts as a plan.
    const meant =
      !!mood &&
      !!last &&
      last.top - last.picked <= 60 &&
      mood.top >= last.picked - 60 &&
      (Math.abs(last.picked) < 1150 || last.picked >= 1300) &&
      here! >= 0.45;
    if (down < 2) add("pawnDown", 3);
    else if (meant) add("planned", 1);
    else if (a.took === "queen" && down >= 4) add("myQueen", 1);
    else add("ouch", down >= 3 ? 1 : 2, { piece: a.took });
  } else if (b.took && !back) add("take", 3);
  memory.owed = piece && back > 0 && up < 1 ? { piece, square } : undefined;
  if (!memory.owed) memory.mark = bal;

  if (a?.promo) add("youPromote", 1);
  if (b.promo) add("promote", 1);

  if (mood && here !== undefined && kept !== undefined) {
    // Only short mates, the kind a person sees coming.
    if (mood.picked >= 1450 && !memory.once.has("mate")) add("mate", 1);
    if (mood.top <= -1460 && !memory.once.has("doomed")) add("doomed", 1);
    // A beginner rarely notices what just changed. A master always does.
    const notices =
      roll("notice") <
      0.25 + 0.75 * Math.min(1, Math.max(0, (bot.elo - 450) / 2050));
    if (hoped !== undefined && notices && n - memory.felt >= 4) {
      // It is only pleased about a chance that its own move also takes.
      const worse = here - hoped,
        better = kept - hoped;
      if (worse <= -0.2) add("surprise", 1);
      else if (slip >= 0.15) {
        // Its last move was a mistake. Did the player make use of it?
        if (better >= 0.12) add("relief", 1);
        else if (worse < 0.08) add("regret", 1);
      } else if (better >= 0.2) add("gift", 1);
    }
    if (n >= 16) {
      if (memory.standing <= 0 && kept >= 0.8) add("ahead", 1);
      else if (memory.standing >= 0 && here <= 0.2) add("behind", 1);
      else if (memory.standing < 0 && kept >= 0.42) add("backIn", 1);
      else if (memory.standing > 0 && here <= 0.58) add("slipped", 1);
    }
  }

  if (!b.castle && forks(p, me, b.to)) add("fork", 2);

  const name = n >= 4 && n <= 30 ? about.title?.(notation) : undefined;
  if (name) {
    const family = name.split(":")[0],
      // A gambit is named after its pawn. The Queen's Gambit gives nothing.
      wild = name
        .split(/[:,] /)
        .find(
          (x) => /Gambit(?! Declined)/.test(x) && !/Queen.s Gambit/.test(x),
        );
    const liked =
      n <= 12 &&
      !memory.once.has("favorite") &&
      bot.lines.some((line) => {
        const sans = line.split(" "),
          k = Math.min(sans.length, notation.length);
        return k >= 3 && sans.slice(0, k).every((x, i) => x === notation[i]);
      });
    const again =
      family === about.last?.opening && !memory.once.has("sameOpening");
    if (family !== memory.opening && !/Pawn (Game|Opening)/.test(family))
      add(
        again
          ? "sameOpening"
          : liked
            ? "favorite"
            : wild
              ? "gambit"
              : "opening",
        memory.opening ? 3 : 1,
        { opening: (!liked && !again && wild) || family, family },
      );
  }
  if (!memory.once.has("endgame") && heavy(p) <= 26) add("endgame", 1);
  if (a?.check) add("checked", 2);
  if (b.check) add("check", memory.checks < 2 ? 2 : 3);
  if (b.castle) add("castle", 2);
  if (a?.castle) add("youCastle", 3);
  // A few quiet moves in a row, and it starts thinking aloud.
  const quiet = !b.took && !a?.took && !b.check && !a?.check;
  if (quiet && gap >= 8 + Math.floor(roll("wait") * 5)) add("idle", 1);

  return found.sort((x, y) => rank(x[0]) - rank(y[0]));
}

/** What an opponent says about a draw: it would rather play on, or offers one. */
export const onDraw = (
  bot: Rival,
  kind: "refuse" | "playOn" | "tooSoon" | "offer",
  m: Match,
  memory: Memory,
) => speak(bot, kind, m, memory);

/** Things the clock brings up: a long think, or time running out. */
export function nudge(
  bot: Rival,
  m: Match,
  memory: Memory,
  kind: "slow" | "hurry" | "rush",
) {
  if (m.end || (kind === "slow" ? memory.waits >= 2 : memory.once.has(kind)))
    return;
  if (kind === "slow") memory.waits++;
  else memory.once.add(kind);
  return speak(bot, kind, m, memory);
}
