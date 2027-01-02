// Pictures for the lessons, made of the same pieces as the opponents. They
// have no ground of their own: each one stands on a square of the board.
import { put, shadow } from "./figures";
/** A color of the board, a little nearer to the other one. */
const TRACE = "color-mix(in srgb, var(--dark) 72%, var(--light))";
/** The long diagonal, up to the right or up to the left. */
const diagonal = (left = false) =>
  `<path fill="${TRACE}" d="${Array.from(
    { length: 4 },
    (_, i) => `M${left ? i * 200 : 600 - i * 200} ${i * 200}h200v200h-200z`,
  ).join("")}"/>`;
// What each opening is about, on a field of 800 by 800. The name of the
// opening stands in the upper left corner.
const scenes: Record<string, string> = {
  // The bishop looks at the pawn that only the king protects.
  italian: put("bP", 655, 245, 1.15) + put("wB", 320, 500, 2.4, 20),
  // The bishop hits the knight that holds the center.
  ruy: put("wB", 235, 490, 2, 12) + put("bN", 575, 490, 2),
  // Two pawns meet in the middle.
  scotch: put("bP", 590, 360, 1.75) + put("wP", 290, 560, 2.1),
  // The knight comes before the other one.
  vienna: put("wP", 610, 600, 1.4) + put("wN", 300, 480, 2.3),
  // The king's own pawn is given away.
  "kings-gambit": put("wK", 290, 470, 2.2) + put("wP", 620, 570, 1.7, -48),
  "open-sicilian": put("bP", 190, 420, 1.3) + put("wP", 510, 490, 2.5),
  // A small pawn prepares the big one.
  alapin: put("wP", 210, 610, 1.3) + put("wP", 520, 480, 2.4),
  // The chain runs into their wall.
  "french-white":
    put("bP", 650, 250, 1.35) +
    put("wP", 430, 430, 1.55) +
    put("wP", 200, 620, 1.55),
  "caro-white": put("bP", 655, 590, 1.4) + put("wN", 320, 490, 2.35),
  "queens-gambit": put("wQ", 510, 450, 2.4) + put("wP", 190, 590, 1.5),
  // The same little house in every game.
  london:
    put("wP", 400, 380, 1.75) +
    put("wP", 170, 610, 1.75) +
    put("wP", 630, 610, 1.75),
  // The bishop from g2 sees all the way.
  catalan: put("wB", 520, 540, 2.3),
  // The pawn comes from the side.
  english: put("bP", 640, 290, 1.1) + put("wP", 260, 490, 2.5),
  // The smallest move of the opening gives it its name.
  najdorf: put("bP", 185, 610, 1.35) + put("bN", 520, 480, 2.3),
  // Five pawns in the shape of the stars, and the bishop below.
  dragon:
    put("bP", 120, 480, 0.9) +
    put("bP", 265, 345, 0.9) +
    put("bP", 400, 345, 0.9) +
    put("bP", 535, 480, 0.9) +
    put("bP", 680, 345, 0.9) +
    put("bB", 535, 680, 0.95),
  // A bishop behind its own pawns.
  french:
    put("bB", 570, 510, 2.2) +
    put("bP", 320, 390, 1.4) +
    put("bP", 190, 600, 1.4),
  caro: put("bP", 265, 400, 1.9) + put("bP", 540, 580, 1.9),
  // The queen is out on the second move.
  scandinavian: put("wP", 170, 600, 1.2, -62) + put("bQ", 470, 480, 2.4),
  // They copy each other.
  petrov: put("wN", 240, 440, 1.75) + put("bN", 560, 560, 1.75),
  // First they get the center, then it is attacked.
  pirc:
    put("wP", 260, 360, 1.3) +
    put("wP", 480, 360, 1.3) +
    put("bN", 625, 635, 1.45),
  "kings-indian": put("bB", 400, 480, 2.4),
  // The knight cannot move, as the king is behind it.
  nimzo:
    put("bB", 160, 400, 1.2) +
    put("wN", 400, 515, 1.2) +
    put("wK", 640, 630, 1.2),
  qgd: put("bP", 545, 400, 1.9) + put("bP", 270, 580, 1.9),
  // The same wall, but the bishop is outside.
  slav:
    put("bP", 170, 420, 1.45) +
    put("bP", 360, 600, 1.45) +
    put("bB", 610, 480, 1.9),
  // Everybody aims at the big center.
  grunfeld:
    put("wP", 420, 400, 2) +
    put("bN", 180, 630, 1.2) +
    put("bB", 660, 630, 1.2),
  // The pawn at the king's side runs.
  dutch:
    shadow("P", 500, 250, 1.7, 0, TRACE) +
    shadow("P", 450, 370, 1.7, 0, TRACE) +
    put("bP", 400, 510, 1.9),
};
// The ground some of them have below the pieces.
const grounds: Record<string, string> = {
  catalan: diagonal(true),
  "kings-indian": diagonal(),
};
/** The picture of an opening course. */
export const Scene = ({ id }: { id: string }) => (
  <svg
    className="poster"
    viewBox="0 0 800 800"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden
    dangerouslySetInnerHTML={{
      __html:
        (grounds[id] || "") +
        // The upper third belongs to the name.
        `<g transform="translate(72 148) scale(.82)">${scenes[id] || ""}</g>`,
    }}
  />
);
