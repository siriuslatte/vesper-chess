// A test window that is covered by another window stops painting, and a
// screenshot then waits until it times out. These switches keep it painting,
// so the desktop tests also pass while the PC is in use.
export const painting = [
  "--disable-features=CalculateNativeWinOcclusion",
  "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding",
];
// A review is a fixed amount of engine work: seconds on a fast PC, minutes on
// the small machine that builds the releases. This is how long a test waits
// for one, or for a line that Stockfish builds move by move, in milliseconds.
export const patience = 600000;
// And this is how long it waits for anything else: a screen, a click, one
// answer of the engine. That machine is not only slow, its speed also changes
// from one run to the next by a factor of two.
export const moment = 60000;
