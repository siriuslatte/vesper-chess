// Moves entered with the keyboard, the way they are written on a score sheet
// ("Nf3", "exd5", "O-O") or from square to square ("e7e8q"). It looks only at
// the board and the moves to choose from, so it reads premoves as well.
import type { Board } from "chessops/board";
import { parseSquare } from "chessops/util";
/** What typed text says so far. */
export type Reading = {
  /** The move it can only mean, to be played at once. */
  now?: string;
  /** A whole move that could still go on: "O-O" on the way to "O-O-O". */
  pause?: string;
  /** The move Enter plays: a whole one, or the only one it can become. */
  enter?: string;
  /** The same step of a pawn, once for each piece it can become. */
  promotions?: string[];
  /** The moves it may mean, as written, when it means more than one. */
  names: string[];
  /** Whether it is the beginning of any move. */
  fits: boolean;
};
const letters = {
  pawn: "",
  knight: "N",
  bishop: "B",
  rook: "R",
  queen: "Q",
  king: "K",
};
/** Letters and digits of a move, and the signs people write between them. */
export const typable = /^[a-hnrqkox0-8=+#:-]$/i;
/** Only a letter begins a move, and the zero of 0-0. */
export const begins = /^[a-hnrqko0]$/i;
type Way = {
  uci: string;
  name: string;
  /** Everything that means this move, without its signs. */
  forms: string[];
  /** What means it only when nothing is written that way: "bc4" for Bc4. */
  loose: string[];
  /** A form that leaves out what a pawn becomes. */
  bare: string[];
};
function ways(grid: Board, moves: string[]): Way[] {
  const list = moves.map((uci) => {
    const from = uci.slice(0, 2),
      to = uci.slice(2, 4),
      piece = grid.get(parseSquare(from)!);
    return { uci, from, to, piece, letter: piece ? letters[piece.role] : "" };
  });
  return list.map(({ uci, from, to, piece, letter }) => {
    const [file, rank] = from,
      last = uci[4] || "",
      way: Way = { uci, name: "", forms: [], loose: [], bare: [] };
    const takes =
      grid.get(parseSquare(to)!) && piece?.color !== undefined
        ? grid.get(parseSquare(to)!)!.color !== piece.color
        : false;
    if (piece?.role === "pawn") {
      const step = file === to[0] ? to : file + to;
      way.forms = [step + last, from + to + last];
      if (last) way.bare = [step, from + to];
      way.name =
        (file === to[0] ? to : file + "x" + to) +
        (last && "=" + last.toUpperCase());
      return way;
    }
    if (piece?.role === "king" && file === "e" && /[cg]/.test(to[0])) {
      way.name = to[0] === "g" ? "O-O" : "O-O-O";
      way.forms = [way.name.replaceAll("-", ""), from + to];
      return way;
    }
    way.forms = [
      letter + to,
      letter + file + to,
      letter + rank + to,
      letter + from + to,
      // Which one it was, said afterwards.
      letter + to + file,
      letter + to + rank,
      from + to,
    ];
    if (letter === "B") way.loose = ["b" + to];
    const others = list.filter(
        (x) => x.letter === letter && x.to === to && x.from !== from,
      ),
      which = !others.length
        ? ""
        : others.every((x) => x.from[0] !== file)
          ? file
          : others.every((x) => x.from[1] !== rank)
            ? rank
            : from;
    way.name = letter + which + (takes ? "x" : "") + to;
    return way;
  });
}
/** "nXf3" is "Nf3". A small b stays the pawn. */
function plain(text: string) {
  const bare = text.replace(/[x=+#:-]/gi, "").replace(/[0o]/gi, "O"),
    head =
      /^[nrqkB]/i.test(bare) && bare[0] !== "b" ? bare[0].toUpperCase() : "";
  if (head) return head + bare.slice(1).toLowerCase();
  return bare[0] === "O" ? bare : bare.toLowerCase();
}
export function read(text: string, grid: Board, moves: string[]): Reading {
  const said = plain(text),
    // Castling is listed twice, once for the square of the rook.
    all = ways(grid, [...new Set(moves)]);
  if (!said) return { names: [], fits: false };
  const whole = all.filter((w) => w.forms.includes(said)),
    loose = all.filter((w) => w.loose.includes(said)),
    // Without its last letter a pawn's step still means a single move when
    // there is only one piece it can become.
    bare = all.filter((w) => w.bare.includes(said)),
    full = [...whole, ...loose, ...(bare.length === 1 ? bare : [])],
    more = all.filter(
      (w) =>
        !full.includes(w) &&
        [...w.forms, ...w.loose].some((f) => f.startsWith(said)),
    ),
    fits = !!(full.length || more.length);
  if (bare.length > 1)
    return { promotions: bare.map((w) => w.uci), names: [], fits };
  if (full.length > 1)
    return {
      // Written with a small letter it is the pawn.
      enter: whole.length === 1 ? whole[0].uci : undefined,
      names: full.map((w) => w.name),
      fits,
    };
  if (full.length) {
    const [{ uci }] = full,
      // Someone may be on the way to "O-O-O", or about to add "=Q".
      ends = !more.length && said !== "OO" && !bare.length;
    return { [ends ? "now" : "pause"]: uci, enter: uci, names: [], fits };
  }
  return {
    enter: more.length === 1 ? more[0].uci : undefined,
    names: [],
    fits,
  };
}
