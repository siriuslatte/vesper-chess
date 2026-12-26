// Plays the bots against each other and against Stockfish's own rated levels,
// then fits one Elo scale to all results. Stockfish levels stay fixed at their
// nominal rating, so the scale is Stockfish's and not an online or FIDE rating.
// tsx scripts/bot-elo.ts [games per pairing] [parallel games] [output] [bot ids]
// Instead of ids, "low" measures the four easiest opponents. Bram, and through
// him the Stockfish levels, ties them to the scale:
//   npx tsx scripts/bot-elo.ts 60 2 .tmp/bot-low.json low
// "hangs" counts, per hundred moves, those that leave a piece to be won.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { BotSession } from "../src/bot-engine";
import { rivals, type Rival } from "../src/rivals";
import {
  INITIAL_FEN,
  mainTrace,
  parseGames,
  play,
  replay,
  terminal,
} from "../src/game";
import { loose } from "../src/explain";
import { Pool, pathsAt } from "../src/engine";
import { defaults } from "../src/shared";
const [
  games = "40",
  parallel = "10",
  output = "docs/bot-elo.json",
  asked = "",
] = process.argv.slice(2);
const low = asked === "low",
  only = low ? rivals.slice(0, 5).map((b) => b.id) : asked.split(",");
type Player = { id: string; target: number; fixed: boolean; bot: Rival };
const override = JSON.parse(process.env.BOTS || "{}") as Record<
  string,
  Partial<Rival>
>;
const players: Player[] = [
  ...rivals.map((b) => ({
    id: b.id,
    // Bots from 1500 up aim 200 above Stockfish's scale, which rates a given
    // strength lower than players are used to. This also picks opponents.
    target: b.elo + Math.max(0, Math.min(200, (b.elo - 850) * 0.31)),
    fixed: false,
    bot: {
      ...b,
      ...override[b.id],
      // Shorter searches than in the app keep the tournament practical.
      nodes: Math.min(b.nodes, Number(process.env.NODES || 150000)),
      lines: [],
      first: undefined,
    },
  })),
  ...[1320, 1500, 1700, 1900, 2150, 2500, 2800].map((elo) => ({
    id: "sf" + elo,
    target: elo,
    fixed: true,
    bot: {
      ...rivals[9],
      id: "sf" + elo,
      elo,
      lines: [],
      first: undefined,
      nodes: 40000,
      plain: true,
    },
  })),
];
// Balanced starting positions from named openings, six to ten half-moves deep.
const starts = Array.from("abcde", (k) =>
  readFileSync("assets/" + k + ".tsv", "utf8")
    .trim()
    .split("\n")
    .slice(1),
)
  .flat()
  .map((row) => row.split("\t")[2])
  .filter((pgn) => {
    const n = pgn.replace(/\d+\. /g, "").split(" ").length;
    return n >= 6 && n <= 10 && !/gambit/i.test(pgn);
  })
  .map((pgn) => mainTrace(parseGames(pgn + " *")[0]).root.moves);
const pairs: [Player, Player][] = [];
for (const [i, a] of players.entries())
  for (const b of players.slice(i + 1)) {
    if (a.fixed && b.fixed) continue;
    if (asked && !only.some((x) => x === a.id || x === b.id)) continue;
    // Bram only has to meet the easy ones and Stockfish.
    if (low && (a.id === "bear" || b.id === "bear"))
      if (
        ![a, b].some((x) => x.fixed || (x.id !== "bear" && only.includes(x.id)))
      )
        continue;
    // Beginners are far apart in play, so they also meet over a wider gap.
    const gap = low ? 650 : 420;
    if (Math.abs(a.target - b.target) <= gap) pairs.push([a, b]);
  }
type Result = { white: string; black: string; score: number; plies: number };
const results: Result[] = [];
const jobs = pairs.flatMap(([a, b]) =>
  Array.from({ length: Number(games) }, (_, i) => ({
    // Each opening is played once from both sides.
    white: i % 2 ? b : a,
    black: i % 2 ? a : b,
    pair: i >> 1,
  })),
);
jobs.sort(() => Math.random() - 0.5);
const paths = pathsAt(resolve("engines"));
const model = JSON.parse(readFileSync("assets/players.json", "utf8"));
const judge = new Pool(paths, "");
const opening = new Map<string, string[]>();
/** Moves of each player, and how many of them left a piece hanging. */
const tally = new Map(players.map((p) => [p.id, { moves: 0, hung: 0 }]));
async function worker() {
  const seats = {
    white: new BotSession(paths, model),
    black: new BotSession(paths, model),
  };
  for (let job = jobs.pop(); job; job = jobs.pop()) {
    const key = [job.white.id, job.black.id].sort().join() + job.pair;
    if (!opening.has(key))
      opening.set(key, starts[Math.floor(Math.random() * starts.length)]);
    const moves = opening.get(key)!.slice();
    let score = 0.5;
    while (true) {
      const { p, history } = replay({ fen: INITIAL_FEN, moves });
      const end = terminal(p, history);
      if (end) {
        if (end === "Checkmate") score = p.turn === "white" ? 0 : 1;
        break;
      }
      if (moves.length >= 240) {
        const [line] = (
          await judge.search(
            {
              root: { fen: INITIAL_FEN, moves },
              engine: "sf",
              budget: 100000,
              pv: 1,
            },
            { ...defaults, threads: 2 },
          )
        ).lines;
        const cp =
          (line.mate ? Math.sign(line.mate) * 9999 : line.cp || 0) *
          (p.turn === "white" ? 1 : -1);
        score = cp > 300 ? 1 : cp < -300 ? 0 : 0.5;
        break;
      }
      const side = p.turn,
        move = await seats[side].turn(job[side].id, moves, job[side].bot),
        mine = tally.get(job[side].id)!;
      moves.push(move);
      mine.moves++;
      play(p, move);
      mine.hung += +loose(p, side).some((x) => x.gain >= 2);
    }
    results.push({
      white: job.white.id,
      black: job.black.id,
      score,
      plies: moves.length,
    });
    if (results.length % 100 === 0)
      console.log(results.length, "games,", jobs.length, "left");
  }
  seats.white.close();
  seats.black.close();
}
const start = performance.now();
await Promise.all(Array.from({ length: Number(parallel) }, worker));
judge.close();
/** Maximum likelihood ratings with the Stockfish levels held in place. */
function fit(sample: Result[]) {
  const elo = new Map(players.map((p) => [p.id, p.target]));
  for (let step = 0; step < 400; step++)
    for (const p of players) {
      if (p.fixed) continue;
      let slope = 0,
        curve = 1e-9;
      for (const r of sample) {
        if (r.white !== p.id && r.black !== p.id) continue;
        const e =
          1 / (1 + 10 ** ((elo.get(r.black)! - elo.get(r.white)!) / 400));
        slope += (r.score - e) * (r.white === p.id ? 1 : -1);
        curve += e * (1 - e);
      }
      const move = (slope / curve) * (400 / Math.LN10);
      elo.set(p.id, elo.get(p.id)! + Math.max(-60, Math.min(60, move)));
    }
  return elo;
}
const best = fit(results);
const spread = Array.from({ length: 60 }, () =>
  fit(results.map(() => results[Math.floor(Math.random() * results.length)])),
);
const table = players
  .filter(
    (p) =>
      !p.fixed && results.some((r) => r.white === p.id || r.black === p.id),
  )
  .map((p) => {
    const all = spread.map((s) => s.get(p.id)!).sort((a, b) => a - b);
    const mine = results.filter((r) => r.white === p.id || r.black === p.id);
    return {
      id: p.id,
      name: p.bot.name,
      target: p.target,
      measured: Math.round(best.get(p.id)!),
      low: Math.round(all[1]),
      high: Math.round(all[58]),
      games: mine.length,
      hangs: +(
        (100 * tally.get(p.id)!.hung) /
        Math.max(1, tally.get(p.id)!.moves)
      ).toFixed(1),
    };
  });
console.table(table);
console.log("minutes", ((performance.now() - start) / 60000).toFixed(1));
writeFileSync(output, JSON.stringify({ table, results }, null, 1));
process.exit();
