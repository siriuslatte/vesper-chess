// Guess the move: famous games, played again from the winner's side. What a
// guess is worth, what the coach says about the master's move, and what is
// kept of it all.
import type { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import games from "../assets/classics.json";
import { explain, purpose, quiet, reasons, say, tones } from "./explain";
import { INITIAL_FEN, legal, play, position, terminal, uci } from "./game";
import {
  classify,
  compare,
  facts,
  labels,
  obvious,
  taking,
  type Row,
} from "./review";
import { defaults, type Ask, type Search } from "./shared";
export type Classic = {
  id: string;
  white: string;
  black: string;
  year: number;
  event: string;
  winner: "white" | "black";
  opening: string;
  /** The whole game as it is written, "e4 e5 Nf3". */
  moves: string;
  /** Half-moves that are known opening. The student goes on from there. */
  from: number;
  /** Half-moves before the most famous move of the game. */
  key: number;
};
/** From the oldest to the latest, as they stand on the shelf. */
export const classics = games as Classic[];
export type Score = {
  points: number;
  of: number;
  /** Moves of the master the student found. */
  found: number;
  moves: number;
};
type Loaded = {
  /** Every position of the game, the first one before any move. */
  at: Chess[];
  ucis: string[];
  sans: string[];
};
const loaded = new Map<string, Loaded>();
/** The positions of a game, worked out once. */
export function unroll(c: Classic): Loaded {
  const known = loaded.get(c.id);
  if (known) return known;
  const p = position(INITIAL_FEN),
    out: Loaded = { at: [p.clone()], ucis: [], sans: [] };
  for (const text of c.moves.split(" ")) {
    const move = parseSan(p, text);
    if (!move) throw Error("Bad move " + text + " in " + c.id);
    const m = uci(p, move);
    out.sans.push(play(p, m));
    out.ucis.push(m);
    out.at.push(p.clone());
  }
  loaded.set(c.id, out);
  return out;
}
/** How many moves the student has to find in a game. */
export const length = (c: Classic) =>
  Math.ceil((unroll(c).ucis.length - c.from) / 2);
/** The half-moves already played when the student's nth move is due. */
export const plyOf = (c: Classic, turn: number) => c.from + 2 * turn;
// Names that do not end with the family name.
const family: Record<string, string> = {
  "Bai Jinshi": "Bai",
  "Curt von Bardeleben": "Bardeleben",
  "Ding Liren": "Ding",
  "Gukesh Dommaraju": "Gukesh",
  "Hou Yifan": "Hou",
  "Mir Sultan Khan": "Sultan Khan",
  "Wei Yi": "Wei",
};
export const surname = (name: string) =>
  family[name] || name.split(" ").at(-1)!;
/** The one whose moves are to be guessed. */
export const master = (c: Classic) => surname(c[c.winner]);
/** What the master's own move earns. */
export const full = 10;
/** One move of the student. Empty when they asked to see the master's. */
export type Turn = {
  move: string;
  points: number;
  label: string;
  /** What the move gives away, as the review counts it. */
  loss: number;
};
/**
 * Points for a guess. A move that keeps as much as the master's is nearly as
 * good, whatever the engine would have preferred to both.
 */
export function points(
  found: boolean,
  mine: { loss: number; a: number },
  theirs: { a: number },
) {
  const [same, good, fair] = defaults.cuts;
  return found
    ? full
    : mine.loss <= same || mine.a >= theirs.a
      ? 8
      : mine.loss <= good
        ? 5
        : mine.loss <= fair
          ? 2
          : 0;
}
/**
 * The check has something against a move. The label weighs the loss for a
 * player, so it may find fault where the loss itself is small.
 */
export const faulty = (x: { loss: number; label?: string }) =>
  x.loss > defaults.cuts[1] ||
  ["Inaccuracy", "Mistake", "Miss", "Blunder"].includes(x.label || "");
/** The size of a search. Small enough to be done before the student is. */
const budget = 150000;
/** Asks the engine once for each question of a game, however often it is put. */
export function remember(ask: Ask): Ask {
  const kept = new Map<string, Promise<Search>>();
  return (q) => {
    const key = [q.root.moves.join(" "), q.pv, q.only].join();
    let answer = kept.get(key);
    if (!answer) {
      answer = ask(q);
      kept.set(key, answer);
      // The next one who asks may have more luck.
      answer.catch(() => kept.delete(key));
    }
    return answer;
  };
}
/** The review's view of one move in a game. */
export async function look(c: Classic, ply: number, move: string, ask: Ask) {
  const { at, ucis } = unroll(c),
    root = { fen: INITIAL_FEN, moves: ucis.slice(0, ply) },
    history = at.slice(0, ply + 1);
  const { p, ...v } = await compare(root, move, "sf", budget, ask, {
    p: at[ply],
    history,
  });
  const f = facts(p, v.actual.pv, at[ply - 1]),
    before = ucis[ply - 1],
    next = p.clone();
  play(next, move);
  // Nobody takes a piece any more once the game is over.
  const sac = f.sac && !terminal(next, [...history, next]);
  const row: Row = {
    ...v,
    i: ply,
    white: p.turn === "white",
    engine: "sf",
    budget,
    refined: true,
    label: "",
    phase: p.board.occupied.size() <= 12 ? "Endgame" : "Middlegame",
    tags: f.tags,
    marks: f.marks,
    cost: f.cost,
    // Taking back is necessary, but not a find.
    routine:
      f.san.includes("x") &&
      !!before &&
      before.slice(2, 4) === move.slice(2, 4) &&
      at[ply - 1].board.occupied.size() > at[ply].board.occupied.size(),
    easy: obvious(p, move),
  };
  row.label = classify(row, undefined, false, 1500, defaults, sac);
  if (row.label === "Brilliant") {
    const after = { fen: INITIAL_FEN, moves: [...root.moves, move] };
    row.acceptance = await taking(after, p, row, ask, at[ply - 1]);
  }
  return row;
}
/** Judges a guess against the move that was played in the game. */
export async function judge(
  c: Classic,
  ply: number,
  move: string,
  ask: Ask,
): Promise<{ turn: Turn; played: Row }> {
  const real = unroll(c).ucis[ply],
    played = await look(c, ply, real, ask);
  if (!move) return { turn: { move, points: 0, label: "", loss: 0 }, played };
  const mine = move === real ? played : await look(c, ply, move, ask),
    earned = points(move === real, mine, played);
  return {
    turn: {
      move,
      points: earned,
      // No reproach for a slip the master made as well.
      label: move !== real && earned >= 8 && faulty(mine) ? "" : mine.label,
      loss: Math.round(mine.loss * 1000) / 1000,
    },
    played,
  };
}
/** The master's move wears its badge only where the check agrees with it. */
export const badgeOf = (row: Row) => (faulty(row) ? undefined : row.label);
/**
 * One short sentence about the master's move, or nothing when there is
 * nothing to say that the board would show.
 */
export function reason(c: Classic, row: Row, found: boolean) {
  const { at, ucis, sans } = unroll(c),
    p = at[row.i],
    move = ucis[row.i],
    before = sans[row.i - 1];
  const who = found ? "You" : master(c),
    tone = found ? tones.you : tones.it,
    does = purpose(p, move, before);
  const act = (what: string[]) =>
      who + " " + reasons(what.map((x) => say(x, tone))) + ".",
    // "Attacks the knight and saves the knight" leaves one wondering.
    tidy = (text: string) =>
      text.replace(/\b(a|the) (\w+) and \w+ the \2\.$/, "$1 $2.");
  // Where the check disagrees with the master, only the board speaks.
  if (row.loss > defaults.cuts[1]) return does.length ? tidy(act(does)) : "";
  const said = explain(
    p,
    row,
    before,
    undefined,
    undefined,
    found ? p.turn : undefined,
  ).why.split(/(?<=\.) (?=\S)/);
  if (!found)
    said.forEach((text, i) => {
      // "Keeps White winning" is about the master too.
      const side = p.turn === "white" ? /\bWhite\b/ : /\bBlack\b/;
      said[i] = text.replace(/^This(?= )/, who).replace(side, who);
    });
  // A sacrifice and what follows from it belong together.
  if (row.label === "Brilliant" && said[1])
    return said[0].slice(0, -1) + ": a" + said[1].slice(1);
  // A pawn under attack says little next to what else the move does, and
  // "You improve your knight" would be true of any move.
  const first = tidy(said[0]),
    plain = first === act(["attack{s} {op} pawn"]),
    more = does.slice(1).filter((x) => !x.includes("king")),
    filler = !does.length && said[0].includes(say(quiet(p, move), tone));
  // Being the only good move says more than a check or a small threat.
  const small = row.label === "Great" && !/ (offer|win|fork)/.test(said[0]);
  if (said[1] && (filler || plain || small)) return said[1];
  if (plain) return more.length ? act(more) : "";
  return filler ? "" : first;
}
/** The total of some moves. */
export function total(c: Classic, turns: Turn[]): Score {
  const { ucis } = unroll(c);
  return {
    points: turns.reduce((s, t) => s + t.points, 0),
    of: turns.length * full,
    found: turns.filter((t, i) => t.move === ucis[plyOf(c, i)]).length,
    moves: turns.length,
  };
}
export const share = (s: Score) =>
  s.of ? Math.round((100 * s.points) / s.of) : 0;
/**
 * The moves worth another look: the finest move of the master the student
 * found, and the guess that gave the most away.
 */
export function moments(c: Classic, turns: Turn[]) {
  const { ucis } = unroll(c),
    rank = (i: number) =>
      (plyOf(c, i) === c.key ? -1 : 0) + 2 * labels.indexOf(turns[i].label);
  const all = turns.map((_, i) => i),
    best = all
      .filter((i) => turns[i].move === ucis[plyOf(c, i)])
      .sort((a, b) => rank(a) - rank(b))[0],
    worst = all
      .filter((i) => turns[i].move && turns[i].points <= 5)
      .sort((a, b) => turns[b].loss - turns[a].loss)[0];
  return { best, worst };
}
/** What is saved of a game. All moves are in once it is finished. */
export type Kept = { turns: Turn[]; best?: Score; plays: number };
export type Shelf = Record<string, Kept>;
const number = (x: unknown) =>
  typeof x === "number" && Number.isFinite(x) ? x : 0;
/** The saved games, without anything that no longer fits them. */
export function readShelf(text: string | null): Shelf {
  const out: Shelf = {};
  try {
    const saved = JSON.parse(text || "{}");
    for (const c of classics) {
      const k = saved[c.id];
      if (!k || typeof k !== "object") continue;
      const { at } = unroll(c),
        turns: Turn[] = [];
      for (const t of Array.isArray(k.turns) ? k.turns : []) {
        const p = at[plyOf(c, turns.length)];
        // A move that is not possible here belongs to another version.
        if (
          turns.length >= length(c) ||
          typeof t?.move !== "string" ||
          (t.move && !legal(p).includes(t.move))
        )
          break;
        turns.push({
          move: t.move,
          points: number(t.points),
          label: labels.includes(t.label) ? t.label : "",
          loss: number(t.loss),
        });
      }
      out[c.id] = {
        turns,
        plays: number(k.plays),
        ...(k.best &&
          number(k.best.of) > 0 && {
            best: {
              points: number(k.best.points),
              of: number(k.best.of),
              found: number(k.best.found),
              moves: number(k.best.moves),
            },
          }),
      };
    }
  } catch {}
  return out;
}
export const state = (c: Classic, k?: Kept) =>
  !k?.turns.length ? "new" : k.turns.length < length(c) ? "open" : "done";
/** The shelf with one more move, and with the result after the last one. */
export function answered(shelf: Shelf, c: Classic, turn: Turn): Shelf {
  const old = shelf[c.id] || { turns: [], plays: 0 },
    next: Kept = { ...old, turns: [...old.turns, turn] };
  if (state(c, next) === "done") {
    const now = total(c, next.turns);
    next.plays++;
    if (!old.best || share(now) >= share(old.best)) next.best = now;
  }
  return { ...shelf, [c.id]: next };
}
/** The shelf with a game set back to its start. Its best result stays. */
export const again = (shelf: Shelf, c: Classic): Shelf => ({
  ...shelf,
  [c.id]: { ...(shelf[c.id] || { plays: 0 }), turns: [] },
});
/** What to play next: a game that is open, or one that is new. */
export function upNext(shelf: Shelf, after?: string) {
  const open = classics.find(
    (c) => c.id !== after && state(c, shelf[c.id]) === "open",
  );
  if (open) return open;
  const from = classics.findIndex((c) => c.id === after) + 1,
    round = [...classics.slice(from), ...classics.slice(0, from)];
  return round.find((c) => !shelf[c.id]?.plays && c.id !== after) || round[0];
}
/** Finished games and the average of their best results. */
export function record(shelf: Shelf) {
  const done = classics.flatMap((c) => shelf[c.id]?.best || []);
  return {
    games: done.length,
    average: done.length
      ? Math.round(done.reduce((s, x) => s + share(x), 0) / done.length)
      : undefined,
  };
}
