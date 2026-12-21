// Development diagnostic. This compares decisions, not Elo ratings.
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { BotSession } from "../src/bot-engine";
import { rivals } from "../src/rivals";
import { mainTrace, parseGames, INITIAL_FEN } from "../src/game";
import { Pool, pathsAt } from "../src/engine";
import { defaults } from "../src/shared";
import { compare } from "../src/review";

const paths = pathsAt(resolve("engines"));
const opponents = new BotSession(
    paths,
    JSON.parse(readFileSync("assets/players.json", "utf8")),
  ),
  referee = new Pool(paths, "");
const roots = JSON.parse(readFileSync("docs/benchmark.json", "utf8"))
  .games.slice(0, 2)
  .flatMap((raw: string) => {
    const { moves } = mainTrace(parseGames(raw)[0]).root;
    return Array.from({ length: 12 }, (_, i) => ({
      fen: INITIAL_FEN,
      moves: moves.slice(0, i * 2 + 7),
    }));
  });
const records = [];
const judged = new Map<string, Awaited<ReturnType<typeof compare>>>();
const settings = { ...defaults, threads: 1 };
try {
  for (const bot of rivals) {
    const rows = [];
    for (let n = 0; n < 2; n++) {
      for (const root of roots) {
        const choice = await opponents.turn(bot.id, root.moves);
        const key = root.moves.join() + choice;
        if (!judged.has(key))
          judged.set(
            key,
            await compare(root, choice, "sf", 90000, (q) =>
              referee.search(q, settings),
            ),
          );
        const score = judged.get(key)!;
        rows.push({
          history: root.moves.join(" "),
          choice,
          best: score.best.pv[0],
          loss: score.loss,
        });
      }
    }
    const stats = {
      name: bot.name,
      target: bot.elo,
      decisions: rows.length,
      errors: rows.filter((r) => r.loss > 0.1).length,
      meanLossPercent: +(
        (100 * rows.reduce((n, r) => n + r.loss, 0)) /
        rows.length
      ).toFixed(2),
    };
    console.log(stats);
    records.push({ ...stats, rows });
    opponents.close();
  }
  writeFileSync("docs/bot-benchmark.json", JSON.stringify(records, null, 2));
} finally {
  opponents.close();
  referee.close();
}
