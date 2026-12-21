// UCI moves of a SAN line, for the desktop tests.
import { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import { makeSquare } from "chessops/util";
export function walk(sans) {
  const p = Chess.default();
  return sans.map((san) => {
    const m = parseSan(p, san),
      king = san.startsWith("O-");
    const rank = p.turn === "white" ? "1" : "8";
    const to = king
      ? (san.startsWith("O-O-O") ? "c" : "g") + rank
      : makeSquare(m.to);
    const u = makeSquare(m.from) + to;
    p.play(m);
    return u;
  });
}
