// What may happen to a saved game. A finished review only makes way for
// another finished one, and a game that has been played gets no longer.
import { ChildNode, makeOutcome, parseOutcome } from "chessops/pgn";
import {
  branch,
  makePgn,
  parseGames,
  pathAt,
  terminal,
  trace,
  type RecordGame,
} from "./game";
import type { Report } from "./review";
import type { Config } from "./shared";
import type { Study } from "./store";
export const engines = {
  sf: "Stockfish",
  lc: "Leela",
  hybrid: "Both",
} as const;
/** Engine and effort. A game keeps one finished review of each. */
export const versionOf = (x: Report) =>
  engines[x.config.mode] + " · " + x.config.preset;
/** The finished reviews among these, the first one of each version. */
function finished(list: (Report | undefined)[]) {
  const seen = new Set<string>();
  return list.filter((x): x is Report => {
    if (!x?.complete || seen.has(versionOf(x))) return false;
    seen.add(versionOf(x));
    return true;
  });
}
/**
 * The finished reviews to choose from. One from before the line on the board
 * got longer does not fit the game any more.
 */
export const versions = (s: Study, length: number) =>
  finished(
    [s.report, ...(s.others || [])].filter((x) => x?.rows.length === length),
  );
/**
 * What to save of a review that has got this far. While one runs over a
 * finished review that is nothing.
 */
export function reviewed(s: Study, report: Report): Partial<Study> | undefined {
  if (!report.complete) return s.report?.complete ? undefined : { report };
  // The ones with other engines or efforts stay available next to it.
  const all = finished([report, s.report, ...(s.others || [])]);
  return { report, others: all.slice(1, 6) };
}
/** The settings for the review that starts by itself when a game is opened. */
export function onOpening(s: Study, c: Config): Config | undefined {
  // A game from an account or a bot, and one that was pasted and has not been
  // changed since. A line the student is recording on the board is left alone.
  // A finished review stays as it is, also one by an older version of the app:
  // a new one costs minutes of the processor, so the student asks for it.
  if (!s.report && (s.example || s.match || s.source || s.pgn === s.original))
    return c;
}
/** Whether the student is still recording this game on the board. */
const recorded = (s: Study, g: RecordGame) =>
  !s.source && !s.match && !parseOutcome(g.headers.get("Result"));
const atEnd = (g: RecordGame, path: number[]) =>
  path.every((i) => !i) && !trace(g, path).tree.children.length;
/** Whether a move played here makes the game itself longer. */
export const grows = (s: Study, g: RecordGame, path: number[]) =>
  atEnd(g, path) && (!path.length || recorded(s, g));
/**
 * The place for a line of the student's own behind the last move of a game: a
 * variation that begins by repeating that move.
 */
function beside(g: RecordGame, path: number[]) {
  const before = path.slice(0, -1),
    { children } = trace(g, before).tree,
    { san } = children[0].data;
  let i = children.findIndex((n, i) => i > 0 && n.data.san === san);
  if (i < 0) i = children.push(new ChildNode({ san })) - 1;
  return [...before, i];
}
/**
 * Plays a move on the board. Says where it leads and, when it is new, what to
 * save and what an undo has to put back.
 */
export function moved(
  s: Study,
  g: RecordGame,
  path: number[],
  move: string,
): { path: number[]; value?: Partial<Study>; was?: Partial<Study> } {
  const longer = grows(s, g, path),
    from = atEnd(g, path) && !longer ? beside(g, path) : path,
    known = trace(g, from).tree.children.length,
    to = branch(g, from, move);
  if (to.at(-1)! < known) return { path: to };
  if (!longer)
    return { path: to, value: { pgn: makePgn(g) }, was: { pgn: s.pgn } };
  const { p, history } = trace(g, to);
  g.headers.set(
    "Result",
    terminal(p, history)
      ? makeOutcome(p.outcome() || { winner: undefined })
      : "*",
  );
  // The moves before it keep their labels until the review is resumed.
  const report = s.report && { ...s.report, complete: false };
  return {
    path: to,
    value: { pgn: makePgn(g), report },
    was: { pgn: s.pgn, report: s.report, others: s.others },
  };
}
const lineOf = (pgn: string) => {
  try {
    return [...parseGames(pgn)[0].moves.mainline()].map((d) => d.san);
  } catch {
    return [];
  }
};
/**
 * The game as it came, to write it into a file. Moves that were recorded here
 * on the board are a part of it.
 */
export const asItCame = (s: Study) =>
  lineOf(s.pgn).length > lineOf(s.original).length ? s.pgn : s.original;
/** A game that got longer after its end, as it was played. */
function asPlayed(s: Study) {
  if (s.pgn === s.original) return;
  const line = lineOf(s.original),
    now = lineOf(s.pgn);
  if (!line.length || now.length <= line.length) return;
  const old = parseGames(s.original)[0];
  if (recorded(s, old) || line.some((san, i) => san !== now[i])) return;
  const g = parseGames(s.pgn)[0],
    path = pathAt(line.length),
    end = trace(g, path).tree,
    more = end.children;
  end.children = [];
  trace(g, beside(g, path)).tree.children.push(...more);
  g.headers.set("Result", old.headers.get("Result") || "*");
  return makePgn(g);
}
/**
 * Puts right what earlier versions may have done to a saved game: a review that
 * was stopped took the place of a finished one, and a move on the last position
 * became part of the game.
 */
export function mended(s: Study): Partial<Study> | undefined {
  const pgn = asPlayed(s);
  let { report, others = [] } = s;
  if (!pgn && report?.complete) {
    // The same review twice, after one that could not start.
    const twice = others.some((x) => versionOf(x) === versionOf(report!));
    if (!twice) return;
  } else if (!pgn && !others.some((x) => x.complete)) return;
  const { length } = lineOf(pgn || s.pgn);
  if (pgn) {
    const cut = (x: Report) => ({ ...x, rows: x.rows.slice(0, length) });
    report &&= cut(report);
    others = others.map(cut);
  }
  if (!report?.complete)
    report =
      others.find((x) => x.complete && x.rows.length === length) || report;
  if (!pgn && report === s.report && !report?.complete) return;
  return {
    pgn: pgn || s.pgn,
    report,
    others: finished([report, ...others]).filter((x) => x !== report),
  };
}
