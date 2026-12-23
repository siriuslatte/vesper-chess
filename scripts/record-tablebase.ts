// Records the tablebase answers the desktop tests need, so they run without
// the internet: the lesson "The square" played perfectly after one wrong first
// move, and "Rook in front of the pawn", where the other side has a line.
//   npx tsx scripts/record-tablebase.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { best, ended, lessons, reply, scripted } from "../src/endings";
import { makeFen, play, position } from "../src/game";
import { Online } from "../src/online";
const kept: Record<string, unknown> = {};
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const net = new Online(async (url, init) => {
  await pause(400);
  const r = await fetch(url, {
    ...init,
    headers: { "user-agent": "chess-trainer/1.0" },
  });
  if (!r.ok) return r;
  const j = (await r.json()) as {
    category: string;
    dtm: number | null;
    dtz: number | null;
    moves: Record<string, unknown>[];
  };
  const small = {
    category: j.category,
    dtm: j.dtm,
    dtz: j.dtz,
    moves: j.moves.map((m) => ({
      uci: m.uci,
      san: m.san,
      category: m.category,
      dtm: m.dtm,
      dtz: m.dtz,
    })),
  };
  kept[new URL(url).searchParams.get("fen")!.replaceAll("_", " ")] = small;
  return new Response(JSON.stringify(small));
});
/** Plays a lesson to its end, asking about every position on the way. */
async function perfect(id: string) {
  const l = lessons.find((x) => x.id === id)!,
    p = position(l.fen),
    history = [p.clone()],
    line: string[] = [];
  let held = 0;
  while (!ended(l, p, history, held)) {
    const t = await net.tablebase(makeFen(p.toSetup()));
    const m = scripted(l, line) || (p.turn === l.side ? best(l, t) : reply(t));
    if (!m) throw Error("No move");
    if (p.turn === l.side) held++;
    line.push(m);
    play(p, m);
    history.push(p.clone());
  }
  return line;
}
// The wrong move the test tries first, and what punishes it.
const wrong = position(lessons.find((x) => x.id === "square")!.fen);
play(wrong, "b1c2");
await net.tablebase(makeFen(wrong.toSetup()));
const line = await perfect("square"),
  skewer = await perfect("skewer");
mkdirSync("tests/fixtures", { recursive: true });
writeFileSync(
  "tests/fixtures/tablebase.json",
  JSON.stringify({ line, skewer, positions: kept }, null, 1),
);
console.log(
  Object.keys(kept).length + " positions · " + [...line, ...skewer].join(" "),
);
