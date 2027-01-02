// The pieces as they are shown. scripts/pieces.mjs mutes their colors when the
// app is built: a filter in the style sheet would do it again for every piece
// in every frame.
import wK from "../assets/pieces/ivory/wK.png?muted";
import wQ from "../assets/pieces/ivory/wQ.png?muted";
import wR from "../assets/pieces/ivory/wR.png?muted";
import wB from "../assets/pieces/ivory/wB.png?muted";
import wN from "../assets/pieces/ivory/wN.png?muted";
import wP from "../assets/pieces/ivory/wP.png?muted";
import bK from "../assets/pieces/ivory/bK.png?muted";
import bQ from "../assets/pieces/ivory/bQ.png?muted";
import bR from "../assets/pieces/ivory/bR.png?muted";
import bB from "../assets/pieces/ivory/bB.png?muted";
import bN from "../assets/pieces/ivory/bN.png?muted";
import bP from "../assets/pieces/ivory/bP.png?muted";
export const ivory: Record<string, string> = {
  K: wK,
  Q: wQ,
  R: wR,
  B: wB,
  N: wN,
  P: wP,
  k: bK,
  q: bQ,
  r: bR,
  b: bB,
  n: bN,
  p: bP,
};
