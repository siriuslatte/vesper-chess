// Checks every endgame lesson against the Lichess tablebase: the starting
// position has to be what the lesson says, and perfect play by the student
// has to finish it. Needs the internet, so it is not part of the tests.
//   npx tsx scripts/check-endgames.ts [lesson id]
import { best, ended, keeps, lessons, reply } from "../src/endings";
import { makeFen, play, position, sans } from "../src/game";
import { Online, type Table } from "../src/online";
const net = new Online((url, init) =>
  fetch(url, { ...init, headers: { "user-agent": "chess-trainer/1.0" } }),
);
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function table(fen: string): Promise<Table> {
  for (let i = 0; ; i++) {
    await pause(330);
    try {
      return await net.tablebase(fen);
    } catch (e) {
      if (i > 3) throw e;
      console.log("  waiting a minute:", String(e));
      await pause(61000);
    }
  }
}
const only = process.argv[2];
let bad = 0;
const wanted = only ? only.split(",") : [];
for (const l of lessons) {
  if (only && !wanted.includes(l.id)) continue;
  let p;
  try {
    p = position(l.fen);
  } catch (e) {
    bad++;
    console.log(l.id.padEnd(14), "PROBLEM: impossible position,", String(e));
    continue;
  }
  if (p.board.occupied.size() > 7) {
    console.log(l.id.padEnd(14), "more than seven pieces, judged by Stockfish");
    continue;
  }
  const history = [p.clone()],
    line: string[] = [];
  let held = 0,
    state = ended(l, p, history, held),
    first = "";
  try {
    for (let n = 0; !state && n < 140; n++) {
      const t = await table(makeFen(p.toSetup()));
      let m: string | undefined;
      if (p.turn === l.side) {
        const good = t.moves.filter((x) => keeps(l, x.verdict));
        if (!first)
          first =
            t.verdict +
            ", " +
            good.length +
            " of " +
            t.moves.length +
            " moves keep it (" +
            good
              .slice(0, 6)
              .map((x) => x.san)
              .join(" ") +
            ")";
        const want = l.goal === "win" ? "win" : "draw";
        if (t.verdict !== want) throw Error("student stands at " + t.verdict);
        m = best(l, t);
        held++;
      } else m = reply(t);
      if (!m) throw Error("no move");
      line.push(...sans(p, [m]));
      play(p, m);
      history.push(p.clone());
      state = ended(l, p, history, held);
    }
    if (state !== "done") throw Error("ends as " + state);
    console.log(
      l.id.padEnd(14),
      "ok ·",
      first,
      "·",
      Math.ceil(line.length / 2),
      "moves ·",
      line.slice(0, 14).join(" "),
    );
  } catch (e) {
    bad++;
    console.log(
      l.id.padEnd(14),
      "PROBLEM:",
      String(e),
      "·",
      first,
      "·",
      line.join(" "),
    );
  }
}
console.log(bad ? bad + " lessons need work" : "Every lesson holds");
process.exitCode = bad ? 1 : 0;
