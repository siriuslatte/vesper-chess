// What the student's games say about their openings: which ones they play, how
// those go, where the known moves end, and which positions keep costing points.
import { Chess } from "chessops/chess";
import { makeFen, parseFen } from "chessops/fen";
import { parseSan } from "chessops/san";
import { accuracy } from "./accuracy";
import { sans as write, uci } from "./game";
import type { Mine } from "./games";
import type { Row } from "./review";
import { catalog, familyOf, walk, type Replies, type Side } from "./training";
/** Results and accuracy are only told from this many games on. */
export const ENOUGH = 3;
/** The opening is the first twelve moves of both sides. */
export const OPENING = 24;
const clean = (san: string) => san.replace(/[+#]/g, "");

// Positions. A library holds thousands of games, and replaying their openings
// with every rule checked would take a second. These moves were checked when
// the games were read, so here the pieces are only moved about.
const START = "rnbqkbnrpppppppp" + " ".repeat(32) + "PPPPPPPPRNBQKBNR";
/** The square a move names at this place, counted from a8 as a FEN does. */
const square = (m: string, at: number) =>
  m.charCodeAt(at) - 97 + 8 * (56 - m.charCodeAt(at + 1));
/** A move from or to these squares ends the right to castle there. */
const homes = new Map([
  [0, /q/],
  [4, /[kq]/g],
  [7, /k/],
  [56, /Q/],
  [60, /[KQ]/g],
  [63, /K/],
]);
/**
 * Walks along a game from the usual start. The function it gives returns the
 * position after so many half-moves as an EPD, asked for in rising order.
 */
export function follow(ucis: string[]) {
  const cells = [...START];
  let castling = "KQkq",
    ep = -1,
    ply = 0;
  function move(m: string) {
    const from = square(m, 0),
      to = square(m, 2),
      piece = cells[from],
      white = piece < "a",
      kind = piece.toLowerCase();
    cells[from] = " ";
    cells[to] = m[4] ? (white ? m[4].toUpperCase() : m[4]) : piece;
    if (kind === "p" && to === ep) cells[to + (white ? 8 : -8)] = " ";
    if (kind === "k" && Math.abs(to - from) === 2) {
      const right = to > from,
        rook = right ? to + 1 : to - 2;
      cells[(from + to) / 2] = cells[rook];
      cells[rook] = " ";
    }
    if (castling)
      for (const s of [from, to]) {
        const gone = homes.get(s);
        if (gone) castling = castling.replace(gone, "");
      }
    ep = kind === "p" && Math.abs(to - from) === 16 ? (from + to) / 2 : -1;
  }
  function epd() {
    const white = ply % 2 === 0;
    let board = "";
    for (let row = 0; row < 64; row += 8) {
      let gap = 0;
      if (row) board += "/";
      for (let n = row; n < row + 8; n++)
        if (cells[n] === " ") gap++;
        else {
          if (gap) board += gap;
          gap = 0;
          board += cells[n];
        }
      if (gap) board += gap;
    }
    const plain =
      board + (white ? " w " : " b ") + (castling.trim() || "-") + " ";
    // The square behind a pawn belongs to the position only when the pawn can
    // really be taken there. That is rare enough to ask for the full rules.
    const beside = ep + (white ? 8 : -8),
      taker = white ? "P" : "p";
    if (
      ep < 0 ||
      !(
        (beside % 8 > 0 && cells[beside - 1] === taker) ||
        (beside % 8 < 7 && cells[beside + 1] === taker)
      )
    )
      return plain + "-";
    const target = "abcdefgh"[ep % 8] + (8 - (ep >> 3));
    return makeFen(
      Chess.fromSetup(parseFen(plain + target + " 0 1").unwrap())
        .unwrap()
        .toSetup(),
      { epd: true },
    );
  }
  return (at: number) => {
    while (ply < at && ply < ucis.length) move(ucis[ply++]);
    return epd();
  };
}
let shelf: { book: string; lines: string[][]; paths: Set<string> } | undefined;
/** Every named line, and every start of one written as "e4 e5 Nf3". */
function named(book: string) {
  if (shelf?.book === book) return shelf;
  const lines = catalog(book).map((o) => o.sans.map(clean)),
    paths = new Set<string>();
  for (const line of lines) {
    let path = "";
    for (const san of line) paths.add((path += san + " "));
  }
  return (shelf = { book, lines, paths });
}
const total = (node: Replies[string]) => node.reduce((s, r) => s + r[1], 0),
  times = (node: Replies[string], san: string) =>
    node.find((r) => r[0] === clean(san))?.[1] || 0;
/** A move enough people play, by the rule that labels it "Book" in a review. */
function popular(node: Replies[string] = [], san: string) {
  const n = times(node, san);
  return n >= 100 && n / total(node) >= 0.1;
}
/** A move that leads to where most people come by another order of moves. */
const returns = (
  node: Replies[string] = [],
  san: string,
  next: Replies[string] = [],
) => total(next) >= 100 && times(node, san) < total(next) / 2;
/**
 * How many half-moves of a game are known. A review has labelled them. In
 * other games they are found the way a review finds them, along the named
 * lines and then along popular moves. A game that comes back to a known
 * position by an order of its own never left.
 */
export function known(
  g: Pick<Mine, "rows" | "sans" | "ucis">,
  book: string,
  replies: Replies,
) {
  const position = follow(g.ucis);
  let n = 0,
    path = "";
  if (g.rows.length) while (g.rows[n]?.label === "Book") n++;
  else {
    const { paths } = named(book);
    while (n < g.sans.length && paths.has((path += clean(g.sans[n]) + " ")))
      n++;
  }
  for (let node = replies[position(n)]; n < Math.min(14, g.sans.length);) {
    const san = g.sans[n],
      next = replies[position(n + 1)];
    // No book move costs this much, see classify() in review.ts.
    if (g.rows[n]?.loss > 0.1) break;
    if (!popular(node, san) && !returns(node, san, next)) break;
    node = next;
    n++;
  }
  return n;
}
/** One game as this page reads it. */
export type Look = {
  g: Mine;
  branch: string;
  /** Known half-moves, and who played the first move beyond them. */
  known: number;
  left?: "you" | "foe";
  /**
   * The student's first turn of their own: where they left the known moves,
   * or where they had to answer an opponent who did.
   */
  turn?: { ply: number; epd: string };
  /** Positions of a reviewed opening in which the student was to move. */
  turns: { ply: number; epd: string }[];
  /** Accuracy of the student's moves in the opening. */
  accuracy?: number;
};
/** "Two Knights Defense" of "Italian Game: Two Knights Defense, Knight Attack". */
export const branchOf = (name: string) =>
  name
    .slice(familyOf(name).length)
    .replace(/^[:,] /, "")
    .replace(/^with /, "With ")
    .split(",")[0] || "Main line";
/** Games that began from a position of their own have no opening. */
export const opened = (g: Mine) =>
  !!g.family &&
  !/\[FEN\s+"(?!rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR w KQkq -)/.test(
    g.s.pgn,
  );
/** Opening accuracy, by the same rule as on Home. */
function sharpness(g: Mine) {
  // Nothing after the tenth move belongs to the opening, and the move after
  // that one is needed to judge it.
  const early = g.rows.slice(0, 21),
    own = (r: Row) => r.white === g.white && r.phase === "Opening";
  return early.filter((r) => own(r) && !r.forced).length >= 4
    ? accuracy(early, own)
    : undefined;
}
/** The student's games with one side, oldest first. */
export function looks(
  games: Mine[],
  side: Side,
  book: string,
  replies: Replies,
): Look[] {
  const out: Look[] = [],
    first = side === "white" ? 0 : 1;
  for (const g of games) {
    if (g.white !== (side === "white") || !opened(g)) continue;
    const position = follow(g.ucis),
      n = known(g, book, replies),
      left =
        n >= g.sans.length
          ? undefined
          : n % 2 === first
            ? "you"
            : ("foe" as const),
      turns: Look["turns"] = [];
    for (let ply = first; ply < OPENING && ply < g.rows.length; ply += 2)
      turns.push({ ply, epd: position(ply) });
    const ply = left === "foe" ? n + 1 : n,
      turn =
        left && ply < g.sans.length
          ? turns.find((t) => t.ply === ply) || { ply, epd: position(ply) }
          : undefined;
    out.push({
      g,
      branch: branchOf(g.opening),
      known: n,
      left,
      turn,
      turns,
      accuracy: sharpness(g),
    });
  }
  return out;
}
export type Tally = {
  games: number;
  won: number;
  drawn: number;
  lost: number;
  /** In percent, once enough games stand behind it. */
  score?: number;
  accuracy?: number;
  /** Games with a review of the opening, which the accuracy rests on. */
  judged: number;
};
const mean = (list: number[]) => list.reduce((s, x) => s + x, 0) / list.length;
export function tally(list: Look[]): Tally {
  const scores = list.flatMap(({ g }) =>
      g.score === undefined ? [] : g.score,
    ),
    judged = list.flatMap((x) => (x.accuracy === undefined ? [] : x.accuracy)),
    count = (n: number) => scores.filter((x) => x === n).length;
  return {
    games: list.length,
    won: count(1),
    drawn: count(0.5),
    lost: count(0),
    score: scores.length >= ENOUGH ? mean(scores) * 100 : undefined,
    accuracy: judged.length >= ENOUGH ? mean(judged) : undefined,
    judged: judged.length,
  };
}
export type Group = Tally & { name: string; list: Look[] };
export type Family = Group & { branches: Group[] };
/** Games in groups, the largest first, and the latest played among equals. */
function grouped(list: Look[], by: (x: Look) => string): Group[] {
  const out = new Map<string, Look[]>();
  for (const x of list) {
    const k = by(x),
      old = out.get(k);
    if (old) old.push(x);
    else out.set(k, [x]);
  }
  return [...out]
    .map(([name, list]) => ({ name, list, ...tally(list) }))
    .sort(
      (a, b) =>
        b.games - a.games || b.list.at(-1)!.g.date - a.list.at(-1)!.g.date,
    );
}
export const families = (list: Look[]): Family[] =>
  grouped(list, (x) => x.g.family).map((f) => ({
    ...f,
    branches: grouped(f.list, (x) => x.branch),
  }));
/** A turn at which known moves ended, in one or more games. */
export type Exit = {
  epd: string;
  /** Games that came here. */
  games: number;
  /** The newest one in which the student played their usual move here. */
  g: Mine;
  ply: number;
  /** Their usual move, how often it came, and what the review said of it. */
  played: string;
  times: number;
  row?: Row;
};
/** The most frequent of a few things. The latest one wins among equals. */
function most<T>(list: T[], by: (x: T) => string) {
  const count = new Map<string, number>();
  for (const x of list) count.set(by(x), (count.get(by(x)) || 0) + 1);
  const top = Math.max(...count.values());
  return {
    times: top,
    // Games come oldest first.
    pick: list.findLast((x) => count.get(by(x)) === top)!,
  };
}
/** Where the student, or the opponent, leaves the known moves. */
export function exits(list: Look[], who: "you" | "foe"): Exit[] {
  const out = new Map<string, Look[]>();
  for (const x of list) {
    if (x.left !== who || !x.turn) continue;
    const old = out.get(x.turn.epd);
    if (old) old.push(x);
    else out.set(x.turn.epd, [x]);
  }
  return [...out]
    .map(([epd, all]) => {
      const move = (x: Look) => x.g.sans[x.turn!.ply],
        { times, pick } = most(all, move),
        // A reviewed game with the same move can say more than the newest.
        shown =
          all.findLast((x) => move(x) === move(pick) && x.g.rows.length) ||
          pick;
      return {
        epd,
        games: all.length,
        g: shown.g,
        ply: shown.turn!.ply,
        played: move(shown),
        times,
        row: shown.g.rows[shown.turn!.ply],
      };
    })
    .sort(
      (a, b) =>
        b.games - a.games ||
        (b.row?.loss || 0) - (a.row?.loss || 0) ||
        b.g.date - a.g.date,
    );
}
export type Other = { uci: string; san: string; kind: "better" | "usual" };
/** What to play there instead: the better move, or the one people play. */
export function instead(
  x: Exit,
  book: string,
  replies: Replies,
): Other | undefined {
  const sans = x.g.sans.slice(0, x.ply),
    p = walk(sans).history.at(-1)!,
    { row } = x,
    best = row && row.best.pv[0] !== row.actual.pv[0] ? row.best.pv[0] : "",
    better = (): Other => ({
      uci: best,
      san: write(p, [best])[0],
      kind: "better",
    });
  if (best && row!.loss > 0.02) return better();
  const own = clean(x.played),
    node = replies[x.epd] || [],
    top = node.find(([san]) => san !== own && popular(node, san))?.[0];
  // Rare positions are not among the popular ones, but may still be named.
  const next = new Map<string, number>();
  if (!top)
    for (const line of named(book).lines)
      if (
        line.length > sans.length &&
        line[sans.length] !== own &&
        sans.every((san, i) => clean(san) === line[i])
      ) {
        const san = line[sans.length];
        next.set(san, (next.get(san) || 0) + 1);
      }
  const san = top || [...next].sort((a, b) => b[1] - a[1])[0]?.[0],
    m = san && parseSan(p, san);
  if (m) {
    const move = uci(p, m);
    return { uci: move, san: write(p, [move])[0], kind: "usual" };
  }
  return best ? better() : undefined;
}
/** A position of the opening in which the student's move cost points. */
export type Spot = {
  epd: string;
  /** Reviewed games that came here, and in how many the move cost points. */
  reached: number;
  wrong: number;
  /** Expected points given away here, all games together. */
  cost: number;
  /** The newest game with the usual wrong move. */
  g: Mine;
  ply: number;
  played: string;
  row: Row;
  /** The exercise of the mistake room for this position, if there is one. */
  exercise?: string;
};
const costs = (r: Row) =>
  ["Inaccuracy", "Mistake", "Miss", "Blunder"].includes(r.label) &&
  !r.uncertain &&
  !r.forced &&
  r.best.pv[0] !== r.actual.pv[0];
/**
 * The positions that cost the most, whatever order the moves came in.
 * `exercises` holds the ids of the mistakes that can be practiced.
 */
export function weakSpots(list: Look[], exercises: Set<string>): Spot[] {
  type Place = { games: number; last?: Mine; bad: { g: Mine; ply: number }[] };
  const out = new Map<string, Place>();
  for (const { g, turns } of list)
    for (const { ply, epd } of turns) {
      let place = out.get(epd);
      if (!place) out.set(epd, (place = { games: 0, bad: [] }));
      // A game that comes back to a position counts once.
      if (place.last !== g) place.games++;
      place.last = g;
      if (costs(g.rows[ply])) place.bad.push({ g, ply });
    }
  return [...out]
    .filter(([, place]) => place.bad.length)
    .map(([epd, { games, bad }]) => {
      const id = (x: { g: Mine; ply: number }) => x.g.id + ":" + x.ply,
        { pick } = most(bad, (x) => x.g.sans[x.ply]),
        exercise = exercises.has(id(pick))
          ? pick
          : bad.findLast((x) => exercises.has(id(x)));
      return {
        epd,
        reached: games,
        wrong: new Set(bad.map((x) => x.g.id)).size,
        cost: bad.reduce((s, x) => s + x.g.rows[x.ply].loss, 0),
        g: pick.g,
        ply: pick.ply,
        played: pick.g.sans[pick.ply],
        row: pick.g.rows[pick.ply],
        exercise: exercise && id(exercise),
      };
    })
    .sort((a, b) => b.cost - a.cost || b.g.date - a.g.date);
}
/** The better move of a weak spot, as written. */
export const better = (x: Spot) =>
  write(walk(x.g.sans.slice(0, x.ply)).history.at(-1)!, [x.row.best.pv[0]])[0];
/** On which move of the game the known moves end, and who ended them. */
export function depths(list: Look[], last = 12) {
  const out = Array.from({ length: last }, (_, i) => ({
    move: i + 1,
    you: 0,
    foe: 0,
  }));
  for (const x of list)
    if (x.left) out[Math.min(last - 1, x.known >> 1)][x.left]++;
  return out;
}
/** A move with its number, "4. O-O" or "4… h6". */
export const numbered = (ply: number, san: string) =>
  (ply >> 1) + 1 + (ply % 2 ? "… " : ". ") + san;
