// Endgames every tournament player has to know, to be played out against the
// best defense. The tablebase says after each move whether the win or the
// draw is still there.
import type { Chess } from "chessops/chess";
import type { SquareSet } from "chessops/squareSet";
import { parseSquare } from "chessops/util";
import { legal, terminal } from "./game";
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
  /**
   * The main line of a study, both sides. The other side follows it as long as
   * the student does, where the longest resistance would miss the point.
   */
  line?: string[];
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
    id: "not-queen",
    group: "Checkmates",
    title: "Promote with care",
    level: 1,
    fen: "8/5P1k/5K2/8/8/8/8/8 w - - 0 1",
    side: "white",
    goal: "win",
    mate: true,
    idea: "Look at Black’s king before you promote. If a new queen leaves it no square, it is stalemate, so take a rook.",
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
    id: "sixth",
    group: "Pawn endings",
    title: "King on the sixth rank",
    level: 1,
    fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1",
    side: "white",
    goal: "win",
    idea: "With your king on the sixth rank ahead of the pawn the win is safe, whoever has to move. Step aside, stay on that rank and let the pawn walk through.",
  },
  {
    id: "connected",
    group: "Pawn endings",
    title: "Two pawns together",
    level: 1,
    fen: "8/8/8/5kP1/5P2/8/8/K7 w - - 0 1",
    side: "white",
    goal: "win",
    idea: "The pawns look after each other: if the king takes the one behind, the one in front runs. Leave them alone and bring your own king.",
  },
  {
    id: "trebuchet",
    group: "Pawn endings",
    title: "The trébuchet",
    level: 2,
    fen: "8/8/6K1/4p3/4P3/2k5/8/8 w - - 0 1",
    side: "white",
    goal: "win",
    idea: "The kings are after each other’s pawn. Once both stand next to them, the side to move loses its own, so let Black arrive first and then step in.",
  },
  {
    id: "two-one",
    group: "Pawn endings",
    title: "Two pawns against one",
    level: 2,
    fen: "8/8/1p1k4/8/PPK5/8/8/8 w - - 0 1",
    side: "white",
    goal: "win",
    queen: true,
    idea: "Do not push yet: a trade now would leave you with a drawn rook pawn. Walk your king in front of the pawns first.",
  },
  {
    id: "outside",
    group: "Pawn endings",
    title: "The outside passed pawn",
    level: 2,
    fen: "8/8/8/8/P3k1p1/4p1P1/4K3/8 w - - 0 1",
    side: "white",
    goal: "win",
    queen: true,
    idea: "The a-pawn is your decoy. Run it, and while Black’s king goes to catch it, yours takes everything on the other side.",
  },
  {
    id: "protected",
    group: "Pawn endings",
    title: "The protected passed pawn",
    level: 2,
    fen: "8/8/6p1/1pPk4/1P4K1/8/8/8 w - - 0 1",
    side: "white",
    goal: "win",
    queen: true,
    idea: "Black’s king may never leave the square of your c-pawn, and the b-pawn guards it for you. Win the pawn on the other side, then come back.",
  },
  {
    id: "spare",
    group: "Pawn endings",
    title: "The spare move",
    level: 3,
    fen: "8/8/7p/4pK2/3kP3/8/7P/8 w - - 0 1",
    side: "white",
    goal: "win",
    queen: true,
    idea: "Whoever has to move loses the pawn in the center. Count what the h-pawns have left, and keep the last move for yourself.",
  },
  {
    id: "distant",
    group: "Pawn endings",
    title: "The distant opposition",
    level: 3,
    fen: "8/5k2/8/8/8/8/3P2K1/8 w - - 0 1",
    side: "white",
    goal: "win",
    idea: "Kings can face each other from far away too. Step to the square that leaves three squares between them on one line, and Black has to give way.",
  },
  {
    id: "shoulder",
    group: "Pawn endings",
    title: "Shoulder the king",
    level: 3,
    fen: "5k2/8/1p6/1P4K1/8/8/8/8 w - - 0 1",
    side: "white",
    goal: "win",
    idea: "Both kings race to the b-pawns. A king loses no time on a detour, so take the path that keeps Black’s king out.",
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
    id: "triangle",
    group: "Pawn endings",
    title: "Triangulation",
    level: 4,
    fen: "2k5/8/p1P5/P2K4/8/8/8/8 w - - 0 1",
    side: "white",
    goal: "win",
    queen: true,
    idea: "With Black to move this would be won at once. Lose a move on purpose: your king can walk a triangle, while Black’s only has two squares.",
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
    id: "fifth-rank",
    group: "Rook endings",
    title: "Rook against pawn",
    level: 2,
    fen: "7K/8/3k4/2p5/8/8/8/7R w - - 0 1",
    side: "white",
    goal: "win",
    idea: "A pawn needs its king. Hold Black’s back with a rook on the fifth rank, and a pawn that walks on alone is lost.",
  },
  {
    id: "skewer",
    group: "Rook endings",
    title: "Rook in front of the pawn",
    level: 2,
    fen: "R7/P4k2/8/8/8/8/r7/7K w - - 0 1",
    side: "white",
    goal: "win",
    line: ["a8h8", "a2a7"],
    idea: "Your rook is in the way of its own pawn. Get it out with a threat: if Black takes the pawn, a check along the seventh rank wins the rook.",
  },
  {
    id: "trade",
    group: "Rook endings",
    title: "Trade the rooks",
    level: 2,
    fen: "4r3/3k4/8/3K4/2P5/8/8/4R3 w - - 0 1",
    side: "white",
    goal: "win",
    idea: "With the rooks on, this is only a draw. Your king is ahead of its pawn, so without them it is won.",
  },
  {
    id: "back-rank",
    group: "Rook endings",
    title: "Rook on the back rank",
    level: 2,
    fen: "6k1/1R6/6K1/6P1/8/8/8/r7 b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 8,
    idea: "Against a knight pawn you can simply wait. Keep your rook on the back rank, and White finds no way in.",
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
    id: "cut-off",
    group: "Rook endings",
    title: "Cut the king off",
    level: 3,
    fen: "3r4/8/5k2/3P4/3K4/8/8/R7 w - - 0 1",
    side: "white",
    goal: "win",
    queen: true,
    idea: "First your rook shuts Black’s king out on the far side of a file. Then your own king leads the pawn home.",
  },
  {
    id: "behind",
    group: "Rook endings",
    title: "Rook behind the pawn",
    level: 3,
    fen: "8/6k1/8/P7/7r/3K4/8/1R6 w - - 0 1",
    side: "white",
    goal: "win",
    queen: true,
    idea: "Put your rook behind the passed pawn. There it gets stronger with every step, and your king is free to walk up and help.",
  },
  {
    id: "short-side",
    group: "Rook endings",
    title: "The short side",
    level: 3,
    fen: "8/3K2k1/4P3/8/8/8/r7/4R3 b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 10,
    idea: "Your king belongs on the short side of the pawn, because your rook needs the long one. With three files between rook and pawn it can check from the side again and again.",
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
    id: "cochrane",
    group: "Rook endings",
    title: "The Cochrane defense",
    level: 4,
    fen: "3k4/7R/8/3K4/3B4/8/8/4r3 b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 14,
    idea: "Rook and bishop against rook is a draw if you pin the bishop to its king, with two ranks between the kings. When White’s king steps aside, yours goes the other way.",
  },
  {
    id: "saavedra",
    group: "Rook endings",
    title: "Saavedra’s study",
    level: 4,
    fen: "8/8/1KP5/3r4/8/8/8/k7 w - - 0 1",
    side: "white",
    goal: "win",
    line: [
      "c6c7",
      "d5d6",
      "b6b5",
      "d6d5",
      "b5b4",
      "d5d4",
      "b4b3",
      "d4d3",
      "b3c2",
      "d3d4",
      "c7c8r",
      "d4a4",
    ],
    idea: "The pawn outruns the rook, but every step of your king has to be right. Black’s last hope is a stalemate, and a pawn does not have to become a queen.",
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
    id: "queen-edge",
    group: "Queen endings",
    title: "Queen against a rook pawn",
    level: 3,
    fen: "8/8/8/8/4K3/8/pk6/3Q4 w - - 0 1",
    side: "white",
    goal: "win",
    line: ["d1d2", "b2b1", "e4d3", "a2a1q"],
    idea: "A rook pawn usually saves the draw, because the king in the corner is stalemated. Here yours is close enough: let Black promote, and mate.",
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
    id: "bishop-stop",
    group: "Minor pieces",
    title: "Stop the last pawn",
    level: 1,
    fen: "8/2K5/1P6/8/8/6k1/8/5b2 b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 4,
    idea: "Without its last pawn White has nothing left to win with. Put your bishop on a diagonal that crosses the pawn’s path, and give it up for the pawn.",
  },
  {
    id: "knight-behind",
    group: "Minor pieces",
    title: "Knight behind the pawn",
    level: 2,
    fen: "8/8/1k6/1P6/4N3/8/8/7K w - - 0 1",
    side: "white",
    goal: "win",
    idea: "Guard the pawn from behind. If the king takes the knight there, the pawn runs, so your own king has all the time it needs.",
  },
  {
    id: "dominated",
    group: "Minor pieces",
    title: "The trapped knight",
    level: 3,
    fen: "8/5k2/8/n7/8/1P1K4/6B1/8 w - - 0 1",
    side: "white",
    goal: "win",
    idea: "A knight on the edge has few squares, and your king and bishop watch nearly all of them. Hit it with the pawn now.",
  },
  {
    id: "opposite",
    group: "Minor pieces",
    title: "Opposite-colored bishops",
    level: 3,
    fen: "8/4k3/8/b2PP3/4K3/3B4/8/8 b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 8,
    idea: "Two pawns down and still a draw. Keep your bishop aimed at the pawn on its own color: one push costs White a pawn, and the other leaves both of them stuck.",
  },
  {
    id: "knight-edge",
    group: "Minor pieces",
    title: "Knight against a rook pawn",
    level: 3,
    fen: "8/6K1/7P/8/8/5n2/8/k7 b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 8,
    idea: "A pawn on the edge is hard for a knight, but this one is not on the seventh rank yet. Keep circling it, and whenever the king comes for you there is a fork.",
  },
  {
    id: "knight-tempo",
    group: "Minor pieces",
    title: "A knight cannot lose a move",
    level: 3,
    fen: "K7/P2k4/8/8/8/8/8/2N5 b - - 0 1",
    side: "black",
    goal: "draw",
    hold: 6,
    idea: "Lock White’s king in by stepping between c7 and c8. Start on the square of the knight’s color, and the knight never gets there in time.",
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
  {
    id: "centurini",
    group: "Minor pieces",
    title: "Bishop against bishop",
    level: 4,
    fen: "2K5/1P6/2k5/8/7B/8/7b/8 w - - 0 1",
    side: "white",
    goal: "win",
    queen: true,
    idea: "Black’s bishop guards b8 from far away. Bring yours to that end of the diagonal and offer the trade, and it has to leave.",
  },
];
/** A lesson counts as learned once it was played without a slip. */
export const learned = (p?: Progress) => !!p && p.clean > 0;
/** The way through all of them: every first step before the first club lesson. */
export const path = [...lessons].sort((a, b) => a.level - b.level);
/** The kinds of endings, in the order the room shows them. */
export const kinds = [...new Set(lessons.map((l) => l.group))];
/** How many lessons of each kind there are on a level, and how many are learned. */
export const tally = (book: Book, level = 0) =>
  kinds.map((kind) => {
    const list = path.filter(
      (l) => l.group === kind && (!level || l.level === level),
    );
    return {
      kind,
      all: list.length,
      known: list.filter((l) => learned(book[l.id])).length,
    };
  });
/** The lesson to do next: one that is due again, or the first new one. */
export function upNext(
  book: Book,
  after = "",
  now = Date.now(),
  among: Lesson[] = path,
) {
  const from = among.findIndex((l) => l.id === after) + 1,
    order = [...among.slice(from), ...among.slice(0, from)].filter(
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
/** Whether the opponent, who is to move, cannot simply take the last of these. */
const lasts = (p: Chess, pieces: SquareSet) =>
  pieces.nonEmpty() &&
  (pieces.moreThanOne() ||
    !legal(p).some((m) => pieces.has(parseSquare(m.slice(2, 4))!)));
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
  // What is left is one of the basic mates, and the piece that decides it was
  // not just put where it can be taken.
  if (p.turn !== l.side) {
    const queens = mine.intersect(p.board.queen);
    if (
      foe.size() === 1 &&
      lasts(p, queens.union(mine.intersect(p.board.rook)))
    )
      return "done";
    if (l.queen && lasts(p, queens)) return "done";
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
/** The next move of a study's main line, while the game has kept to it. */
export const scripted = (l: Lesson, moves: string[]) =>
  l.line && moves.every((m, i) => m === l.line![i])
    ? l.line[moves.length]
    : undefined;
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
/**
 * The score from which a position counts as won. In 1,092 moves of these
 * lessons, searched as the app does and compared with the tablebase, a won one
 * never had less than 229, a drawn one stayed between -100 and 45, and a lost
 * one never had more than -243.
 */
const SURE = 150;
/** Without the tablebase, Stockfish's score stands in for the exact result. */
export const verdictOf = (l: Line): Verdict =>
  l.mate !== undefined
    ? l.mate > 0
      ? "win"
      : "loss"
    : (l.cp || 0) >= SURE
      ? "win"
      : (l.cp || 0) <= -SURE
        ? "loss"
        : "draw";
const rank = { loss: 0, unknown: 1, draw: 1, win: 2 };
/** A move judged by search keeps the goal unless a clearly better one existed. */
export const holds = (l: Lesson, bestLine: Line, played: Line) => {
  const top = verdictOf(bestLine),
    got = verdictOf(played);
  return rank[got] >= rank[top] || keeps(l, got);
};
