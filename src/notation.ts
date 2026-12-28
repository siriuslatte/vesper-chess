// How a game is written: a number for each pair of moves, White's move first.
type Start = { turn: "white" | "black"; fullmoves: number };
export type Pair = { n: number; white?: number; black?: number };
/** The rows of a score sheet. White and black are places in the list of moves. */
export function pairs({ turn, fullmoves }: Start, count: number): Pair[] {
  const skip = +(turn === "black"),
    rows: Pair[] = [];
  for (let i = 0; i < count; i++) {
    const black = (i + skip) % 2;
    if (!i || !black) rows.push({ n: fullmoves + ((i + skip) >> 1) });
    rows.at(-1)![black ? "black" : "white"] = i;
  }
  return rows;
}
/** The number before the move at this place of a line, where one belongs. */
export function numberAt({ turn, fullmoves }: Start, i: number) {
  const ply = fullmoves * 2 + (turn === "white" ? 0 : 1) + i;
  return ply % 2 ? (i ? "" : (ply - 1) / 2 + "...") : ply / 2 + ".";
}
/** "12. Bxg5 Bb4+ 13. Nc3", from any move of the line on. */
export const written = (first: Start, sans: string[], from = 0) =>
  sans
    .slice(from)
    .map((san, i) => {
      const n = numberAt(first, from + i);
      // A text that begins with Black's move says so.
      return (
        (n || (i ? "" : numberAt(first, from - 1).replace(".", "..."))) +
        " " +
        san
      ).trim();
    })
    .join(" ");
