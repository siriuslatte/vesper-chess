// Collects the games of "Guess the move" for assets/classics.json.
//   npx tsx scripts/collect-classics.ts
// A move list is a fact and free to use. Notes and symbols of others are not,
// so only the moves, the players and the result are taken. Every game has to
// be found in two public places with the same moves, or it is left out:
//   mentor   PGN Mentor's files of players and tournaments, read from a copy
//            on GitHub (mainali123/Chess-Dataset)
//   shared   two files of brianerdelyi/ChessPGN on GitHub, CC0 1.0
//   masters  the masters database of the Lichess opening explorer
//   wiki     a Wikipedia page that prints the whole game
// Answers are kept in .tmp/classics, so nothing is asked for twice, and there
// is a pause after every request.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parsePgn, type Game, type PgnNodeData } from "chessops/pgn";
import { makeSan, parseSan } from "chessops/san";
import { makeSquare } from "chessops/util";
import { INITIAL_FEN, makeFen, position, uci } from "../src/game";
import { picks, type Pick } from "./classics-list";
const dir = ".tmp/classics/",
  agent = { "user-agent": "chess-study-tool/1.0" };
const places = {
  mentor: "https://raw.githubusercontent.com/mainali123/Chess-Dataset/HEAD/",
  shared: "https://raw.githubusercontent.com/brianerdelyi/ChessPGN/HEAD/",
  masters: "https://explorer.lichess.org/masters",
};
mkdirSync(dir, { recursive: true });
async function get(url: string, name: string, pause: number) {
  const file = dir + name.replace(/[^\p{L}\d]+(?=.*\.)/gu, "_");
  if (existsSync(file)) return readFileSync(file, "utf8");
  const r = await fetch(url, { headers: agent });
  if (!r.ok) throw Error(r.status + " from " + url);
  // The older files are not in UTF-8. Names are written by hand anyway.
  const text = await r.text();
  writeFileSync(file, text);
  await new Promise((ok) => setTimeout(ok, pause));
  return text;
}
/** One game as a source has it: the moves as written, and from-to squares. */
type Found = {
  sans: string[];
  ucis: string[];
  /** Spelled out, "Ng1xf3", as some pages write them. */
  long: string[];
  result: string;
  year: string;
  /** Event and place as the source names them, to compare by eye. */
  where: string;
};
function read(g: Game<PgnNodeData>): Found {
  const p = position(INITIAL_FEN),
    out: Found = {
      sans: [],
      ucis: [],
      long: [],
      result: g.headers.get("Result") || "",
      year: (g.headers.get("Date") || "").slice(0, 4),
      where: ["Event", "Site", "Date"].map((h) => g.headers.get(h)).join(", "),
    };
  for (const { san } of g.moves.mainline()) {
    const m = parseSan(p, san);
    if (!m || !("from" in m)) throw Error("Illegal move " + san);
    const written = makeSan(p, m);
    out.sans.push(written);
    out.ucis.push(uci(p, m));
    out.long.push(
      /^O/.test(written)
        ? written
        : (/^[KQRBN]/.test(written) ? written[0] : "") +
            makeSquare(m.from) +
            makeSquare(m.to) +
            (m.promotion ? written.at(written.search("=") + 1) : ""),
    );
    p.play(m);
  }
  // A mate on the board and the stated result have to agree.
  if (p.isCheckmate() && out.result !== (p.turn === "white" ? "0-1" : "1-0"))
    throw Error("The result does not fit the last move");
  return out;
}
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const isBy = (name: string, wanted: string) =>
  wanted.split("|").some((w) => plain(name).includes(plain(w)));
const near = (p: Pick, year: string) =>
  Math.abs(+year - p.year) <= (p.off || 0);
/** The one game of a file that is meant. */
async function file(p: Pick, path: string, place: string) {
  const raw = await get(
    place + path.split("/").map(encodeURIComponent).join("/") + ".pgn",
    path.split("/").at(-1)! + ".pgn",
    1500,
  );
  const games = parsePgn(raw.replace(/\r\n?/g, "\n"));
  const list = games.filter(
    (g) =>
      isBy(g.headers.get("White")!, p.find[0]) &&
      isBy(g.headers.get("Black")!, p.find[1]) &&
      g.headers.get("Result") === (p.winner === "white" ? "1-0" : "0-1") &&
      near(p, (g.headers.get("Date") || "").slice(0, 4)) &&
      (!p.round ||
        place !== places.mentor ||
        g.headers.get("Round") === p.round) &&
      (!p.length || [...g.moves.mainline()].length === p.length),
  );
  if (list.length !== 1) throw Error(list.length + " such games in " + path);
  return read(list[0]);
}
type Entry = {
  id: string;
  year: number;
  white: { name: string };
  black: { name: string };
};
/** Walks into the game until the masters database lists it by name. */
async function masters(p: Pick, line: string[] | undefined) {
  let id = p.masters;
  for (let n = 14; !id && line && n <= line.length; n += 6) {
    const text = await get(
      places.masters +
        "?" +
        new URLSearchParams({
          play: line.slice(0, n).join(","),
          moves: "3",
          topGames: "15",
        }),
      p.id + "-" + n + ".json",
      1500,
    );
    const { topGames, moves } = JSON.parse(text) as {
      topGames: Entry[];
      moves: { game: Entry | null }[];
    };
    id = [...topGames, ...moves.flatMap((m) => (m.game ? [m.game] : []))].find(
      (g) =>
        isBy(g.white.name, p.find[0]) &&
        isBy(g.black.name, p.find[1]) &&
        Math.abs(g.year - p.year) < 2,
    )?.id;
  }
  if (!id) throw Error("Not in the masters database");
  const raw = await get(places.masters + "/pgn/" + id, id + ".pgn", 1500);
  return read(parsePgn(raw)[0]);
}
// King, queen, rook, bishop and knight in the languages of the pages.
const letters: Record<string, string> = {
  en: "KQRBN",
  de: "KDTLS",
  fr: "RDTFC",
  es: "RDTAC",
  it: "RDTAC",
};
/** A page without its markup. Notes in brackets go too when asked. */
function bare(wiki: string, notes: boolean) {
  const text = wiki
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<ref[^>]*\/>/gi, " ")
    .replace(/<ref[\s\S]*?<\/ref>/gi, " ")
    .replace(/\{\{chess ?AN\|([^{}|]*)[^{}]*\}\}/gi, "$1")
    .replace(/\{\{(?:nowrap|nobreak|nobr)\|([^{}]*)\}\}/gi, "$1")
    .replace(/\{\{[^{}]*\}\}/g, " ")
    .replace(/<[^>]*>|&nbsp;/g, " ")
    .replace(/'{2,}/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/…/g, "...")
    .replace(/[–—−]/g, "-")
    .replace(/[×:](?=[a-h])/g, "x")
    .replace(/0-0(-0)?/g, (_, long) => (long ? "O-O-O" : "O-O"));
  return notes ? text : text.replace(/\([^()]*\)/g, " ");
}
/** The moves of a text with their numbers, such as "31:Bxe4" or "31:Bd3xe4". */
function numbered(text: string) {
  const move = "([A-Z]?[a-h]?[1-8]?[x-]?[a-h][1-8](?:=?[A-Z])?|O-O-O|O-O)",
    sign = "[+#!?†‡]*",
    out = new Set<string>();
  const all = new RegExp(
    "(\\d+)\\s*(\\.\\s*\\.{2,3}|\\.)\\s*" +
      move +
      sign +
      "(?:\\s*(?:e\\. ?p\\.)?\\s+" +
      move +
      sign +
      ")?",
    "g",
  );
  const add = (ply: number, m: string) =>
    out.add(ply + ":" + m.replace(/[=-]/g, (c) => (m[0] === "O" ? c : "")));
  for (let m; (m = all.exec(text)); all.lastIndex = m.index + m[1].length + 1) {
    const n = 2 * (+m[1] - 1),
      black = m[2].length > 1;
    add(n + +black, m[3]);
    if (!black && m[4]) add(n + 1, m[4]);
  }
  return out;
}
/** The half-moves of a game that a page does not print. */
async function wiki(page: string, { sans, long }: Found) {
  const [lang, title] = [page.slice(0, 2), page.slice(3)];
  const raw = await get(
      "https://" +
        lang +
        ".wikipedia.org/w/index.php?" +
        new URLSearchParams({ title, action: "raw" }),
      lang + "_" + title + ".txt",
      5000,
    ),
    // Pages print the moves in bold and put notes between them, so a reply
    // may stand far from its number.
    bold = [...raw.matchAll(/'''(.+?)'''/gs)].map((m) => m[1]).join(" "),
    seen = new Set(
      [bare(raw, true), bare(raw, false), bare(bold, true)].flatMap((t) => [
        ...numbered(t),
      ]),
    ),
    local = (s: string) =>
      s.replace(/[KQRBN]/g, (c) => letters[lang]["KQRBN".indexOf(c)]);
  return sans.flatMap((san, i) => {
    const short = san.replace(/[+#=]/g, ""),
      full = long[i],
      piece = /^[KQRBN]/.test(full) ? full[0] : "",
      from = full.slice(piece.length, piece.length + 2),
      to = full.slice(piece.length + 2);
    const ways = /^O/.test(short)
      ? [short]
      : [
          short,
          ...["", "x"].flatMap((x) => [
            piece + from + x + to,
            // A page may name the file or the rank where it need not.
            ...(piece
              ? [piece + from[0] + x + to, piece + from[1] + x + to]
              : []),
          ]),
        ];
    return ways.some((w) => seen.has(i + ":" + local(w)))
      ? []
      : [i + ":" + san];
  });
}
/** Every named opening by its position. */
const names = new Map<string, string>(),
  /** Every position on the way there, with the families it can lead to. */
  known = new Map<string, Set<string>>();
const family = (name: string) => name.split(":")[0];
for (const k of "abcde")
  for (const row of readFileSync("assets/" + k + ".tsv", "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)) {
    const [, name, line] = row.split("\t"),
      p = position(INITIAL_FEN);
    let at = "";
    for (const san of line.replace(/\d+\. /g, "").split(" ")) {
      p.play(parseSan(p, san)!);
      at = makeFen(p.toSetup(), { epd: true });
      known.set(at, (known.get(at) || new Set()).add(family(name)));
    }
    names.set(at, name);
  }
/** The opening by position, so another order of moves changes nothing. */
function opening(sans: string[]) {
  const p = position(INITIAL_FEN);
  let name = "",
    count = 0;
  sans.forEach((san, i) => {
    p.play(parseSan(p, san)!);
    const at = makeFen(p.toSetup(), { epd: true }),
      ways = known.get(at);
    if (!ways) return;
    count = i + 1;
    name =
      names.get(at) ||
      (ways.size === 1 && !ways.has(family(name)) ? [...ways][0] : name);
  });
  return { name, count };
}
const out = [];
for (const p of picks) {
  try {
    const first = p.mentor ? await file(p, p.mentor, places.mentor) : undefined,
      second = p.shared
        ? await file(p, p.shared, places.shared)
        : !first || !p.wiki
          ? await masters(p, first?.ucis)
          : undefined,
      game = (first || second)!;
    if (first && second && first.ucis.join() !== second.ucis.join()) {
      const at = first.ucis.findIndex((m, i) => m !== second.ucis[i]);
      throw Error(
        "The sources differ: " +
          first.sans.length +
          " and " +
          second.sans.length +
          " half-moves, first at " +
          at +
          ", " +
          first.sans.slice(at, at + 4) +
          " against " +
          second.sans.slice(at, at + 4),
      );
    }
    if (p.wiki) {
      const missing = (await wiki(p.wiki, game)).filter(
        (m) => !p.known?.includes(m),
      );
      if (missing.length) throw Error("Not on the page: " + missing.join(" "));
    }
    if (game.result !== (p.winner === "white" ? "1-0" : "0-1"))
      throw Error("Result " + game.result);
    for (const g of [first, second])
      if (g && !near(p, g.year)) throw Error("Year " + g.year);
    const black = +(p.winner === "black"),
      line = opening(game.sans);
    // The student begins with the first move after the known ones.
    let from = Math.max(6, line.count);
    if (from % 2 !== black) from++;
    const key = 2 * (p.key - 1) + black;
    out.push({
      id: p.id,
      white: p.white,
      black: p.black,
      year: p.year,
      event: p.event,
      winner: p.winner,
      opening: p.opening || line.name,
      moves: game.sans.join(" "),
      from,
      key,
    });
    console.log(
      p.id.padEnd(24),
      String(game.sans.length).padStart(3),
      "from",
      String(from).padStart(2),
      "key",
      p.key + (black ? "..." : ".") + game.sans[key],
      "|",
      [p.event, p.year].join(", "),
      "|",
      ...[first, second].flatMap((g) => (g ? [g.where] : [])),
    );
  } catch (e) {
    console.log(p.id.padEnd(24), "LEFT OUT:", (e as Error).message);
  }
}
out.sort((a, b) => a.year - b.year);
writeFileSync("assets/classics.json", JSON.stringify(out, null, 1) + "\n");
console.log(out.length + " of " + picks.length + " games");
