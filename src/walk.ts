// A solved puzzle once more, step by step: what each move does, what the
// answer to it was, and what it all came to. Every sentence is read off the
// board, so it holds for any puzzle.
import type { Chess } from "chessops/chess";
import type { Tone } from "./board";
import {
  exchange,
  loose,
  material,
  points,
  purpose,
  quiet,
  reasons,
  say,
  worth,
  type Tone as Voice,
} from "./explain";
import { legal, sq } from "./game";
import type { Puzzle } from "./online";
import { at, other } from "./sense";
import { themeOf, unfold } from "./tactics";
export type Stop = {
  /** Moves of the puzzle that are on the board. */
  at: number;
  name: string;
  text: string;
  /** The move that comes next, or none at the end. */
  arrow?: { move: string; tone: Tone };
};
// Said about a move, which wins "your rook" or "their rook".
const ours: Voice = { s: true, my: "your", op: "their" },
  theirs: Voice = { s: true, my: "their", op: "your" };
const does = (p: Chess, m: string, last: string | undefined, voice: Voice) => {
  const list = purpose(p, m, last, true, true);
  return say(reasons((list.length ? list : [quiet(p, m)]).slice(0, 2)), voice);
};
/**
 * What the solution came to for the student, counted from before the move that
 * set the puzzle, so that taking back is no win.
 */
function outcome(first: Chess, last: Chess, side: "white" | "black") {
  if (last.isCheckmate()) return "And that is checkmate.";
  if (last.isStalemate()) return "And that is stalemate, so the game is drawn.";
  const won =
    material(last, side) -
    material(first, side) -
    // They are to move and may still take something back.
    (last.isCheck() ? 0 : loose(last, side)[0]?.gain || 0);
  return won >= 1 ? "That wins " + points(won) + "." : "";
}
/** The stops of the walk, the move that set the puzzle first. */
export function walk(puzzle: Puzzle): Stop[] {
  const line = unfold(puzzle);
  if (!line) return [];
  const { history, sans } = line,
    { moves } = puzzle,
    side = history[1].turn,
    foe = other(side),
    out: Stop[] = [];
  // What they left open with their move, when the solution goes for it.
  const before = new Set(loose(history[0], foe).map((x) => x.s)),
    fell = loose(history[1], foe).find(
      (x) =>
        !before.has(x.s) &&
        moves.some((m, i) => i % 2 === 1 && at(m, true) === x.s),
    );
  out.push({
    at: 0,
    name: "Their move",
    text:
      "They played " +
      sans[0] +
      "." +
      (fell
        ? " Now the " + fell.role + " on " + sq(fell.s) + " can be won."
        : ""),
    arrow: { move: moves[0], tone: "threat" },
  });
  for (let i = 1; i < moves.length; i++) {
    const p = history[i],
      q = history[i + 1],
      mine = i % 2 === 1,
      reply = moves[i + 1],
      s = at(moves[i], true);
    let text =
      sans[i] +
      " " +
      does(p, moves[i], sans[i - 1], mine ? ours : theirs) +
      ".";
    if (mine && reply) {
      const taken = at(reply, true) === s,
        // A piece that is worth more than what it took is given on purpose.
        offer = exchange(q, s) - (worth[p.board.getRole(s)!] || 0) >= 2,
        answers = legal(q).length;
      if (taken && offer)
        text +=
          " They may take the " + q.board.getRole(s) + ". That is the idea.";
      else if (answers === 1) text += " They have only one legal answer.";
      else if (q.isCheck() && answers <= 3)
        text +=
          " They have only " +
          (answers === 2 ? "two" : "three") +
          " legal answers.";
    }
    out.push({
      at: i,
      name: mine ? (i === 1 ? "The key move" : "Then") : "Their answer",
      text,
      arrow: { move: moves[i], tone: mine ? "best" : "threat" },
    });
  }
  const idea = puzzle.themes
    .map(themeOf)
    .find((t) => t && !/game$|^opening$|long$|^mateIn|^endgame$/i.test(t.id));
  out.push({
    at: moves.length,
    name: "What it came to",
    text:
      [
        outcome(history[0], history.at(-1)!, side),
        idea ? idea.name + ": " + idea.about : "",
      ]
        .filter(Boolean)
        .join(" ") || "That is the whole line.",
  });
  return out;
}
