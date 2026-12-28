// What the coach says about opening moves: the written notes, found by the
// position so that other move orders reach them too, and the board itself where
// nothing is written.
import type { Chess } from "chessops/chess";
import { makeFen } from "chessops/fen";
import { courses, firsts, type Course, type Voices } from "./courses";
import { parseSan } from "chessops/san";
import { INITIAL_FEN, position, uci } from "./game";
import type { Node } from "./online";
import { dangerOf, fits, plansOf, watchOf, type Plan } from "./plans";
import type { Row } from "./review";
import { after } from "./sense";
import { plain, talk } from "./talk";
import { courseFor, walk, type Lesson, type Side } from "./training";
type Written = Voices & { course?: Course; deep: boolean };
let kept: Map<string, Written[]> | undefined;
const clean = (s: string) => s.replace(/[+#]/g, "");
const place = (p: Chess, san: string) =>
  makeFen(p.toSetup(), { epd: true }) + " " + clean(san);
/** Every note by the position after the move, read once when first needed. */
function notes() {
  if (kept) return kept;
  kept = new Map();
  // Most notes share their first moves, so each position is made only once.
  const seen = new Map([["", position(INITIAL_FEN)]]);
  const reach = (key: string): Chess => {
    const known = seen.get(key);
    if (known) return known;
    const cut = key.lastIndexOf(" "),
      p = reach(key.slice(0, Math.max(0, cut))).clone();
    p.play(parseSan(p, key.slice(cut + 1))!);
    seen.set(key, p);
    return p;
  };
  const add = (key: string, note: Written) => {
    const k = place(reach(key), key.slice(key.lastIndexOf(" ") + 1));
    kept!.set(k, [...(kept!.get(k) || []), note]);
  };
  for (const [key, book] of Object.entries(firsts))
    add(key, { you: "", book, deep: false });
  for (const course of courses)
    for (const [key, x] of Object.entries(course.notes))
      add(key, {
        ...x,
        course,
        deep: key.split(" ").length >= course.root.split(" ").length,
      });
  return kept;
}
/**
 * The written note on a move, by the position it leads to. The course of the
 * game speaks first. On the first moves, which many openings share, the others
 * only say what is true for all of them.
 */
export function noteAt(
  q: Chess,
  san: string,
  side?: Side,
  course?: Course,
): string | undefined {
  const found = notes().get(place(q, san));
  if (!found) return;
  const own =
    found.find((x) => x.course && x.course === course) ||
    found.find((x) => x.deep && x.course?.side === side);
  if (own?.course?.side === side && side) return own!.you;
  return (
    own ||
    found.find((x) => !x.course) ||
    found.find((x) => x.deep) ||
    found[0]
  ).book;
}
/** The note on the last of these moves. */
export function bookNote(sans: string[], side?: Side, course?: Course) {
  const { history, sans: line } = walk(sans);
  return line.length === sans.length && line.length
    ? noteAt(history.at(-1)!, line.at(-1)!, side, course)
    : undefined;
}
/** What the coach sees on the board about a move, with the moves after it. */
export function boardNote(
  p: Chess,
  line: string[],
  prev: string | undefined,
  you?: Side,
) {
  const e = { pv: line, cp: 0, depth: 0, nodes: 0, tb: 0 };
  const row = {
    i: p.fullmoves * 2 - (p.turn === "white" ? 2 : 1),
    white: p.turn === "white",
    engine: "sf",
    budget: 0,
    label: "Best",
    refined: true,
    phase: "Opening",
    tags: [],
    marks: [],
    a: 0.5,
    b: 0.5,
    loss: 0,
    gap: 0,
    best: e,
    actual: e,
  } as unknown as Row;
  return plain(talk({ p, r: row, prev, you, mode: "board" }).why);
}
export type Said = { text: string; page?: string };
/**
 * Why a move is played: the written note, or what the board says together with
 * Wikibooks. A student who plays from memory hears nothing about what follows.
 */
export function reason(
  l: Pick<Lesson, "drill" | "sans" | "ucis" | "history" | "notes">,
  at: number,
  blind = false,
): Said {
  const side = l.drill.side,
    p = l.history[at],
    prev = l.sans[at - 1];
  if (blind) return { text: boardNote(p, [l.ucis[at]], prev, side) };
  const own = noteAt(l.history[at + 1], l.sans[at], side, courseFor(l.drill));
  if (own) return { text: own };
  const text = boardNote(p, l.ucis.slice(at, at + 5), prev, side),
    note = l.notes[at];
  return note ? { text: text + " " + note.text, page: note.page } : { text };
}
export type Next = { uci: string; san: string; share: number; text: string };
/** What people usually play from here, each with a word from the coach. */
export function nexts(
  p: Chess,
  node: Node | undefined,
  prev: string | undefined,
  side: Side,
  course?: Course,
  most = 3,
): Next[] {
  if (!node?.total) return [];
  return node.moves
    .filter((m, i) => i < most && (!i || m.games >= node.total / 50))
    .flatMap((m) => {
      // Castling is written as king takes rook there, so go by the notation.
      const move = parseSan(p, m.san);
      if (!move) return [];
      const name = uci(p, move);
      return [
        {
          uci: name,
          san: m.san,
          share: m.games / node.total,
          text:
            noteAt(after(p, name), m.san, side, course) ||
            boardNote(p, [name], prev, side),
        },
      ];
    });
}

/** Whole sentences from the start of a text, as many as fit. */
export function brief(text: string, most = 150) {
  let out = "";
  for (const s of text.match(/[^.!?]+[.!?]+(\s|$)/g) || [text]) {
    if (out && (out + s).trimEnd().length > most) break;
    out += s;
  }
  return out.trim();
}
/**
 * The plan for the time after the opening, for the student's side. What the
 * course says comes first as long as the board still fits it.
 */
export function outlook(
  p: Chess,
  side: Side,
  course?: Course,
): { plans: Plan[]; watch: string } {
  const plans = (course?.plans || []).filter((x) => fits(p, side, x.when)),
    said = plans.map((x) => x.do).join(" "),
    // The board has its own ideas, but not the same one twice.
    more = plansOf(p, side).filter(
      (x) =>
        !(/castle/i.test(x.do) && /castle/i.test(said)) &&
        !(x.do.match(/[a-h][1-8]/g) || []).some((s) => said.includes(s)),
    );
  return {
    plans: [
      ...plans,
      ...more.slice(0, course ? Math.max(0, 2 - plans.length) : 3),
    ],
    watch:
      course && fits(p, side, course.watch.when)
        ? (dangerOf(p, side) + " " + course.watch.text).trim()
        : watchOf(p, side),
  };
}
/** What the coach says when the known moves end in a game. */
export function handOver(p: Chess, side: Side | undefined, course?: Course) {
  if (!side || p.isEnd()) return;
  const [plan] = outlook(p, side, course).plans;
  return (
    "That’s the end of the known moves, so from here it’s about the plan. " +
    plan.do +
    " " +
    plan.why
  );
}
