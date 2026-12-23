// Collects public games that Chess.com has reviewed, to compare accuracies.
// Keeps only moves, ratings and accuracies, never a name or a link.
// One request at a time, as the API asks. node scripts/collect-accuracy.mjs
import { mkdirSync, writeFileSync } from "node:fs";
const headers = { "User-Agent": "chess-accuracy-study/1.0" };
async function get(url) {
  try {
    const r = await fetch("https://api.chess.com/pub/" + url, { headers });
    if (r.status === 429) await new Promise((ok) => setTimeout(ok, 30000));
    return r.ok ? await r.json() : {};
  } catch {
    return {};
  }
}
const out = [],
  perBand = {},
  LIMIT = Number(process.argv[5]) || 230;
const band = (r) => Math.min(11, Math.floor(r / 200));
// A second run with another number finds other games.
let seed = Number(process.argv[2]) || 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const lists = [];
mkdirSync(".tmp/cal", { recursive: true });
for (const c of ["NZ", "MX", "IN", "DE", "NO", "PH", "BR", "ZA", "US"])
  lists.push((await get("country/" + c + "/players")).players || []);
for (const t of ["NM", "CM", "WFM", "FM"])
  lists.push((await get("titled/" + t)).players || []);
for (
  let i = 0;
  i < 2600 && out.length < (Number(process.argv[4]) || 2400);
  i++
) {
  const list = lists[i % lists.length],
    name = list[Math.floor(random() * list.length)];
  if (!name) continue;
  const months = (await get("player/" + name + "/games/archives")).archives;
  if (!months?.length) continue;
  const { games = [] } = await get(months.at(-1).split("/pub/")[1]);
  let taken = 0;
  for (const g of games.reverse()) {
    if (taken === 8) break;
    if (!g.accuracies || g.rules !== "chess" || !g.pgn || !g.rated) continue;
    if (!["rapid", "blitz"].includes(g.time_class) || g.initial_setup === "x")
      continue;
    const moves = g.pgn
      .split("\n\n")
      .slice(1)
      .join(" ")
      .replace(/\{[^}]*\}/g, "")
      .replace(/\d+\.+/g, "")
      .replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, "")
      .trim()
      .split(/\s+/);
    const b = band((g.white.rating + g.black.rating) / 2);
    if (moves.length < 16 || moves.length > 140 || /SetUp/.test(g.pgn))
      continue;
    if ((perBand[b] || 0) >= LIMIT) continue;
    perBand[b] = (perBand[b] || 0) + 1;
    taken++;
    const clocks = [...g.pgn.matchAll(/\[%clk ([\d.:]+)\]/g)].map((m) => m[1]);
    out.push({
      // Games found through one player stay together when testing.
      group: i,
      moves: moves.join(" "),
      time: g.time_class,
      // Clock times count for the game rating.
      control: g.time_control,
      clocks: clocks.length === moves.length ? clocks.join(" ") : undefined,
      rating: [g.white.rating, g.black.rating],
      accuracy: [g.accuracies.white, g.accuracies.black],
    });
  }
  if (i % 50 === 0) {
    console.log(i, out.length, JSON.stringify(perBand));
    if (out.length)
      writeFileSync(
        process.argv[3] || ".tmp/cal/games.json",
        JSON.stringify(out),
      );
  }
}
mkdirSync(".tmp/cal", { recursive: true });
writeFileSync(process.argv[3] || ".tmp/cal/games.json", JSON.stringify(out));
console.log("done", out.length, JSON.stringify(perBand));
