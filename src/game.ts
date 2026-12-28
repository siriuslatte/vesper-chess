import {
  Chess,
  castlingSide,
  isStandardMaterial,
  isImpossibleCheck,
  equalsIgnoreMoves,
} from "chessops/chess";
import { INITIAL_FEN, makeFen, parseFen } from "chessops/fen";
import {
  makePgn,
  parsePgn,
  walk,
  emptyHeaders,
  ChildNode,
  type Node,
  type Game,
  type PgnNodeData,
} from "chessops/pgn";
import { makeSan, parseSan } from "chessops/san";
import { makeUci, parseUci, kingCastlesTo, makeSquare } from "chessops/util";
import type { Move } from "chessops/types";
export type RecordGame = Game<PgnNodeData>;
export type Tree = Node<PgnNodeData>;
export type Root = { fen: string; moves: string[] };
export { INITIAL_FEN, makeFen, makePgn };
export function position(fen: string) {
  if (
    !/^[prnbqkPRNBQK1-8/]+ [wb] (?:K?Q?k?q?|-) (?:-|[a-h][36]) \d{1,4} [1-9]\d{0,3}$/.test(
      fen,
    )
  )
    throw Error("Use all six FEN fields, including the move counters.");
  const s = parseFen(fen).unwrap(),
    p = Chess.fromSetup(s).unwrap();
  if (!isStandardMaterial(p) || isImpossibleCheck(p))
    throw Error(
      "Impossible material or check. Check pawns, kings and attackers.",
    );
  if (
    s.epSquare !== p.epSquare ||
    (s.epSquare !== undefined && (s.halfmoves || s.board.get(s.epSquare)))
  )
    throw Error(
      "En passant needs a valid last double pawn push and halfmove 0.",
    );
  const rights = fen.split(" ")[2];
  if (
    !rights ||
    Array.from("KQkq").some(
      (c, i) => rights.includes(c) && !s.castlingRights.has([7, 0, 63, 56][i]),
    ) ||
    makeFen(p.toSetup()).split(" ")[2] !== rights ||
    (/[KQ]/.test(rights) && p.board.kingOf("white") !== 4) ||
    (/[kq]/.test(rights) && p.board.kingOf("black") !== 60)
  )
    throw Error("Castling rights require king and rook on their home squares.");
  return p;
}
export const fenOf = (g: RecordGame) => g.headers.get("FEN") || INITIAL_FEN;
export function uci(p: Chess, m: Move) {
  const side = castlingSide(p, m);
  return makeUci(side ? { ...m, to: kingCastlesTo(p.turn, side) } : m);
}
export function legal(p: Chess) {
  const list: string[] = [];
  for (const [from, dests] of p.allDests())
    for (const to of dests) {
      const a = uci(p, { from, to });
      if (p.board.getRole(from) === "pawn" && (to < 8 || to >= 56))
        for (const x of "qrbn") list.push(a + x);
      else list.push(a);
    }
  return list;
}
function validated(p: Chess, m: string) {
  const move = parseUci(m);
  if (!move || !p.isLegal(move) || uci(p, move) !== m)
    throw Error("Illegal move " + m);
  return move;
}
export function play(p: Chess, m: string) {
  const move = validated(p, m);
  const san = makeSan(p, move);
  p.play(move);
  return san;
}
export function replay(root: Root) {
  const p = position(root.fen),
    history = [p.clone()];
  for (const m of root.moves) {
    p.play(validated(p, m));
    history.push(p.clone());
  }
  return { p, history };
}
export function terminal(p: Chess, history: Chess[]) {
  if (p.isCheckmate()) return "Checkmate";
  if (p.isStalemate()) return "Stalemate";
  if (p.isInsufficientMaterial()) return "Insufficient material";
  if (p.halfmoves >= 100) return "Fifty-move draw";
  if (history.filter((h) => equalsIgnoreMoves(p, h)).length >= 3)
    return "Threefold repetition";
  return "";
}
export function sans(p: Chess, line: string[]) {
  const copy = p.clone(),
    out: string[] = [];
  for (const m of line) {
    try {
      out.push(play(copy, m));
    } catch {
      break;
    }
  }
  return out;
}
// chessops tolerates unknown tokens. Reject them before parsing to avoid silent truncation.
export function parseGames(source: string) {
  if (source.length > 4_000_000)
    throw Error("Split this file into PGNs under 4 MB.");
  const raw = source.trim().replace(/\r\n?/g, "\n").replace(/^%.*$/gm, "");
  const cleaned = raw.replace(
    /\[[\w+#=:-]+\s+"(?:[^"\\\n]|\\.)*"\s*\]|\{[^}]*\}|;[^\n]*/g,
    " ",
  );
  let depth = 0,
    tokens = 0;
  const unknown = cleaned
    .replace(
      /1\/2[-–—]1\/2|[10][-–—][10]|\*|\d+\.+|\.{3}|\$\d{1,4}|[?!]{1,2}|(?:[NBKRQ]?[a-h]?[1-8]?[-x]?[a-h][1-8](?:=?[nbrqNBRQ])?|[O0o][-–—][O0o](?:[-–—][O0o])?)[+#]?|[()]/g,
      (m) => {
        if (++tokens > 100000)
          throw Error("Split the file into smaller collections of games.");
        if (m === "(") depth++;
        if ((m === ")" && --depth < 0) || depth > 80)
          throw Error("Check PGN variation parentheses (maximum nesting 80).");
        return " ";
      },
    )
    .trim();
  if (unknown || depth)
    throw Error(
      unknown
        ? "Check PGN around “" +
            unknown.slice(0, 42) +
            "”. Use SAN moves and close comments."
        : "Close the open variation with ).",
    );
  const games = parsePgn(
    raw.replace(
      /\[[\w+#=:-]+\s+"(?:[^"\\\n]|\\.)*"\s*\]|\{[^}]*\}|;[^\n]*/g,
      (x) =>
        x.startsWith(";") ? "{" + x.slice(1).replaceAll("}", "") + "}" : x,
    ),
    emptyHeaders,
  );
  if (!games.length)
    throw Error("Paste a game in PGN format, for example 1. e4 e5 *");
  for (const [index, g] of games.entries()) {
    if (!g.moves.children.length && !g.headers.has("FEN"))
      throw Error(
        "No moves in game " + (index + 1) + ". Add moves or a FEN header.",
      );
    if (!/^(standard|chess|normal)$/i.test(g.headers.get("Variant") || "chess"))
      throw Error("Only standard chess is supported.");
    if (g.headers.get("SetUp") === "1" && !g.headers.get("FEN"))
      throw Error("SetUp requires a FEN header.");
    const start = position(fenOf(g));
    walk(g.moves, start, (p, d) => {
      const m = parseSan(p, d.san);
      if (!m)
        throw Error(
          "Game " +
            (index + 1) +
            ", move " +
            p.fullmoves +
            " (" +
            p.turn +
            "): check " +
            d.san +
            " or the starting FEN.",
        );
      d.san = makeSan(p, m);
      p.play(m);
    });
  }
  return games;
}
/** A tag of a game, read without looking at its moves. "?" says nothing. */
export function tagIn(pgn: string, name: string) {
  const v = pgn.match(
    new RegExp("\\[" + name + '\\s+"((?:[^"\\\\\\n]|\\\\.)*)"'),
  )?.[1];
  return v && v !== "?" ? v.replace(/\\(.)/g, "$1") : "";
}
export function trace(g: RecordGame, path: number[]) {
  const fen = fenOf(g),
    p = position(fen),
    history = [p.clone()],
    moves: string[] = [],
    nodes: ChildNode<PgnNodeData>[] = [];
  let tree = g.moves;
  for (const i of path) {
    const node = tree.children[i];
    if (!node) throw Error("Missing branch");
    const m = parseSan(p, node.data.san)!;
    moves.push(uci(p, m));
    p.play(m);
    history.push(p.clone());
    nodes.push(node);
    tree = node;
  }
  return { p, root: { fen, moves }, history, nodes, tree };
}
export const pathAt = (ply: number): number[] => Array(ply).fill(0);
export const mainTrace = (g: RecordGame) =>
  trace(g, pathAt([...g.moves.mainline()].length));
export function branch(g: RecordGame, path: number[], move: string) {
  const { p, tree } = trace(g, path),
    san = play(p, move);
  let i = tree.children.findIndex((d) => d.data.san === san);
  if (i === -1) i = tree.children.push(new ChildNode({ san })) - 1;
  return [...path, i];
}
export const sq = (s: number) => makeSquare(s);
export const demo =
  '[Event "Paris • 1858"]\n[White "Paul Morphy"]\n[Black "Duke & Count"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0';
