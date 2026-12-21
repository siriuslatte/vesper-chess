// Scores every position of the collected games, so accuracy formulas can be
// compared without searching again.
// tsx scripts/measure-accuracy.ts [games] [scored] [nodes] [every nth game]
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool, pathsAt } from "../src/engine";
import { INITIAL_FEN } from "../src/game";
import { walk } from "../src/training";
import { defaults } from "../src/shared";
const [
  from = ".tmp/cal/games.json",
  to = ".tmp/cal/scored.json",
  nodes = "150000",
  nth = "1",
] = process.argv.slice(2);
const games = JSON.parse(readFileSync(from, "utf8"))
  .map((g: any, id: number) => ({ id, ...g }))
  .filter((_: any, i: number) => i % Number(nth) === 0);
const pool = new Pool(pathsAt(resolve("engines")), "");
const cfg = { ...defaults, threads: 8 };
let done = 0;
const t = Date.now();
await Promise.all(
  Array.from({ length: 12 }, async () => {
    for (;;) {
      const g = games.find((x: any) => !x.taken);
      if (!g) return;
      g.taken = true;
      const { ucis, history } = walk(g.moves.split(" "));
      // Scores from the side to move, mates as [n].
      g.scores = await Promise.all(
        history.map(async (p, i) => {
          if (p.isCheckmate()) return [0];
          if (p.isEnd()) return 0;
          try {
            const [l] = (
              await pool.search(
                {
                  engine: "sf",
                  root: { fen: INITIAL_FEN, moves: ucis.slice(0, i) },
                  budget: Number(nodes),
                  pv: 1,
                  continuation: true,
                },
                cfg,
              )
            ).lines;
            return l.mate !== undefined ? [l.mate] : l.cp;
          } catch {
            return null;
          }
        }),
      );
      g.best = undefined;
      if (++done % 25 === 0)
        console.log(done, Math.round((Date.now() - t) / 1000) + "s");
    }
  }),
);
writeFileSync(to, JSON.stringify(games.map(({ taken, ...g }: any) => g)));
pool.close();
console.log("done");
process.exit();
