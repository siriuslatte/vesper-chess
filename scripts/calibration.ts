// The games the numbers are fitted to: public games that Chess.com has
// reviewed, with every position scored by score-games.ts. One entry for each
// player of each game, and for each size of the search.
import { readFileSync } from "node:fs";
import type { Judged } from "../src/accuracy";
import { odds } from "../src/odds";
import type { Line } from "../src/shared";
export type Side = {
  moves: Judged[];
  /** How many positions the engine read for each score. */
  nodes: number;
  /** The accuracy Chess.com published. */
  accuracy: number;
  rating: number;
  /** Games found through one player stay together when testing. */
  group: string;
  game: string;
};
export type Scored = {
  id: number;
  group: number | string;
  ucis: string;
  /** One digit for each move, 1 for a known position. */
  book: string;
  forced: string;
  nodes: number[];
  scores: string[];
  /** The engine's first choices. Older files do not have them. */
  best?: string[];
  time: string;
  control?: string;
  clocks?: string;
  accuracy: number[];
  rating: number[];
};
export const scored = (file: string): Scored[] =>
  readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
/** The moves of both players as one search size sees them. */
export function moves(g: Scored, k: number): Judged[] {
  const scores = g.scores[k].split(" ").map(Number),
    best = g.best?.[k].split(" ");
  // As in classify(): a known move that gives a lot away is no book move.
  const worth = (cp: number, i: number) =>
    odds({ cp } as Line, g.rating[i % 2] || 1500);
  return g.ucis.split(" ").map((m, i) => ({
    before: scores[i],
    after: -scores[i + 1],
    ply: i,
    forced: g.forced[i] === "1",
    book:
      g.book[i] === "1" &&
      worth(scores[i], i) - worth(-scores[i + 1], i) <= 0.15,
    found: best && best[i] === m,
    nodes: g.nodes[k],
  }));
}
export function sides(files: string[]) {
  const data: Side[] = [];
  for (const file of files)
    for (const g of scored(file))
      for (const [k, nodes] of g.nodes.entries()) {
        const all = moves(g, k);
        for (const side of [0, 1])
          data.push({
            moves: all.filter((m) => m.ply % 2 === side),
            nodes,
            accuracy: g.accuracy[side],
            rating: g.rating[side],
            group: file + g.group,
            game: file + g.id,
          });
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
