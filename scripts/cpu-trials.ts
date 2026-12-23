import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Pool, pathsAt } from "../src/engine";
import { defaults } from "../src/shared";
import { parseGames } from "../src/game";
import { review, opening } from "../src/review";
const data = JSON.parse(readFileSync("docs/benchmark-tuned-2.json", "utf8"));
const book = Array.from("abcde", (k) =>
  readFileSync("assets/" + k + ".tsv", "utf8"),
).join("\n");
const ref = data.runs[0].trace;
const games = data.games
  .map((x: string) => parseGames(x)[0])
  .map((g: any) => [g, opening(g, book).count]);
const runs = [];
for (const n of [0, 1, 2]) {
  for (const threads of [2, 3, 4, 5, 6]) {
    const c = { ...defaults, preset: "Balanced" as const, threads },
      pool = new Pool(pathsAt(resolve("engines")), "");
    const start = performance.now();
    let matches = 0,
      labels = 0,
      uncertain = 0,
      i = 0,
      first = 0;
    try {
      for (const [g, count] of games) {
        const t = performance.now();
        let seen = 0;
        const rows = await review(
          g,
          count,
          c,
          (q) => pool.search(q, c),
          (_, stage) => {
            if (stage !== "First look") return;
            const now = performance.now() - t;
            first += now - seen;
            seen = now;
          },
          (engine, id, work) => pool.chain(engine, id, work, c),
        );
        for (const r of rows) {
          if (r.best.pv[0] === ref[i][1]) matches++;
          if (r.label === ref[i][0]) labels++;
          if (r.uncertain) uncertain++;
          i++;
        }
      }
      const row = {
        threads,
        total: Math.round(performance.now() - start),
        first: Math.round(first),
        labels,
        matches,
        uncertain,
      };
      runs.push(row);
      console.log(row);
    } finally {
      pool.close();
    }
  }
}
writeFileSync("docs/cpu-trials.json", JSON.stringify(runs, null, 2));
