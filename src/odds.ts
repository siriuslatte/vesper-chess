// How many points a score is worth to a player, for the labels of the moves.
import type { Line } from "./shared";
/**
 * The better the players, the more an advantage is worth, because they give it
 * back less often. Chess.com says its labels depend on the rating but not how.
 * These slopes are the ones that give a move the label it has there, measured
 * on public reviews of players from 400 to 3400.
 */
export const slope = (rating: number) =>
  0.0037 + 0.0038 * Math.max(0, Math.min(1, (rating - 1000) / 1400));
export function odds(l: Line, rating: number) {
  if (l.mate !== undefined) return l.mate > 0 ? 1 : 0;
  if (l.tb > 0 && Math.abs(l.cp || 0) >= 19000) return l.cp! > 0 ? 1 : 0;
  return 1 / (1 + Math.exp(-slope(rating) * (l.cp || 0)));
}
