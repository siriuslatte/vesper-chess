// Puzzles kept on this PC, so the puzzle room and puzzle rush go on without
// the internet. The stock fills up in the background while there is a
// connection. A puzzle that was shown leaves it for good.
import type { Puzzle } from "./online";
import { read, unfold, type Kept } from "./tactics";
/** Puzzles close to the student's rating, for the puzzle room. */
export const NEAR = 120;
/** How far from the rating such a puzzle may be. */
const WIDTH = 150;
/** The levels of a rush, and how many puzzles wait at each of them. */
export const rungs = Array.from({ length: 10 }, (_, i) => 500 + 120 * i);
export const RUNG = 10;
const MOST = 400;
type Seen = { has(id: string): boolean };
const off = (p: Puzzle, level: number) => Math.abs(p.rating - level);
const close = (list: Puzzle[], level: number, width: number) =>
  list.filter((p) => off(p, level) <= width).length;
/** The level that runs short, the student's own first. Nothing when full. */
export function short(list: Puzzle[], rating: number) {
  // There are hardly any puzzles beyond these levels.
  const own = Math.max(500, Math.min(2900, rating));
  if (close(list, own, WIDTH) < NEAR) return own;
  return rungs.find((r) => close(list, r, 60) < RUNG);
}
/**
 * The stock with more puzzles and without the ones that were seen. When it is
 * too large, those go that neither the room nor a rush would ask for.
 */
export function stocked(
  old: Puzzle[],
  more: Puzzle[],
  seen: Seen,
  rating: number,
) {
  const all = new Map<string, Puzzle>();
  for (const p of [...old, ...more]) if (!seen.has(p.id)) all.set(p.id, p);
  const list = [...all.values()];
  if (list.length <= MOST) return list;
  const crowd = new Map<number, number>(),
    use = (p: Puzzle) => {
      if (off(p, rating) <= WIDTH) return off(p, rating) / WIDTH;
      const rung = rungs.reduce((a, b) => (off(p, b) < off(p, a) ? b : a)),
        n = (crowd.get(rung) || 0) + 1;
      crowd.set(rung, n);
      return off(p, rung) <= 60 && n <= 2 * RUNG ? 1 : 2 + off(p, rating);
    };
  return list
    .map((p) => ({ p, use: use(p) }))
    .sort((a, b) => a.use - b.use)
    .slice(0, MOST)
    .map((x) => x.p);
}
/** The best few for a level and a theme, the closest first. */
export const picked = (
  list: Puzzle[],
  level: number,
  theme: string,
  seen: Seen,
  most = 5,
) =>
  list
    .filter(
      (p) =>
        !seen.has(p.id) &&
        (!theme || p.themes.includes(theme)) &&
        off(p, level) <= (theme ? 400 : 250),
    )
    .sort((a, b) => off(a, level) - off(b, level))
    .slice(0, most);
/** What was saved, as far as it is still a list of real puzzles. */
export function readStock(text: string | null): Puzzle[] {
  try {
    const list = JSON.parse(text || "[]");
    return Array.isArray(list)
      ? list.filter(
          (p) =>
            p &&
            typeof p.id === "string" &&
            Number.isFinite(p.rating) &&
            Array.isArray(p.themes) &&
            unfold(p),
        )
      : [];
  } catch {
    return [];
  }
}
// The stock itself. It can be fetched again, so it stays out of a backup, and
// the word "off" in its place turns it off for tests that count requests.
const KEY = "pc.stock";
let stock: Puzzle[] | undefined;
const isOff = () => localStorage.getItem(KEY) === "off";
const held = () =>
  (stock ??= isOff() ? [] : readStock(localStorage.getItem(KEY)));
const kept = (): Kept => read(localStorage.getItem("puzzles"));
/** Puts puzzles away for later. */
export function lay(more: Puzzle[]) {
  if (isOff()) return;
  const k = kept();
  stock = stocked(
    held(),
    more.filter((p) => unfold(p)),
    new Set(k.seen),
    k.rating,
  );
  try {
    localStorage.setItem(KEY, JSON.stringify(stock));
  } catch {}
}
/** Puzzles near a level that are here already, without asking anybody. */
export const ready = (level: number, seen: Seen, most: number) =>
  isOff() ? [] : picked(held(), level, "", seen, most);
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/**
 * Puzzles from the internet, or from the stock when it does not answer soon.
 * Fails only when neither has any.
 */
export async function puzzles(
  level: number,
  theme: string,
  seen: Seen = new Set(kept().seen),
): Promise<Puzzle[]> {
  const spare = () => (isOff() ? [] : picked(held(), level, theme, seen));
  if (!navigator.onLine && spare().length) return spare();
  const asked = window.desk.puzzles(level, theme).then((list) => {
    lay(list);
    return list;
  });
  const slow = wait(3500).then(() => (spare().length ? spare() : asked));
  try {
    const list = await Promise.race([asked, slow]);
    if (list.some((p) => !seen.has(p.id)) || !spare().length) return list;
  } catch (e) {
    if (!spare().length) throw e;
  }
  return spare();
}
/** Fills the stock, one answer at a time and without hurry. */
async function refill(live: () => boolean) {
  for (let idle = 0; idle < 3 && live() && navigator.onLine && !isOff();) {
    const level = short(held(), kept().rating);
    if (level === undefined) return;
    const had = close(held(), level, 60);
    try {
      lay(await window.desk.puzzles(level, ""));
    } catch {
      return;
    }
    // A service that sends others than asked for is left alone.
    idle = close(held(), level, 60) > had ? 0 : idle + 1;
    await wait(1500);
  }
}
/** Keeps the stock full while the app is open. */
export function restock() {
  let live = true,
    busy = false;
  const go = () => {
    if (busy || !live) return;
    busy = true;
    void refill(() => live).finally(() => (busy = false));
  };
  const first = setTimeout(go, 20000),
    timer = setInterval(go, 600000);
  window.addEventListener("online", go);
  return () => {
    live = false;
    clearTimeout(first);
    clearInterval(timer);
    window.removeEventListener("online", go);
  };
}
