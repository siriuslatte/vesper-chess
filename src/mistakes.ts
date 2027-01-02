// Positions from the student's own reviewed games where a better move was
// there. They come back as exercises until the right move sticks. Nothing
// here leaves the computer.
import { emptyHeaders, parsePgn } from "chessops/pgn";
import { mainTrace, parseGames, tagIn, type RecordGame } from "./game";
import type { Row } from "./review";
import type { Study } from "./store";
import { isDue, type Book } from "./training";
export type Slip = {
  id: string;
  study: string;
  /** Half-move of the game. */
  i: number;
  fen: string;
  /** Moves from that position up to the one that went wrong. */
  moves: string[];
  /** The move before, as written. */
  last?: string;
  /** What was played in the game, as written. */
  played: string;
  row: Row;
  white: boolean;
  /** Who it was against, or what the game was. */
  title: string;
  date: number;
};
const tag = (g: RecordGame, k: string) => {
  const v = g.headers.get(k) || "";
  return v === "?" ? "" : v;
};
const plain = (s: string) => s.trim().toLowerCase();
/** Whether two texts are the name of the same player. */
export const same = (a: string, b: string) => plain(a) === plain(b);
const parsed = new Map<string, RecordGame>();
/** The moves and tags of a saved game, read once. */
export function gameOf(s: Study) {
  let g = parsed.get(s.pgn);
  if (!g) parsed.set(s.pgn, (g = readable(s) || parseGames(s.pgn)[0]));
  return g;
}
/**
 * A game of an account or a large file was checked when it came in. Reading it
 * without another check is ten times as fast, and there can be thousands.
 */
function readable(s: Study): RecordGame | undefined {
  if (!(s.source || s.quiet) || s.pgn !== s.original) return;
  const [g] = parsePgn(s.pgn, emptyHeaders);
  return g?.moves.children.length ? g : undefined;
}
/** Imported games, which carry the names people play under. */
const imported = (items: Study[]) =>
  items.filter((s) => !s.example && !s.match);
/** Names in the imported games, the most frequent first. */
export function names(items: Study[]): [string, number][] {
  const count = new Map<string, [string, number]>();
  for (const s of imported(items))
    for (const k of ["White", "Black"]) {
      const name = tagIn(s.pgn, k);
      if (!name || /^(white|black|you)$/i.test(name)) continue;
      const [, n = 0] = count.get(plain(name)) || [];
      count.set(plain(name), [name, n + 1]);
    }
  return [...count.values()].sort((a, b) => b[1] - a[1]);
}
/**
 * The student's own name in imported games. A chosen name wins. Otherwise it
 * is the one name that turns up in most of the games.
 */
export function owner(items: Study[], chosen = "") {
  const all = names(items);
  if (chosen && all.some(([n]) => plain(n) === plain(chosen))) return chosen;
  const games = imported(items).length,
    [first, second] = all;
  if (!first || first[1] < 2 || first[1] < 0.6 * games) return "";
  return second && second[1] === first[1] ? "" : first[0];
}
/** The side the student had, when that is known. */
export function sideOf(s: Study, me: string): "white" | "black" | undefined {
  const known = s.match?.side || s.own;
  if (known) return known === "White" ? "white" : "black";
  if (!me || s.example) return;
  if (plain(tagIn(s.pgn, "White")) === plain(me)) return "white";
  if (plain(tagIn(s.pgn, "Black")) === plain(me)) return "black";
}
/**
 * A bot game that was taken up from a position. Its result and the moves up to
 * there say nothing about the student.
 */
export const takenUp = (s: Study) => s.match?.from !== undefined;
/** The part of a review the two players of a game played themselves. */
export const ownRows = (s: Study, rows: Row[]) =>
  s.match?.from ? rows.filter((r) => r.i >= s.match!.from!) : rows;
/** The rating a game states for one of its players, if it does. */
export function statedRating(s: Study, side: "white" | "black") {
  try {
    const elo = Number(
      tag(gameOf(s), side === "white" ? "WhiteElo" : "BlackElo"),
    );
    return elo > 0 ? elo : undefined;
  } catch {}
}
/**
 * The student's rating where they play, from their newest game that states
 * it. A bot game states none for them.
 */
export function usualRating(items: Study[], me: string) {
  let newest = -Infinity,
    found: number | undefined;
  for (const s of items) {
    if (s.match || s.example || s.date <= newest) continue;
    const side = sideOf(s, me),
      elo = side && statedRating(s, side);
    if (elo) [newest, found] = [s.date, elo];
  }
  return found;
}
/** A move worth practicing again: clearly worse than one that was available. */
export const costly = (r: Row) =>
  ["Mistake", "Miss", "Blunder"].includes(r.label) &&
  !r.uncertain &&
  !r.forced &&
  r.loss >= 0.08 &&
  r.b >= 0.1 &&
  r.best.pv[0] !== r.actual.pv[0];
type Known = Pick<Study, "id" | "pgn" | "date" | "match"> & {
  side?: string;
  list: Slip[];
};
const known = new WeakMap<Row[], Known>();
/** The exercises of one game. It is played through once and remembered. */
function slipsOf(s: Study, all: Row[], side?: "white" | "black"): Slip[] {
  const old = known.get(all),
    { id, pgn, date, match } = s;
  if (
    old?.pgn === pgn &&
    old.id === id &&
    old.date === date &&
    old.match === match &&
    old.side === side
  )
    return old.list;
  const list: Slip[] = [],
    rows = ownRows(s, all).filter(
      (r) => costly(r) && (!side || r.white === (side === "white")),
    );
  known.set(all, { id, pgn, date, match, side, list });
  if (!rows.length) return list;
  let g: RecordGame;
  try {
    g = gameOf(s);
  } catch {
    return list;
  }
  const { root, nodes } = mainTrace(g);
  const foe = side
    ? tag(g, side === "white" ? "Black" : "White")
    : [tag(g, "White"), tag(g, "Black")].filter(Boolean).join(" – ");
  for (const r of rows) {
    if (!nodes[r.i]) continue;
    list.push({
      id: id + ":" + r.i,
      study: id,
      i: r.i,
      fen: root.fen,
      moves: root.moves.slice(0, r.i),
      last: nodes[r.i - 1]?.data.san,
      played: nodes[r.i].data.san,
      row: r,
      white: r.white,
      title: foe ? (side ? "Against " + foe : foe) : "Your game",
      date,
    });
  }
  return list;
}
/**
 * Exercises from every reviewed game, the newest games first. Games where the
 * student's side is unknown give the mistakes of both players.
 */
export function slips(items: Study[], me: string): Slip[] {
  const out: Slip[] = [];
  for (const s of [...items].sort((a, b) => b.date - a.date)) {
    if (s.example || !s.report?.complete) continue;
    out.push(...slipsOf(s, s.report.rows, sideOf(s, me)));
    if (out.length >= 400) break;
  }
  return out;
}
/** Just these exercises, in this order, however old their games are. */
export function chosen(items: Study[], me: string, ids: string[]): Slip[] {
  const games = new Set(ids.map((id) => id.slice(0, id.lastIndexOf(":")))),
    // One game at a time, since slips() stops after a few hundred.
    list = items.flatMap((s) => (games.has(s.id) ? slips([s], me) : []));
  return ids.flatMap((id) => list.find((x) => x.id === id) || []);
}
/** Exercises whose time has come first, then the ones never tried. */
export function dueSlips(list: Slip[], book: Book, now = Date.now()) {
  const fresh = list.filter((x) => !book[x.id]),
    again = list
      .filter((x) => isDue(book[x.id], now))
      .sort((a, b) => book[a.id].due - book[b.id].due);
  return [...again, ...fresh];
}
