// Collects public games that Chess.com has reviewed, through its public API and
// one request at a time, as it asks. Keeps moves, ratings, accuracies and clock
// times, never a name or a link. One game a line, saved as it goes.
// node scripts/collect-accuracy.mjs <seed> <file> <how many> <most per 200 points>
import { appendFileSync, writeFileSync } from "node:fs";
const [, , seedText, file, wanted, most] = process.argv;
const headers = { "User-Agent": "chess-accuracy-study/1.0" };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
let slow = 0;
async function get(url) {
  for (let turn = 0; turn < 3; turn++) {
    try {
      const r = await fetch("https://api.chess.com/pub/" + url, {
        headers,
        signal: AbortSignal.timeout(30000),
      });
      if (r.status === 429) {
        slow++;
        await wait(30000 * (turn + 1));
        continue;
      }
      return r.ok ? await r.json() : {};
    } catch {
      await wait(2000);
    }
  }
  return {};
}
let seed = Number(seedText);
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const lists = [];
for (const c of [
  "US",
  "IN",
  "GB",
  "DE",
  "FR",
  "ES",
  "BR",
  "MX",
  "PH",
  "ZA",
  "NZ",
  "AU",
  "CA",
  "IT",
  "PL",
  "NL",
  "SE",
  "NO",
  "TR",
  "ID",
  "AR",
  "CO",
  "EG",
  "NG",
  "KE",
])
  lists.push((await get("country/" + c + "/players")).players || []);
for (const t of ["NM", "CM", "WFM", "FM", "WCM", "IM"])
  lists.push((await get("titled/" + t)).players || []);
console.log("players", lists.map((l) => l.length).join(" "));
writeFileSync(file, "");
const perBand = {},
  asked = new Set();
let n = 0;
for (let i = 0; i < 60000 && n < Number(wanted); i++) {
  const list = lists[i % lists.length],
    name = list[Math.floor(random() * list.length)];
  if (!name || asked.has(name)) continue;
  asked.add(name);
  const months = (
    await get("player/" + encodeURIComponent(name) + "/games/archives")
  ).archives;
  if (!months?.length || months.at(-1).slice(-7) < "2025/01") continue;
  const { games = [] } = await get(months.at(-1).split("/pub/")[1]);
  let taken = 0;
  for (const g of games.reverse()) {
    if (taken === 10) break;
    if (
      !g.accuracies ||
      g.rules !== "chess" ||
      !g.pgn ||
      !g.rated ||
      /SetUp/.test(g.pgn)
    )
      continue;
    if (!["rapid", "blitz", "bullet"].includes(g.time_class)) continue;
    const moves = g.pgn
      .split("\n\n")
      .slice(1)
      .join(" ")
      .replace(/\{[^}]*\}/g, "")
      .replace(/\d+\.+/g, "")
      .replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, "")
      .trim()
      .split(/\s+/);
    if (moves.length < 16 || moves.length > 160) continue;
    const b = Math.min(12, Math.floor((g.white.rating + g.black.rating) / 400));
    if ((perBand[b] || 0) >= Number(most)) continue;
    const clocks = [...g.pgn.matchAll(/\[%clk ([\d.:]+)\]/g)].map((m) => m[1]);
    perBand[b] = (perBand[b] || 0) + 1;
    taken++;
    n++;
    appendFileSync(
      file,
      JSON.stringify({
        group: i,
        moves: moves.join(" "),
        time: g.time_class,
        control: g.time_control,
        clocks: clocks.length === moves.length ? clocks.join(" ") : undefined,
        month: months.at(-1).slice(-7),
        ended: g.end_time ? Math.floor(g.end_time / 86400) : undefined,
        result:
          g.white.result === "win" ? 1 : g.black.result === "win" ? 0 : 0.5,
        rating: [g.white.rating, g.black.rating],
        accuracy: [g.accuracies.white, g.accuracies.black],
      }) + "\n",
    );
  }
  if (i % 100 === 0)
    console.log(
      new Date().toTimeString().slice(0, 8),
      i,
      n,
      slow,
      JSON.stringify(perBand),
    );
}
console.log("done", n, JSON.stringify(perBand));
