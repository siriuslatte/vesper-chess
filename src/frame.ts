// Where everything stands. The board is as tall as the window, and the panel
// beside it goes on with its lines: every height in the app is a number of
// half ranks. This is the only place that measures the window.
export type Frame = {
  /** The page, which stays in the middle of a screen wider than it needs. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** One side of the board. */
  side: number;
  /** The bar on top. */
  bar: number;
  /** Whether the bar goes over the board too, where there is no room beside it. */
  across: boolean;
  /** One rem. All letters grow with the window. */
  letter: number;
};
const between = (low: number, x: number, high: number) =>
  Math.max(low, Math.min(x, high));
/** The least width of the panel, and its least share of the page. */
const PANEL = 350,
  SHARE = 6.4 / 22.4;
/** Windows keeps this much of the top right corner for its three buttons. */
const BUTTONS = 138;
export function frameOf(wide: number, high: number): Frame {
  let width = wide,
    height = high;
  const board = (w: number, h: number, panel: number) =>
    Math.min((h * 16) / 17, w - panel, w * (1 - SHARE));
  // In a window that stands upright the page is a window of its own, or the
  // bar would have to fill too much of it.
  if (high - board(wide, high, PANEL) > high * 0.16) {
    width = Math.round(wide - 2 * Math.min(28, wide * 0.03));
    height = Math.min(high, Math.round(width / 1.36));
  } else if (wide > high * 2.1) width = Math.round(high * 1.95);
  let letter = Math.min(height / 45.5, 19 + Math.max(0, height - 890) / 100),
    side = height;
  // The logo, the names of the rooms, an update and the settings.
  const across = width - height < height / 8 + 29.5 * letter + BUTTONS;
  if (across) {
    const panel = Math.min(PANEL, width / 3);
    side = board(width, height, panel);
    letter = between(panel / 25.2, letter, (width - side) / 26.5);
  }
  // Whole squares have sharp edges. The bar takes what is left over.
  side = across ? Math.floor(side / 8) * 8 : Math.round(side);
  return {
    left: Math.floor((wide - width) / 2),
    top: Math.floor((high - height) / 2),
    width,
    height,
    side,
    bar: across ? height - side : side / 16,
    across,
    letter,
  };
}
/** The measures as the style sheets use them. */
export const measures = (f: Frame) => ({
  "--left": f.left + "px",
  "--top": f.top + "px",
  "--wide": f.width + "px",
  "--high": f.height + "px",
  "--side": f.side + "px",
  "--bar": f.bar + "px",
});
