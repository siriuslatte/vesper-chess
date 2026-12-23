// Scores every position of games that Chess.com has reviewed, so its accuracy
// can be learned. One engine reads a game from the end to the start and keeps
// its memory, as a review does. The score and the best move are noted at
// several sizes of the search on the way. It goes on where it stopped.
// tsx scripts/score-games.ts <games.jsonl> <scored.jsonl> [engines] [sizes]
import { spawn } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { flat } from "../src/accuracy";
import { pathsAt } from "../src/engine";
import { INITIAL_FEN, legal, parseGames } from "../src/game";
import { theory } from "../src/review";
import { walk } from "../src/training";
const [from, to, engines = "4", sizes = "100000,250000,500000,1000000"] =
  process.argv.slice(2);
const stops = sizes.split(",").map(Number),
  most = stops.at(-1)!,
  exe = pathsAt(resolve("engines")).sf;
type Seen = { score: number; best: string };
class Reader {
  private engine = spawn(exe, [], { cwd: dirname(exe), windowsHide: true });
  private line = (_: string) => {};
  constructor() {
    createInterface({ input: this.engine.stdout }).on("line", (l) =>
      this.line(l),
    );
    this.send("setoption name Threads value 1\nsetoption name Hash value 128");
  }
  send(text: string) {
    this.engine.stdin.write(text + "\n");
  }
  read(moves: string[], fresh: boolean) {
    return new Promise<Seen[]>((done) => {
      const at: Seen[] = [];
      let now: Seen;
      this.line = (l) => {
        if (l.startsWith("bestmove")) {
          for (const k of stops.keys()) at[k] ||= now;
          return done(at);
        }
        const m = /score (cp|mate) (-?\d+) .*?nodes (\d+) .*?pv (\S+)/.exec(l);
        if (!m || /lowerbound|upperbound/.test(l)) return;
        // What was known when the search had read this many positions.
        for (const [k, size] of stops.entries())
          if (Number(m[3]) > size && now) at[k] ||= now;
        now = { score: flat({ [m[1]]: Number(m[2]) }), best: m[4] };
      };
      this.send(
        (fresh ? "ucinewgame\n" : "") +
          `position fen ${INITIAL_FEN} moves ${moves.join(" ")}\n` +
          `go nodes ${most}`,
      );
    });
  }
}
const book = Array.from("abcde", (k) =>
    readFileSync(`assets/${k}.tsv`, "utf8"),
  ).join("\n"),
  replies = JSON.parse(readFileSync("assets/replies.json", "utf8")),
  lines = (file: string) =>
    readFileSync(file, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l));
if (!existsSync(to)) writeFileSync(to, "");
const known = new Set(lines(to).map((g) => g.id)),
  games = lines(from)
    .map((g, id) => ({ ...g, id }))
    .filter((g) => !known.has(g.id)),
  start = Date.now();
let done = 0;
await Promise.all(
  Array.from({ length: Number(engines) }, async () => {
    const reader = new Reader();
    for (let g; (g = games.shift());) {
      const sans = g.moves.split(" "),
        { ucis, history } = walk(sans);
      if (ucis.length !== sans.length) continue;
      const scores: number[][] = stops.map(() => []),
        best: string[][] = stops.map(() => []);
      let fresh = true;
      for (let i = ucis.length; i >= 0; i--) {
        const p = history[i],
          over = { score: p.isCheckmate() ? -30000 : 0, best: "" },
          seen = p.isEnd()
            ? stops.map(() => over)
            : await reader.read(ucis.slice(0, i), fresh);
        if (!p.isEnd()) fresh = false;
        for (const [k, x] of seen.entries()) {
          scores[k][i] = x.score;
          best[k][i] = x.best;
        }
      }
      appendFileSync(
        to,
        JSON.stringify({
          ...g,
          ucis: ucis.join(" "),
          book: theory(parseGames(g.moves)[0], book, replies),
          forced: ucis
            .map((_, i) => +(legal(history[i]).length === 1))
            .join(""),
          nodes: stops,
          scores: scores.map((s) => s.join(" ")),
          best: best.map((s) => s.join(" ")),
        }) + "\n",
      );
      if (++done % 20 === 0)
        console.log(done, Math.round((Date.now() - start) / 1000) + "s");
    }
    reader.send("quit");
  }),
);
console.log("done", done);
process.exit();
