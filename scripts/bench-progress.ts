// How long the pages of Progress and Home take to work out what they show, with
// the made-up season repeated to a few hundred games. Nothing is drawn.
//
//   npx tsx scripts/bench-progress.ts [games]
import { readFileSync } from "node:fs";
import { duel, turns } from "../src/duel";
import { mine } from "../src/games";
import { ledger } from "../src/ledger";
import { owner, slips } from "../src/mistakes";
import { byPace, course, longest, lows, rushed, timed } from "../src/pace";
import { byPhase, form, played } from "../src/progress";
import { rhythm } from "../src/rhythm";
import { weaknesses } from "../src/weakness";
import {
  compared,
  labelled,
  measured,
  options,
  parts,
  pools,
  spots,
} from "../src/trends";
import { season, STUDENT } from "../tests/season";
const count = Number(process.argv[2]) || 300,
  book = Array.from("abcde", (k) =>
    readFileSync("assets/" + k + ".tsv", "utf8").trim(),
  ).join("\n"),
  base = season();
const items = Array.from({ length: count }, (_, i) => {
  const s = base[i % base.length],
    n = Math.floor(i / base.length);
  // Every copy is a game of its own, so that no cache helps by accident.
  return structuredClone({
    ...s,
    id: s.id + "-" + n,
    pgn: s.pgn + "\n".repeat(n),
    date: s.date - n * 70 * 86400000,
  });
});
let total = 0;
function time<T>(name: string, run: () => T): T {
  const from = performance.now(),
    out = run(),
    ms = performance.now() - from;
  total += ms;
  console.log(name.padEnd(34) + ms.toFixed(0).padStart(6) + " ms");
  return out;
}
console.log(items.length + " games");
// The app does this when it starts, to find out who the student is.
time("start: parse the files", () => owner(items));
const games = time("read the games", () => mine(items, STUDENT, book));
time("filters and metrics", () => [options(games), measured(games)]);
for (const range of ["30", "all"] as const) {
  const { list } = time(range + ": tiles", () => compared(games, range));
  time(range + ": chart", () => spots(list, "accuracy"));
  time(range + ": parts, first", () => parts(list, false));
  time(range + ": parts, a moment later", () => parts(list));
  time(range + ": labels, ratings", () => [labelled(list), pools(list)]);
}
time("Mistakes page", () => ledger(games));
time("Opponents page", () => [duel(games), turns(games), rhythm(games)]);
time("Time page", () => {
  const list = timed(games);
  return [byPace(list), course(list), rushed(list, STUDENT), lows(list)];
});
time("Time page, longest", () => longest(games, 6));
const list = time("Home: games", () => played(items, STUDENT));
time("Home: weaknesses", () => weaknesses(list));
time("Home: form and phases", () => [form(list), byPhase(list)]);
time("Home: mistakes", () => slips(items, STUDENT));
console.log("total".padEnd(34) + total.toFixed(0).padStart(6) + " ms");
