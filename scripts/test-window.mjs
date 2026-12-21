// A test window that is covered by another window stops painting, and a
// screenshot then waits until it times out. These switches keep it painting,
// so the desktop tests also pass while the PC is in use.
export const painting = [
  "--disable-features=CalculateNativeWinOcclusion",
  "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding",
];
