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
import wKup from "../assets/pieces/ivory/wK.png?raised";
import wQup from "../assets/pieces/ivory/wQ.png?raised";
import wRup from "../assets/pieces/ivory/wR.png?raised";
import wBup from "../assets/pieces/ivory/wB.png?raised";
import wNup from "../assets/pieces/ivory/wN.png?raised";
import wPup from "../assets/pieces/ivory/wP.png?raised";
import bKup from "../assets/pieces/ivory/bK.png?raised";
import bQup from "../assets/pieces/ivory/bQ.png?raised";
import bRup from "../assets/pieces/ivory/bR.png?raised";
import bBup from "../assets/pieces/ivory/bB.png?raised";
import bNup from "../assets/pieces/ivory/bN.png?raised";
import bPup from "../assets/pieces/ivory/bP.png?raised";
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
/** With the shadow they have on a board. */
export const raised: Record<string, string> = {
  K: wKup,
  Q: wQup,
  R: wRup,
  B: wBup,
  N: wNup,
  P: wPup,
  k: bKup,
  q: bQup,
  r: bRup,
  b: bBup,
  n: bNup,
  p: bPup,
};
