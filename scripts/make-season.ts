// Builds tests/fixtures/season.json.gz: ten weeks of one made-up student's
// games, reviewed by the real engine, for the tests of everything that reads
// a history of games. The games are public ones of the Lichess database (CC0)
// that came without names, collected as tab-separated lines:
//   npx tsx scripts/make-season.ts <games.tsv>
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { Pool, pathsAt } from "../src/engine";
import { parseGames } from "../src/game";
import { review, theory, type Row } from "../src/review";
import { defaults, type Config, type Line } from "../src/shared";
type Raw = {
  control: string;
  elo: [number, number];
  result: string;
  end: string;
  sans: string[];
  clocks: number[];
};
const all: Raw[] = readFileSync(process.argv[2], "utf8")
  .split("\n")
  .map((line) => line.split("\t"))
  .filter((f) => f.length >= 11)
  .map((f) => ({
    control: f[1],
    elo: [+f[2], +f[3]],
    result: f[4],
    end: f[5],
    sans: f[8].split(" "),
    clocks: f[10].trim().split(" ").map(Number),
  }));
/** What the student plays: an opening, the side, how often, and the clocks. */
const wishes: [string, "White" | "Black", string[]][] = [
  [
    "e4 e5 Nf3 Nc6 Bc4",
    "White",
    ["180+0", "180+2", "600+0", "300+0", "60+0", "600+0", "180+0"],
  ],
  ["e4 e5 Nf3 d6", "White", ["180+0", "600+0", "300+3"]],
  ["e4 c5", "White", ["180+0", "300+0", "600+0", "180+2"]],
  ["e4 d5 exd5 Qxd5", "White", ["180+0", "600+0"]],
  ["e4 c6 d4 d5", "Black", ["180+0", "180+2", "600+0", "300+0", "600+0"]],
  ["e4 c6 Nf3 d5", "Black", ["180+0", "600+0"]],
  ["d4 d5 c4", "Black", ["180+0", "600+0", "300+0"]],
  ["d4 d5 Bf4", "Black", ["180+0", "600+0", "300+3"]],
  ["d4 Nf6", "Black", ["180+0"]],
];
const used = new Set<Raw>(),
  picked: { raw: Raw; side: "White" | "Black" }[] = [];
for (const [root, side, controls] of wishes)
  for (const control of controls) {
    const mine = side === "White" ? 0 : 1,
      flags = picked.filter((x) => x.raw.end === "Time forfeit").length;
    const raw = all.find(
      (g) =>
        !used.has(g) &&
        g.control === control &&
        g.sans.join(" ").startsWith(root) &&
        g.sans.length >= 40 &&
        g.sans.length <= 96 &&
        g.clocks.length === g.sans.length &&
        // A student who slowly gets better, among equals.
        Math.abs(g.elo[mine] - (1120 + 8 * picked.length)) < 60 &&
        (g.end === "Normal" || flags < 6),
    );
    if (!raw) {
      console.log("none for", root, side, control);
      continue;
    }
    used.add(raw);
    picked.push({ raw, side });
  }
// Mixed up by a fixed step, so openings and clocks do not come in blocks.
const order = picked.map((_, i) => picked[(i * 11) % picked.length]);
if (new Set(order).size !== picked.length) throw Error("Change the step");
const foes = ["Birch", "Cole", "Dune", "Elm", "Flint", "Gale", "Heath", "Iris"];
const clock = (s: number) =>
  Math.floor(s / 3600) +
  ":" +
  String(Math.floor((s % 3600) / 60)).padStart(2, "0") +
  ":" +
  String(s % 60).padStart(2, "0");
const pool = new Pool(pathsAt(resolve("engines")), ""),
  book = Array.from("abcde", (k) =>
    readFileSync("assets/" + k + ".tsv", "utf8").trim(),
  ).join("\n"),
  replies = JSON.parse(readFileSync("assets/replies.json", "utf8")),
  c: Config = { ...defaults, threads: 4, preset: "Quick" };
const short = (l?: Line) => l && { ...l, pv: l.pv.slice(0, 6), wdl: undefined };
const games = [];
let info: Row["info"] | undefined;
for (const [n, { raw, side }] of order.entries()) {
  const foe = foes[(n * 5) % foes.length],
    white = side === "White";
  const headers = {
    Event: "Rated game",
    Site: "Test",
    Date: "????.??.??",
    White: white ? "Arden" : foe,
    Black: white ? foe : "Arden",
    Result: raw.result,
    WhiteElo: raw.elo[0],
    BlackElo: raw.elo[1],
    TimeControl: raw.control.replace(/\+0$/, ""),
    Termination: raw.end,
  };
  const pgn =
    Object.entries(headers)
      .map(([k, v]) => "[" + k + ' "' + v + '"]')
      .join("\n") +
    "\n\n" +
    raw.sans
      .map(
        (san, i) =>
          (i % 2 ? i / 2 + 0.5 + "... " : i / 2 + 1 + ". ") +
          san +
          " {[%clk " +
          clock(raw.clocks[i]) +
          "]}",
      )
      .join(" ") +
    " " +
    raw.result;
  const g = parseGames(pgn)[0],
    rows = await review(
      g,
      theory(g, book, replies),
      c,
      (q) => pool.search(q, c),
      () => {},
    );
  info ??= rows[0].info;
  games.push({
    // Ten weeks, the last game a few hours ago, three on some days.
    ago: Math.round((order.length - 1 - n) ** 1.32 * 0.87 * 10) / 10,
    side,
    foe,
    pgn,
    rows: rows.map(({ info: _, second, ...r }) => ({
      ...r,
      best: short(r.best),
      actual: short(r.actual),
      ...(r.threat && { threat: short(r.threat) }),
      ...(second && { second: short(second) }),
    })),
  });
  console.log(n + 1, side, raw.control, raw.result, raw.sans.length);
}
pool.close();
const text = JSON.stringify({ info, config: c, games });
writeFileSync("tests/fixtures/season.json.gz", gzipSync(text, { level: 9 }));
console.log(games.length, "games,", text.length, "characters");
process.exit(0);
