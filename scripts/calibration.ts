// The games the numbers are fitted to: public games that Chess.com has
// reviewed, with every position scored by measure-accuracy.ts. One entry for
// each player of each game.
import { readFileSync } from "node:fs";
import { shares, type Judged } from "../src/accuracy";
import { legal } from "../src/game";
import { walk } from "../src/training";
export type Side = {
  moves: Judged[];
  /** What the moves count for in the table, see shares(). */
  parts: number[];
  /** The accuracy Chess.com published. */
  accuracy: number;
  rating: number;
  /** Games found through one player stay together when testing. */
  group: string;
  game: string;
};
/** Scores are from the side to move. [0] is checkmate on the board. */
export const flatten = (scores: (number | [number])[]) =>
  scores.map((s) =>
    Array.isArray(s)
      ? s[0]
        ? Math.sign(s[0]) * (30000 - Math.min(99, Math.abs(s[0])))
        : -30000
      : Math.max(-9999, Math.min(9999, s)),
  );
export function sides(files: string[]) {
  const data: Side[] = [];
  for (const file of files)
    for (const [n, g] of JSON.parse(readFileSync(file, "utf8")).entries()) {
      if (g.scores.includes(null)) continue;
      const { history } = walk(g.moves.split(" "));
      const flat = flatten(g.scores);
      for (const side of [0, 1]) {
        const moves: Judged[] = [];
        for (let i = side; i + 1 < flat.length; i += 2)
          moves.push({
            before: flat[i],
            after: -flat[i + 1],
            ply: i,
            forced: legal(history[i]).length === 1,
          });
        data.push({
          moves,
          parts: shares(moves),
          accuracy: g.accuracy[side],
          rating: g.rating[side],
          group: file + (g.group ?? n >> 1),
          game: file + n,
        });
      }
    }
  return data;
}
export const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
/** One of five parts, the same for every game found through one player. */
export const fold = (s: string) =>
  Array.from(s).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 5;
/** Moves the player had a choice in. */
export const choices = (d: { moves: Judged[] }) =>
  d.moves.filter((m) => !m.forced);
