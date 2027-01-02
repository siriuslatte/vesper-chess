// A key moment the way a coach shows it: what the move was after, what it
// overlooked, what the better move is about, and one thing to take along. Each
// step is a few words, a position on the big board and one arrow.
import type { Chess } from "chessops/chess";
import type { Tone } from "./board";
import { play } from "./game";
import type { Row } from "./review";
import { bits, joined, lineOf, type Source, type Talk } from "./talk";
import { cause } from "./weakness";
export type Step = {
  id: "idea" | "catch" | "better" | "plan" | "habit";
  name: string;
  /** With the marks of talk.ts. */
  text: string;
  /**
   * The moves the board goes through, counted from before the move. It starts
   * after `from` of them and stops after `to`. Without it the game stays on.
   */
  show?: { moves: string[]; from: number; to: number };
  marks: string[];
};
const slipped = (r: Row, story: Talk) =>
  !!story.better && /Inaccuracy|Mistake|Miss|Blunder/.test(r.label);
/** Whether a move is worth more than one look. */
export const stepped = (r: Row, story: Talk) =>
  !r.forced && (slipped(r, story) || /Brilliant|Great|Tricky/.test(r.label));
/** How far a line has to go for a text: up to the last move it names. */
function reach(r: Row, text: string, only?: Source) {
  const named = bits(text).filter(
      (b) => b.of && (only ? b.of === only : b.of !== "b"),
    ),
    of = named[0]?.of;
  if (!of) return;
  return {
    moves: lineOf(r, of),
    to: Math.max(...named.filter((b) => b.of === of).map((b) => b.n!)) + 1,
  };
}
/**
 * The steps of a move, or none for one that is said in a sentence. `more` is
 * something to take along even when there is no advice.
 */
export function steps(
  p: Chess,
  row: Row,
  story: Talk,
  rows: Row[] = [],
  mine = true,
  more = false,
): Step[] {
  const { plan } = story;
  if (!more && !plan && !stepped(row, story)) return [];
  const r = joined({ r: row, rows }),
    slip = slipped(row, story),
    out: Step[] = [];
  // Where the known moves end: what the last one is for, and where it goes on.
  if (plan)
    out.push(
      { id: "idea", name: "The opening", text: story.why, marks: row.marks },
      { id: "plan", name: "The plan", text: plan, marks: [] },
    );
  for (const { part, text } of plan ? [] : story.told) {
    if (part === "idea") {
      out.push({
        id: "idea",
        name: slip ? (mine ? "Your idea" : "Their idea") : "The move",
        text,
        marks: slip ? [] : row.marks,
      });
      continue;
    }
    // That something was better is what the next step says.
    if (slip && /^There was something better\.$/.test(text)) continue;
    // Without a move in the text it is about their answer.
    const line = reach(r, text) || {
      moves: r.actual.pv,
      to: Math.min(2, r.actual.pv.length),
    };
    out.push({
      id: "catch",
      name: slip ? "The problem" : "Why it works",
      text,
      show:
        line.to > 1 && (slip || reach(r, text))
          ? {
              moves: line.moves,
              from: 1,
              to: Math.min(line.to, line.moves.length),
            }
          : undefined,
      marks: [],
    });
  }
  if (slip && story.better) {
    const line = reach(r, story.better, "b") || { moves: r.best.pv, to: 1 };
    out.push({
      id: "better",
      name: "Better",
      text: story.better,
      show: {
        moves: line.moves,
        from: 0,
        to: Math.min(line.to, line.moves.length),
      },
      marks: [],
    });
  }
  if (story.tip || more) {
    const why = slip ? cause(p, row) : undefined;
    out.push({
      id: "habit",
      name: slip ? "Next time" : "Remember",
      text: story.tip || "",
      // What was there to see stands on the board before the move or after it.
      show:
        why && !why.late
          ? { moves: r.best.pv.slice(0, 1), from: 0, to: 0 }
          : undefined,
      marks: why?.marks || [],
    });
  }
  // One step is no walk.
  return out.length > 1 ? out : [];
}
/**
 * The arrow of a step: the move that comes next while the board still goes on,
 * then the one that led to where it stands. `line` is what the board plays.
 */
export function pointer(
  step: Step,
  row: Row,
  line?: { moves: string[]; step: number; stop?: number },
): { move: string; tone: Tone } | undefined {
  const [move, reply] = row.actual.pv,
    fine = row.loss <= 0.02;
  if (step.id === "habit" && step.show)
    return { move: step.show.moves[0], tone: "best" };
  if (!line) {
    if (step.id === "idea" && !fine) return { move, tone: "idea" };
    if (step.id === "habit" && reply && step.marks.includes(reply.slice(2, 4)))
      return { move: reply, tone: "threat" };
    return;
  }
  const i = line.step < (line.stop ?? 0) ? line.step : line.step - 1,
    next = line.moves[i];
  if (!next) return;
  // The side that made the move has the even places.
  const ours = step.id === "better" || fine ? "best" : "idea";
  return { move: next, tone: i % 2 ? "threat" : ours };
}
/** Whether every move of a step can be played, for the tests. */
export function sound(p: Chess, step: Step) {
  const q = p.clone();
  try {
    for (const m of step.show?.moves.slice(0, step.show.to) || []) play(q, m);
    return true;
  } catch {
    return false;
  }
}
/**
 * The moments that decided a game, in their order: no more than six, and at
 * least three where the game has them. Good moves count as well.
 */
export function moments(rows: Row[], most = 6): Row[] {
  const worth = (r: Row) =>
      r.loss + (r.label === "Brilliant" ? 0.4 : r.label === "Great" ? 0.12 : 0),
    // With one legal move there was nothing to decide.
    sorted = rows
      .filter((r) => r && !r.forced && r.label !== "Book")
      .sort((a, b) => worth(b) - worth(a)),
    big = sorted.filter((r) => worth(r) >= 0.1).slice(0, most);
  return (
    big.length >= 3 ? big : sorted.filter((r) => worth(r) > 0.03).slice(0, 3)
  ).sort((a, b) => a.i - b.i);
}
