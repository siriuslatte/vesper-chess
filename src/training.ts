// Lines to train, the order to review them in, and what the coach says.
import { makeFen } from "chessops/fen";
import type { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import { courses, type Course } from "./courses";
import { INITIAL_FEN, play, position, uci } from "./game";
import type { Node, Note } from "./online";
import { compare, ep } from "./review";
import type { Ask } from "./shared";
export type Replies = Record<string, [string, number, number][]>;
export type Side = "white" | "black";
export type Drill = {
  id: string;
  /** Opening name. */
  family: string;
  /** Full variation name. */
  name: string;
  side: Side;
  /** The moves that define the variation. */
  sans: string[];
  /** The whole line as it was trained, kept for the next reviews. */
  full?: string[];
};
export type Progress = {
  /** Review level. Each clean run moves a line one step further out. */
  box: number;
  due: number;
  runs: number;
  clean: number;
};
export type Book = Record<string, Progress>;
const DAY = 86400000;
export const gaps = [0, 1, 3, 7, 16, 35, 80];
export const fresh = (): Progress => ({ box: 0, due: 0, runs: 0, clean: 0 });
/** When the calendar day begins that lies so many days after a moment. */
export function dayStart(days: number, now = Date.now()) {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
}
/** A clean run earns a longer break. Mistakes bring the line back sooner. */
export function grade(
  old: Progress | undefined,
  mistakes: number,
  now = Date.now(),
): Progress {
  const p = old || fresh(),
    runs = p.runs + 1,
    clean = p.clean + +(mistakes === 0);
  // A repeat before its time is only practice, unless it goes wrong.
  if (p.due > now && mistakes <= 2) return { ...p, runs, clean };
  const box =
    mistakes === 0
      ? Math.min(gaps.length - 1, p.box + 1)
      : mistakes <= 2
        ? Math.max(1, p.box)
        : 1;
  return {
    box,
    due: mistakes > 2 ? now + 0.2 * DAY : dayStart(gaps[box], now),
    runs,
    clean,
  };
}
export const isDue = (p: Progress | undefined, now = Date.now()) =>
  !!p && p.due <= now;
/**
 * Whether a finished run is one more line for the day. Playing a line from
 * memory on the day it was learned is still the same one.
 */
export const another = (
  old: Progress | undefined,
  learn: boolean,
  now = Date.now(),
) => learn || !old || old.runs > 0 || old.due < dayStart(0, now);
/** Lines that are due, without the ones that already counted for the day. */
export const toReview = (book: Book, now = Date.now()) =>
  Object.values(book).filter((p) => isDue(p, now) && another(p, false, now))
    .length;
export function when(p: Progress, now = Date.now()) {
  if (isDue(p, now)) return "Due now";
  // Rounded, because a day has 23 or 25 hours when the clocks change.
  const days = Math.round((dayStart(0, p.due) - dayStart(0, now)) / DAY);
  return !days
    ? "Later today"
    : days === 1
      ? "Tomorrow"
      : "In " + days + " days";
}
const clean = (s: string) => s.replace(/[+#]/g, "");
/** Positions and moves along a line, ready for the board. */
export function walk(sans: string[]) {
  const p = position(INITIAL_FEN),
    history: Chess[] = [p.clone()],
    ucis: string[] = [],
    written: string[] = [];
  for (const san of sans) {
    const m = parseSan(p, san);
    if (!m) break;
    const name = uci(p, m);
    ucis.push(name);
    written.push(play(p, name));
    history.push(p.clone());
  }
  return { history, ucis, sans: written };
}
export type Named = { eco: string; name: string; sans: string[] };
/** Every named opening in the local data. */
export function catalog(book: string): Named[] {
  return book
    .split("\n")
    .map((row) => row.trim().split("\t"))
    .filter((r) => r.length === 3 && r[0] !== "eco")
    .map(([eco, name, pgn]) => ({
      eco,
      name,
      sans: pgn.replace(/\d+\. /g, "").split(" "),
    }));
}
/** The most specific named opening along the moves played so far. */
export function named(all: Named[], sans: string[]) {
  const played = sans.map(clean).join(" ") + " ";
  let best: Named | undefined;
  for (const o of all)
    if (
      o.sans.length > (best?.sans.length || 0) &&
      played.startsWith(o.sans.map(clean).join(" ") + " ")
    )
      best = o;
  return best;
}
export const familyOf = (name: string) => name.split(/[:,]| · /)[0];
/** The name of an opening on the screen. The data has typewriter apostrophes. */
export const spelled = (name: string) => name.replaceAll("'", "’");
export const drillOf = (o: Named, side: Side): Drill => ({
  id: side + ":" + o.sans.join(" "),
  family: familyOf(o.name),
  name: o.name,
  side,
  sans: o.sans,
});
const begins = (sans: string[], root: string[]) =>
  root.every((x, i) => clean(sans[i] || "") === clean(x));
/** Whether a named line belongs to a course. */
export const covers = (c: Course, o: { name: string; sans: string[] }) => {
  // A line that goes on from a name has its next move behind it.
  const [name] = o.name.split(" · ");
  return (
    begins(o.sans, c.root.split(" ")) &&
    c.match.some(
      (n) =>
        name === n ||
        [":", ","].some((x) => name.startsWith(n + x)) ||
        (n.includes(":") && name.startsWith(n)),
    )
  );
};
/** The closest course for a line, whose plans the coach can repeat. */
export const courseOf = (o: { name: string; sans: string[] }, side: Side) =>
  courses
    .filter((c) => c.side === side && covers(c, o))
    .sort((a, b) => b.root.length - a.root.length)[0];
export const courseFor = (d: Drill) => courseOf(d, d.side);
/** Smallest share of games along the line, so common lines come first. */
export function reach(replies: Replies, sans: string[]) {
  const p = position(INITIAL_FEN);
  let chance = 1;
  for (const san of sans) {
    const node = replies[makeFen(p.toSetup(), { epd: true })],
      m = parseSan(p, san);
    if (!node || !m) return chance * 0.02;
    const total = node.reduce((s, r) => s + r[1], 0);
    chance *= (node.find((r) => r[0] === clean(san))?.[1] || 0.5) / total;
    p.play(m);
  }
  return chance;
}
export type Saved = { progress: Book; extra: Record<string, Drill> };
/** Lines learned before lessons came from the internet keep their progress. */
export function upgradeSaved(old: Saved, all: Named[]): Saved {
  const next: Saved = { progress: {}, extra: {} };
  for (const [id, p] of Object.entries(old.progress)) {
    let d: Drill | undefined = old.extra[id];
    if (!d) {
      const [side, moves = ""] = id.split(":"),
        full = moves.split(" "),
        o = named(all, full);
      if (!o || (side !== "white" && side !== "black")) continue;
      d = { ...drillOf(o, side), full };
    }
    if ((next.progress[d.id]?.runs ?? -1) >= p.runs) continue;
    next.progress[d.id] = p;
    next.extra[d.id] = d;
  }
  return next;
}
/** How often people play a move here, as a share of all games. */
export function popularity(replies: Replies, p: Chess, san: string) {
  const node = replies[makeFen(p.toSetup(), { epd: true })];
  if (!node) return;
  const total = node.reduce((s, r) => s + r[1], 0),
    n = node.find((r) => r[0] === clean(san))?.[1] || 0;
  return { share: n / total, total };
}
export type Lesson = {
  drill: Drill;
  sans: string[];
  ucis: string[];
  history: Chess[];
  /** Wikibooks texts, by move. */
  notes: (Note | null)[];
  /** Master games, by move. */
  nodes: Record<number, Node>;
  /** Some moves came from Stockfish because the internet did not answer. */
  offline: boolean;
  /** Chances of the trained side once the variation is on the board. */
  chances: number;
};
export type Source = {
  moves(ucis: string[]): Promise<Node>;
  notes(sans: string[]): Promise<(Note | null)[]>;
  search: Ask;
};
const LENGTH = 16;
/**
 * Puts one lesson together: the variation, how masters went on from there and
 * a text for every move. Stockfish checks rare moves and fills any gap.
 */
export async function prepare(
  drill: Drill,
  from: Source,
  live: () => boolean = () => true,
  seen: (node: Node) => void = () => {},
): Promise<Lesson | undefined> {
  const base = walk(drill.sans),
    nodes: Lesson["nodes"] = {};
  let { history, ucis, sans } = drill.full
      ? walk(drill.full)
      : walk(drill.sans),
    offline = false;
  const start = base.ucis.length,
    mine = drill.side === "white" ? 0 : 1;
  const root = (moves: string[]) => ({ fen: INITIAL_FEN, moves });
  async function ask(moves: string[]) {
    if (offline) return;
    try {
      return await from.moves(moves);
    } catch {
      offline = true;
    }
  }
  const first = base.history[start].isEnd() ? undefined : await ask(base.ucis);
  if (!live()) return;
  if (first) {
    nodes[start] = first;
    seen(first);
  }
  async function pick(p: Chess, my: boolean) {
    const at = ucis.length,
      node = at === start ? first : await ask(ucis);
    if (node) nodes[at] = node;
    const usual = (node?.moves || [])
      .filter((m) => m.games >= Math.max(5, 0.08 * node!.total))
      .slice(0, 3);
    for (const m of usual) {
      // Castling is written as king takes rook there, so go by the notation.
      const move = parseSan(p, m.san),
        name = move && uci(p, move);
      if (!name) continue;
      if (!my || m.games >= 200) return name;
      const { loss } = await compare(
        root(ucis),
        name,
        "sf",
        200000,
        from.search,
      );
      if (loss <= 0.05) return name;
    }
    const [best] = (
      await from.search({
        root: root(ucis),
        engine: "sf",
        budget: 400000,
        pv: 1,
      })
    ).lines;
    return best?.pv[0];
  }
  if (!drill.full) {
    const goal = Math.max(LENGTH, start + 2);
    while (ucis.length < goal || (ucis.length - 1) % 2 !== mine) {
      const p = history.at(-1)!;
      if (p.isEnd()) break;
      const m = await pick(p, ucis.length % 2 === mine);
      if (!live()) return;
      if (!m) break;
      const next = p.clone();
      sans = [...sans, play(next, m)];
      ucis = [...ucis, m];
      history = [...history, next];
    }
  }
  // What people play after the last move of the lesson.
  if (!history.at(-1)!.isEnd() && !nodes[ucis.length]) {
    const node = await ask(ucis);
    if (!live()) return;
    if (node) nodes[ucis.length] = node;
  }
  const notes: (Note | null)[] = offline
    ? []
    : await from.notes(sans).catch(() => []);
  if (!live()) return;
  let chances = 0.5;
  const there = base.history[start];
  if (there.isCheckmate()) chances = there.turn === drill.side ? 0 : 1;
  else if (!there.isEnd()) {
    const [best] = (
      await from.search({
        root: root(base.ucis),
        engine: "sf",
        budget: 200000,
        pv: 1,
      })
    ).lines;
    const e = ep(best, "sf");
    chances = there.turn === drill.side ? e : 1 - e;
  }
  if (!live()) return;
  return { drill, sans, ucis, history, notes, nodes, offline, chances };
}
