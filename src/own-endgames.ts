// Endgames of the student's own reviewed games, to be played out once more:
// won ones that got away or were never finished, and drawn ones that were
// lost. They have the shape of a lesson, so the endgame room can play them.
import type { Chess } from "chessops/chess";
import type { Color } from "chessops/types";
import { ended, type Lesson } from "./endings";
import { loose, material } from "./explain";
import { mainTrace, makeFen } from "./game";
import { gameOf, ownRows, sideOf } from "./mistakes";
import type { Row } from "./review";
import type { Line } from "./shared";
import type { Study } from "./store";
const GROUP = "Your games";
export type Own = Lesson & {
  study: string;
  ply: number;
  /** The student's lead in material at the start, in pawns. */
  lead: number;
};
export const isOwn = (l: Lesson): l is Own => "study" in l;
/** Scores that leave no doubt, in hundredths of a pawn for the student. */
const WON = 300,
  LEVEL = 40;
/** A lead with which the rest is only technique. */
const PLENTY = 7;
const score = (l: Line) =>
  l.mate !== undefined ? (l.mate > 0 ? 9999 : -9999) : l.cp || 0;
const most = 24;
const found = new WeakMap<Row[], Map<string, Own | undefined>>();
function pick(s: Study, side: Color): Own | undefined {
  const g = gameOf(s),
    result = g.headers.get("Result"),
    points = side === "white" ? "1-0" : "0-1",
    drew = result === "1/2-1/2",
    lost = result === (side === "white" ? "0-1" : "1-0"),
    { history } = mainTrace(g),
    rows = ownRows(s, s.report!.rows).filter(
      (r) =>
        r.white === (side === "white") &&
        r.phase === "Endgame" &&
        r.refined &&
        !r.uncertain &&
        !r.forced,
    );
  const make = (r: Row, goal: Lesson["goal"], idea: string): Own => {
    const p = history[r.i];
    return {
      id: "own:" + s.id + ":" + r.i,
      group: GROUP,
      title:
        "Against " +
        (g.headers.get(side === "white" ? "Black" : "White") || "a friend"),
      level: 2,
      fen: makeFen(p.toSetup()),
      side,
      goal,
      hold: 10,
      idea,
      study: s.id,
      ply: r.i,
      lead: material(p, side),
    };
  };
  const open = (r: Row) =>
    !!history[r.i] &&
    material(history[r.i], side) < PLENTY &&
    // A mate in a few moves is a puzzle, not an endgame.
    !(r.best.mate !== undefined && Math.abs(r.best.mate) <= 3);
  const slipped = rows.find(
    (r) => open(r) && score(r.best) >= WON && score(r.actual) < WON / 2,
  );
  if (slipped)
    return make(
      slipped,
      "win",
      result === points
        ? "This was won, slipped, and came back. Win it in one go."
        : "This was won, and then it slipped. Bring it home this time.",
    );
  const thrown = rows.find(
    (r) =>
      open(r) && Math.abs(score(r.best)) <= LEVEL && score(r.actual) <= -WON,
  );
  if (thrown)
    return make(
      thrown,
      "draw",
      "This was a draw until your next move. Hold it this time.",
    );
  if (!drew && !lost) return;
  const last = rows.findLast((r) => open(r) && score(r.best) >= WON);
  return (
    last &&
    make(
      last,
      "win",
      "You were winning here, but the game was " +
        (drew ? "drawn" : "lost") +
        ". Finish it.",
    )
  );
}
/** One endgame of each game at the most, the newest games first. */
export function ownEndgames(items: Study[], me: string): Own[] {
  const out: Own[] = [];
  for (const s of [...items].sort((a, b) => b.date - a.date)) {
    if (out.length >= most) break;
    const side = !s.example && s.report?.complete && sideOf(s, me);
    if (!side) continue;
    const rows = s.report!.rows,
      kept = found.get(rows) || new Map<string, Own | undefined>();
    found.set(rows, kept);
    if (!kept.has(side))
      try {
        kept.set(side, pick(s, side));
      } catch {
        kept.set(side, undefined);
      }
    const l = kept.get(side);
    if (l) out.push(l);
  }
  return out;
}
/**
 * How a lesson ended. In a game's own endgame a win counts once the lead is
 * large and nothing of the student's hangs: the rest is a basic mate.
 */
export function over(l: Lesson, p: Chess, history: Chess[], held: number) {
  const end = ended(l, p, history, held);
  if (end || !isOwn(l) || l.goal !== "win" || p.turn === l.side) return end;
  return material(p, l.side) >= Math.max(PLENTY, l.lead + 2) &&
    !p.isCheck() &&
    !loose(p, l.side).length
    ? ("done" as const)
    : undefined;
}
