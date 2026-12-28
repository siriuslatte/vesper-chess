// The road to candidate master, cut into short legs: the next stop is always
// close enough to reach soon.
export type Leg = {
  /** The stop behind and the one ahead. */
  from: number;
  to: number;
  /** How far along between the two, from 0 to 1. */
  part: number;
};
/** Where a number stands between two stops. The goal is the last one. */
export function legOf(value: number, goal: number, step: number): Leg {
  if (value >= goal) return { from: goal - step, to: goal, part: 1 };
  const from = Math.max(0, Math.floor(value / step) * step),
    to = Math.min(goal, from + step);
  return { from, to, part: Math.max(0, (value - from) / (to - from)) };
}
/** The distance between stops of each mark. */
export const steps = { rating: 100, endgames: 5, openings: 3 };
