// What Home is made of: the steps of the day as rows, the game that waits, the
// opening lines that are due, and the moment of a game worth a picture.
import type { Chess } from "chessops/chess";
import { explain } from "./explain";
import { finish } from "./finish";
import { mainTrace, sans } from "./game";
import { rung } from "./ladder";
import { mirrorAt, rivalById, rivals, type Rival } from "./rivals";
import { begun, readMatch, viewMatch } from "./match";
import { remember } from "./memory";
import { gameOf, type Slip } from "./mistakes";
import type { Played } from "./progress";
import { recap, tell } from "./recap";
import type { Study } from "./store";
import { plain } from "./talk";
import { another, courseFor, isDue, type Drill, type Saved } from "./training";
import { cases, type Kind } from "./weakness";
/** A bot game that was left unfinished. */
export function unfinished(text: string | null) {
  const m = readMatch(text);
  if (m && begun(m)) return { m, bot: rivalById(m.bot), ...viewMatch(m) };
}
/** The opening lines to play from memory today, the longest wait first. */
export function linesDue(text: string | null, now = Date.now()): Drill[] {
  try {
    const { progress = {}, extra = {} }: Partial<Saved> = JSON.parse(
      text || "{}",
    );
    return Object.entries(progress)
      .filter(([, p]) => isDue(p, now) && another(p, false, now))
      .sort((a, b) => a[1].due - b[1].due)
      .flatMap(([id]) => extra[id] || []);
  } catch {
    return [];
  }
}
/**
 * The moves an opening is known by. What comes after them is for the student
 * to remember.
 */
export const opening = (d: Drill) =>
  courseFor(d)?.root.split(" ") || d.sans.slice(0, 4);
/** As many sentences as fit beside the coach, and at least the first. */
export function brief(text: string, most = 168) {
  // "c6. Then" ends a sentence, "1. Nf3" does not.
  const [first, ...rest] = text.split(
    /(?<=(?:[a-z)]|[a-h][1-8][+#]?)[.!?]) (?=[A-Z])/,
  );
  let out = first;
  for (const s of rest) {
    if (out.length + s.length >= most) break;
    out += " " + s;
  }
  return out;
}
/** Someone to play: the next one on the way up, or one of the same level. */
export const opponent = (items: Study[], level: number): Rival =>
  rung(items) ||
  (items.some((s) => s.match)
    ? mirrorAt(level)
    : rivals.reduce((a, b) =>
        Math.abs(b.elo - level) < Math.abs(a.elo - level) ? b : a,
      ));
/** A game at the move that decided it, or at its end without a review. */
export function momentOf(s: Study) {
  const g = gameOf(s),
    { history, root, nodes, p } = mainTrace(g),
    side = s.match?.side || s.own,
    you = side && (side === "White" ? "white" : ("black" as const)),
    rows = s.report?.complete ? s.report.rows : undefined,
    tag = (k: string) => (g.headers.get(k) || "").replace("?", ""),
    story =
      rows &&
      recap({
        rows,
        history,
        sans: nodes.map((n) => n.data.san),
        you,
        from: s.match?.from,
        result: g.headers.get("Result"),
      }),
    at = story?.key ? story.key.i + 1 : nodes.length;
  return {
    p: history[at],
    last: root.moves[at - 1],
    badge: story?.key?.label,
    flip: you === "black",
    /** "Lost on time" */
    end: finish(g, p, you),
    foe: you
      ? tag(you === "white" ? "Black" : "White")
      : [tag("White"), tag("Black")].filter(Boolean).join(" – "),
    title: story?.title,
    text: story ? tell(story.parts, 1) : "",
    moves: Math.ceil(nodes.length / 2),
  };
}
const chances = new Set<Kind>([
  "mate",
  "free",
  "fork",
  "pin",
  "skewer",
  "discovery",
]);
/** "You played 23. Nh4 against Blake." */
export function faced(slip: Slip, p: Chess) {
  const foe = slip.title.match(/^Against (.*)/)?.[1];
  return (
    "You played " +
    p.fullmoves +
    (p.turn === "white" ? ". " : "... ") +
    slip.played +
    (foe ? " against " + foe : "") +
    "."
  );
}
/**
 * What the coach says about a mistake before it is solved: what was played,
 * what came of it, and whether it happens often. The better move stays out.
 */
export function reminder(slip: Slip, p: Chess, games: Played[]) {
  const { row } = slip,
    best = sans(p, row.best.pv.slice(0, 1))[0]?.replace(/[+#]$/, ""),
    { why } = explain(p, row, slip.last, undefined, undefined, p.turn),
    game = games.find((g) => g.id === slip.study),
    kind = game && cases(game).find((c) => c.i === row.i)?.kind;
  // Only the first sentence of the reason: what it did to the game is no help.
  return brief(
    [
      faced(slip, p),
      (best && why.includes(best)) || row.best.mate ? "" : brief(plain(why), 0),
      // "You missed a fork again" would say what to look for.
      game && !chances.has(kind!) && remember(games, game, row, p)?.text,
    ]
      .filter(Boolean)
      .join(" "),
  );
}
