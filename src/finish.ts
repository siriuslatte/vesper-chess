// How a game ended, in a few words: "Won by checkmate", "Lost on time".
import type { Chess } from "chessops/chess";
import type { Color } from "chessops/types";
import type { RecordGame } from "./game";
/**
 * What each place calls the same thing. Chess.com writes "Birch won on time",
 * Lichess "Time forfeit", and a game against an opponent here "Time out".
 */
const ways: [RegExp, string][] = [
  [/checkmate/i, "by checkmate"],
  [/insufficient/i, "for lack of pieces"],
  [/\bon time\b|time ?(forfeit|out)/i, "on time"],
  [/resign/i, "by resignation"],
  [/abandon/i, "by abandonment"],
  [/agree/i, "by agreement"],
  [/stalemate/i, "by stalemate"],
  [/repetition/i, "by repetition"],
  [/50|fifty|move limit/i, "by the move limit"],
];
/** Empty for a game without a result. */
export function finish(g: RecordGame, last: Chess, you?: Color) {
  const result = g.headers.get("Result"),
    white = result === "1-0",
    draw = result === "1/2-1/2";
  if (!white && !draw && result !== "0-1") return "";
  const said =
      g.headers.get("Termination") || g.headers.get("VesperFinish") || "",
    way = last.isCheckmate()
      ? "by checkmate"
      : last.isStalemate()
        ? "by stalemate"
        : ways.find(([is]) => is.test(said))?.[1] ||
          // Lichess calls every ordinary end "Normal".
          (/^normal$/i.test(said) ? (draw ? "" : "by resignation") : "");
  return (
    (draw
      ? "Drawn"
      : you
        ? white === (you === "white")
          ? "Won"
          : "Lost"
        : (white ? "White" : "Black") + " won") + (way && " " + way)
  );
}
