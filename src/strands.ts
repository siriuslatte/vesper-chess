// The lines beside the game, in the order a book prints them: each stands
// below the move it replaces, and a line that leaves a line below that one.
import type { RecordGame, Tree } from "./game";
export type Strand = {
  /** 0 for a line that leaves the game, 1 for one that leaves such a line. */
  depth: number;
  /** Half-moves of the game or of the line before the first move here. */
  from: number;
  moves: { san: string; path: number[] }[];
};
/** The lines that replace each half-move of the game, by its place in it. */
export function strands(g: RecordGame): Map<number, Strand[]> {
  const out = new Map<number, Strand[]>();
  /** Follows a line from its first move, then the lines that leave it. */
  function follow(tree: Tree, path: number[], depth: number, list: Strand[]) {
    const strand: Strand = { depth, from: path.length - 1, moves: [] },
      sides: [Tree, number[]][] = [],
      twin = sibling(tree, path);
    let at = tree.children[path.at(-1)!],
      way = path;
    // A game that is over keeps its moves: what follows its last one is a
    // line that repeats that move. It is not written a second time.
    if (!twin) strand.moves.push({ san: at.data.san, path: way });
    else strand.from++;
    while (at.children.length) {
      for (let i = 1; i < at.children.length; i++)
        sides.push([at, [...way, i]]);
      at = at.children[0];
      way = [...way, 0];
      strand.moves.push({ san: at.data.san, path: way });
    }
    if (strand.moves.length) list.push(strand);
    for (const [from, to] of sides) follow(from, to, depth + 1, list);
  }
  const sibling = (tree: Tree, path: number[]) =>
    path.at(-1)! > 0 &&
    tree.children[path.at(-1)!].data.san === tree.children[0].data.san;
  let tree: Tree = g.moves;
  for (let ply = 0; tree.children.length; ply++) {
    const list: Strand[] = [],
      main = Array<number>(ply).fill(0);
    for (let i = 1; i < tree.children.length; i++)
      follow(tree, [...main, i], 0, list);
    if (list.length) out.set(ply, list);
    tree = tree.children[0];
  }
  return out;
}
/** Where a line starts, as the numbers of its moves need it. */
export function startOf(
  { turn, fullmoves }: { turn: "white" | "black"; fullmoves: number },
  from: number,
): { turn: "white" | "black"; fullmoves: number } {
  const half = from + +(turn === "black");
  return {
    turn: half % 2 ? "black" : "white",
    fullmoves: fullmoves + (half >> 1),
  };
}
