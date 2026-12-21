// Endgames every tournament player has to know, to be played out against the
// best defense. The tablebase says after each move whether the win or the
// draw is still there.
import type { Chess } from "chessops/chess";
import { terminal } from "./game";
import type { Table, Verdict } from "./online";
import type { Line } from "./shared";
import { isDue, type Book, type Progress } from "./training";
export type Side = "white" | "black";
export type Lesson = {
  id: string;
  group: string;
  title: string;
  /** 1 for the first steps, 4 for master technique. */
  level: 1 | 2 | 3 | 4;
  fen: string;
  /** The side the student plays. */
  side: Side;
  goal: "win" | "draw";
  /** The lesson ends with checkmate, not just with a won position. */
  mate?: boolean;
  /** For a win that needs no mate: a new queen is enough, even with pawns left. */
  queen?: boolean;
  /** Correct moves that prove a draw. */
  hold?: number;
  /** What to know before the first move. */
  idea: string;
};
export const levels = ["", "First steps", "Club", "Advanced", "Master"];
export const lessons: Lesson[] = [
  {
    id: "queen",
    group: "Checkmates",
    title: "Queen and king",
    level: 1,
    fen: "8/8/8/3k4/8/8/8/Q3K3 w - - 0 1",
    side: "white",
    goal: "win",
    mate: true,
    idea: "Shrink the box with the queen, a knight’s move away from the king. Then bring your own king and mate on the edge. Leave the king a square until then, or it is stalemate.",
  },
  {
    id: "rooks",
    group: "Checkmates",
    title: "Two rooks",
    level: 1,
    fen: "8/8/8/3k4/8/8/8/R3K2R w - - 0 1",
    side: "white",
    goal: "win",
    mate: true,
    idea: "The ladder: one rook guards a rank, the other checks on the next one. When the king comes close, swing the rook to the far side.",
  },
  {
    id: "rook",
    group: "Checkmates",
    title: "Rook and king",
    level: 1,
    fen: "8/8/8/3k4/8/8/8/R3K3 w - - 0 1",
    side: "white",
    goal: "win",
    mate: true,
    idea: "Cut the king off with the rook and walk your king up to face it. Check when the kings stand opposite each other, and the king has to step back a rank.",
  },
  {
    id: "bishops",
    group: "Checkmates",
    title: "Two bishops",
    level: 3,
    fen: "8/8/8/3k4/8/8/8/2B1KB2 w - - 0 1",
    side: "white",
    goal: "win",
    mate: true,
    idea: "Side by side the bishops build a wall the king cannot cross. Push it toward a corner with all three pieces and mate there.",
  },
  {
    id: "bishop-knight",
    group: "Checkmates",
    title: "Bishop and knight",
    level: 4,
    fen: "8/8/8/3k4/8/8/8/2B1KN2 w - - 0 1",
    side: "white",
    goal: "win",
    mate: true,
    idea: "Mate only works in a corner of the bishop’s color. First drive the king to any edge, then herd it along the edge to the right corner with the knight’s W-shaped path.",
  },
  {
    id: "square",
    group: "Pawn endings",
    title: "The square",
    level: 1,
    fen: "8/8/8/1k6/8/7P/8/1K6 w - - 0 1",
    side: "white",
    goal: "win",
    idea: "Draw a square from the pawn to the last rank. If the king cannot step into it, the pawn runs through on its own. Count before you move.",
  },
  {
    id: "catch",
    group: "Pawn endings",
    title: "Catch the pawn",
    level: 1,
    fen: "8/8/8/2k5/7P/8/8/K7 b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 5,
    idea: "The same square, from the other side. Step into it now and the pawn never gets home.",
  },
  {
    id: "front",
    group: "Pawn endings",
    title: "King in front of the pawn",
    level: 2,
    fen: "8/4k3/8/8/8/8/3KP3/8 w - - 0 1",
    side: "white",
    goal: "win",
    idea: "Lead with the king, not with the pawn. The king has to reach the squares two ranks ahead of the pawn, and a pawn that stays back keeps a spare move for the right moment.",
  },
  {
    id: "opposition",
    group: "Pawn endings",
    title: "The opposition",
    level: 2,
    fen: "8/8/8/4k3/8/4K3/4P3/8 b - - 0 1",
    side: "white",
    goal: "win",
    idea: "The kings face each other and Black has to move, so Black must give way. Go around on the other side, and keep the king ahead of the pawn.",
  },
  {
    id: "hold",
    group: "Pawn endings",
    title: "Hold the draw",
    level: 2,
    fen: "8/4k3/4P3/4K3/8/8/8/8 b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 6,
    idea: "Straight back, never to the side. Then you can meet the white king face to face, and the pawn only gets to the seventh rank with check or with stalemate.",
  },
  {
    id: "rook-pawn",
    group: "Pawn endings",
    title: "The rook pawn",
    level: 1,
    fen: "8/5k1K/7P/8/8/8/8/8 b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 5,
    idea: "A pawn on the edge rarely wins. Reach the corner yourself, or lock the other king in front of its own pawn. Here only one move keeps it locked in.",
  },
  {
    id: "reti",
    group: "Pawn endings",
    title: "Réti’s study",
    level: 3,
    fen: "7K/8/k1P5/7p/8/8/8/8 w - - 0 1",
    side: "white",
    goal: "draw",
    hold: 6,
    idea: "The pawn looks lost and the black one out of reach. But a king on the diagonal does two things at once: it comes closer to both pawns with every step.",
  },
  {
    id: "breakthrough",
    group: "Pawn endings",
    title: "The breakthrough",
    level: 2,
    fen: "7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1",
    side: "white",
    goal: "win",
    queen: true,
    idea: "Three pawns against three, and the kings are far away. Give up two of them in the right order and the third one runs through.",
  },
  {
    id: "lucena",
    group: "Rook endings",
    title: "The Lucena position",
    level: 3,
    fen: "6K1/4k1P1/8/8/8/8/7r/5R2 w - - 0 1",
    side: "white",
    goal: "win",
    idea: "The most important win in rook endings. Your king is stuck in front of the pawn, so build a bridge: check the king away, put the rook on the fourth rank, and it will block the checks when your king walks out.",
  },
  {
    id: "philidor",
    group: "Rook endings",
    title: "Philidor’s defense",
    level: 3,
    fen: "4k3/7R/r7/4PK2/8/8/8/8 w - - 0 1",
    side: "black",
    goal: "draw",
    hold: 12,
    idea: "The most important draw in rook endings. Keep the rook on your third rank so the king cannot come forward. The moment the pawn steps onto that rank, go to the far end and check from behind.",
  },
  {
    id: "vancura",
    group: "Rook endings",
    title: "The Vancura position",
    level: 4,
    fen: "R7/6k1/P4r2/8/8/4K3/8/8 w - - 0 1",
    side: "black",
    goal: "draw",
    hold: 12,
    idea: "Against a rook pawn, attack it from the side. Your rook checks the king away when it comes close, and returns to the pawn so the white rook can never leave the corner.",
  },
  {
    id: "queen-pawn",
    group: "Queen endings",
    title: "Queen against a pawn",
    level: 3,
    fen: "7K/8/8/8/8/8/4pk2/Q7 w - - 0 1",
    side: "white",
    goal: "win",
    idea: "The pawn is one step from queening and your king is far away. Check until the king has to step in front of its own pawn. That gives you one free move to bring your king closer. Repeat.",
  },
  {
    id: "bishop-pawn",
    group: "Queen endings",
    title: "The bishop pawn",
    level: 4,
    fen: "8/8/8/8/8/1Q6/2p5/1k5K b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 8,
    idea: "A pawn on the c or f file is the exception. Go to the corner and leave the pawn alone: if the queen takes it, you are stalemated.",
  },
  {
    id: "queen-rook",
    group: "Queen endings",
    title: "Queen against rook",
    level: 4,
    fen: "1k6/1r6/2K5/Q7/8/8/8/8 b - - 0 1",
    side: "white",
    goal: "win",
    idea: "Philidor’s position. Black has to move and the rook must leave its king. Wherever it goes, a series of checks ends in a fork that wins it.",
  },
  {
    id: "wrong-bishop",
    group: "Minor pieces",
    title: "The wrong bishop",
    level: 2,
    fen: "8/4k3/8/6KP/8/8/8/3B4 b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 6,
    idea: "A rook pawn and a bishop that does not control the queening square cannot win. Run to the corner now. Once you are there, nothing can drive you out.",
  },
  {
    id: "safe-corner",
    group: "Minor pieces",
    title: "Rook against bishop",
    level: 3,
    fen: "7k/8/6K1/8/2b5/8/8/R7 b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 10,
    idea: "Your king is safe in the corner your bishop does not control. Every check on the back rank is blocked by the bishop, and taking it would be stalemate.",
  },
];
/** A lesson counts as learned once it was played without a slip. */
export const learned = (p?: Progress) => !!p && p.clean > 0;
/** The lesson to do next: one that is due again, or the first new one. */
export function upNext(book: Book, after = "", now = Date.now()) {
  const from = lessons.findIndex((l) => l.id === after) + 1,
    order = [...lessons.slice(from), ...lessons.slice(0, from)].filter(
      (l) => l.id !== after,
    );
  return (
    order.find((l) => learned(book[l.id]) && isDue(book[l.id], now)) ||
    order.find((l) => !learned(book[l.id]))
  );
}
const other = (s: Side): Side => (s === "white" ? "black" : "white");
/** Whether a move keeps what the lesson is about. */
export const keeps = (l: Lesson, v: Verdict) =>
  v === "unknown" || v === "win" || (l.goal === "draw" && v === "draw");
/** How a lesson ended, if it has. `held` counts the student's correct moves. */
export function ended(
  l: Lesson,
  p: Chess,
  history: Chess[],
  held: number,
): "done" | "failed" | undefined {
  const end = terminal(p, history);
  if (end === "Checkmate") return p.turn === l.side ? "failed" : "done";
  if (end) return l.goal === "draw" ? "done" : "failed";
  if (l.goal === "draw") return held >= (l.hold || 10) ? "done" : undefined;
  if (l.mate) return;
  const foe = p.board[other(l.side)],
    mine = p.board[l.side];
  const heavy = mine.intersect(p.board.queen.union(p.board.rook)).nonEmpty();
  // What is left is one of the basic mates. It has to be the opponent's
  // move, so the piece that decides it was not just put where it can be taken.
  if (p.turn !== l.side) {
    if (foe.size() === 1 && heavy) return "done";
    if (l.queen && mine.intersect(p.board.queen).nonEmpty()) return "done";
  }
}
/**
 * The reply of the other side: the longest resistance in a lost position,
 * and in a drawn one the engine's most testing try if it does not lose.
 */
export function reply(t: Table, engine?: string) {
  const order: Verdict[] = ["win", "unknown", "draw", "loss"];
  const best = order.find((v) => t.moves.some((m) => m.verdict === v));
  const list = t.moves.filter((m) => m.verdict === best);
  if (!list.length) return;
  if (best === "draw" || best === "unknown")
    return (list.find((m) => m.uci === engine) || list[0]).uci;
  const far = (m: (typeof list)[number]) => Math.abs(m.dtm ?? m.dtz ?? 0);
  return list.reduce((a, b) =>
    (best === "loss" ? far(b) > far(a) : far(b) < far(a)) ? b : a,
  ).uci;
}
/** The move to show as a hint: the quickest one that keeps the goal. */
export function best(l: Lesson, t: Table) {
  const good = t.moves.filter(
    (m) => m.verdict === "win" || (l.goal === "draw" && m.verdict === "draw"),
  );
  const wins = good.filter((m) => m.verdict === "win");
  const far = (m: (typeof good)[number]) => Math.abs(m.dtm ?? m.dtz ?? 0);
  return (
    wins.length ? wins.reduce((a, b) => (far(b) < far(a) ? b : a)) : good[0]
  )?.uci;
}
/** Without the tablebase, Stockfish's score stands in for the exact result. */
export const verdictOf = (l: Line): Verdict =>
  l.mate !== undefined
    ? l.mate > 0
      ? "win"
      : "loss"
    : (l.cp || 0) >= 300
      ? "win"
      : (l.cp || 0) <= -300
        ? "loss"
        : "draw";
const rank = { loss: 0, unknown: 1, draw: 1, win: 2 };
/** A move judged by search keeps the goal unless a clearly better one existed. */
export const holds = (l: Lesson, bestLine: Line, played: Line) => {
  const top = verdictOf(bestLine),
    got = verdictOf(played);
  return rank[got] >= rank[top] || keeps(l, got);
};
