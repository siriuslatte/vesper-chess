// The opening book: which positions are known, whatever the way to them.
import { makeFen } from "chessops/fen";
import { parseSan } from "chessops/san";
import { INITIAL_FEN, mainTrace, position, type RecordGame } from "./game";
/** Moves that follow each other, as in assets/theory.json. */
export type Tree = { [san: string]: Tree };
/**
 * All positions of the named openings (assets/a.tsv to e.tsv) and of the lines
 * strong players reach often (assets/theory.json).
 */
export function knownPositions(named: string, often: Tree) {
  const known = new Set<string>();
  for (const epd of positions(named, often)) known.add(epd);
  return known;
}
/** The same in small parts. `breathe` is waited for between them. */
export async function knownInParts(
  named: string,
  often: Tree,
  breathe: () => Promise<void>,
) {
  const known = new Set<string>();
  for (const epd of positions(named, often)) {
    known.add(epd);
    if (known.size % 32 === 0) await breathe();
  }
  return known;
}
function* positions(named: string, often: Tree) {
  const root: Tree = structuredClone(often);
  for (const row of named.trim().split("\n")) {
    const line = row.split("\t")[2];
    if (!line?.startsWith("1.")) continue;
    let at = root;
    for (const san of line
      .replace(/\d+\. /g, "")
      .trim()
      .split(" "))
      at = at[san] ||= {};
  }
  const start = position(INITIAL_FEN);
  yield* (function* walk(tree: Tree, before: typeof start): Generator<string> {
    for (const san in tree) {
      const move = parseSan(before, san);
      if (!move) continue;
      const p = before.clone();
      p.play(move);
      yield makeFen(p.toSetup(), { epd: true });
      yield* walk(tree[san], p);
    }
  })(root, start);
}
/** Half-moves after which nothing is book any more. */
export const LIMIT = 40;
/**
 * The half-moves of a game that lead to a known position. A game can leave the
 * book and come back to it by another order of moves.
 */
export function theory(g: RecordGame, known: ReadonlySet<string>) {
  const { history, root } = mainTrace(g),
    book = new Set<number>();
  if (root.fen === INITIAL_FEN)
    for (let i = 1; i < history.length && i <= LIMIT; i++)
      if (known.has(makeFen(history[i].toSetup(), { epd: true })))
        book.add(i - 1);
  return book;
}
