// Where the window was the last time, and whether it still fits there.
export type Box = { x: number; y: number; width: number; height: number };
export type Placed = Partial<Box> & {
  width: number;
  height: number;
  maximized: boolean;
};
export const least = { width: 1060, height: 720 };
const usual = { width: 1410, height: 940 };
const whole = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && Math.abs(n) < 100000;
/** What was saved, as far as it makes sense. */
export function readPlace(text: string): (Box & { maximized: boolean }) | null {
  try {
    const p = JSON.parse(text);
    return [p.x, p.y, p.width, p.height].every(whole) &&
      p.width > 0 &&
      p.height > 0
      ? {
          x: Math.round(p.x),
          y: Math.round(p.y),
          width: Math.round(p.width),
          height: Math.round(p.height),
          maximized: p.maximized === true,
        }
      : null;
  } catch {
    return null;
  }
}
const between = (n: number, low: number, high: number) =>
  Math.max(low, Math.min(high, n));
/**
 * Where to open the window. `areas` are the free parts of the monitors that
 * are there now, the main one first. A window whose title bar nobody could
 * reach any more goes to the middle of the main one.
 */
export function placed(text: string, areas: Box[]): Placed {
  const saved = readPlace(text);
  if (!saved || !areas.length) return { ...usual, maximized: false };
  /** How much of the title bar can be seen there. */
  const seen = (a: Box) =>
    saved.y >= a.y - 10 && saved.y <= a.y + a.height - 40
      ? Math.min(saved.x + saved.width, a.x + a.width) - Math.max(saved.x, a.x)
      : 0;
  const home = [...areas].sort((a, b) => seen(b) - seen(a))[0],
    there = seen(home) >= 120,
    area = there ? home : areas[0],
    // On a small monitor the smallest window may be larger than its area.
    width = between(
      saved.width,
      least.width,
      Math.max(least.width, area.width + 16),
    ),
    height = between(
      saved.height,
      least.height,
      Math.max(least.height, area.height + 8),
    );
  return {
    width,
    height,
    ...(there
      ? { x: saved.x, y: saved.y }
      : {
          x: Math.round(area.x + Math.max(0, area.width - width) / 2),
          y: Math.round(area.y + Math.max(0, area.height - height) / 2),
        }),
    maximized: saved.maximized,
  };
}
