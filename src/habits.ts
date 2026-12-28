// What a student can do next time, for each kind of slip the board can name:
// a habit for the next game, in the words of a coach.
import type { Kind } from "./weakness";
const nth = ["", "first", "second", "third", "fourth", "fifth", "sixth"];
const which = (n: number) => "the " + (nth[n] || n + "th");
/** "That’s the second piece left hanging in this game." */
export const again: Partial<Record<Kind, (n: number) => string>> = {
  hung: (n) => which(n) + " piece left hanging",
  trade: (n) => which(n) + " trade that cost too much",
  free: (n) => which(n) + " free piece left on the board",
  forked: (n) => which(n) + " fork",
  mate: (n) => which(n) + " mate that got away",
  king: (n) => which(n) + " time a pawn move opened your king",
  opening: (n) => which(n) + " slip in the opening",
  endgame: (n) => which(n) + " slip in the endgame",
};
export const habits: Record<Kind, string[]> = {
  hung: [
    "Before you let go of a piece, look at every capture they have. It takes three seconds and saves whole games.",
    "When a piece moves, whatever it was guarding is left alone. Ask what that is before you move it.",
    "Pick your move, then sit on your hands and ask: what can they take now?",
    "At this point I’d slow down on purpose. Count the defenders of every piece you have, one by one, before each move.",
  ],
  trade: [
    "Count a capture to the end before you start it: who takes, who takes back, and what is left.",
    "In a row of captures, the side that starts with the cheaper piece usually comes out ahead.",
  ],
  mated: [
    "Look at their checks first, every single move. Most quick mates are one check you didn’t look at.",
    "When their queen comes near your king, stop everything and count the squares your king can still run to.",
  ],
  forked: [
    "Forks need two targets. When your king and a big piece stand one knight’s jump from the same square, someone will find it.",
    "Before each move, look for the one square from which they could hit two of your pieces. If there is one, keep it covered.",
  ],
  pinned: [
    "Don’t leave a piece on the same line as your king when their rook, bishop or queen can get there first.",
  ],
  skewered: [
    "Your king or queen in front of another piece on one line is an invitation. Step off the line early.",
  ],
  hit: [
    "When two of their pieces stand on one line, the front one can jump away with a threat. Always look at what stands behind.",
  ],
  mate: [
    "When their king has few squares, look at every check, even the silly ones. That’s how mates are found.",
    "Checks first, then captures, then threats. In that order, every time their king looks tight.",
  ],
  free: [
    "Before your own plans, ask what their last move left unguarded. Free pieces don’t announce themselves.",
    "Go over their pieces one by one and ask who guards each of them. The one with no answer is yours.",
  ],
  fork: [
    "Look for one square from which a knight or a queen hits two things. King plus anything is the best kind.",
    "Whenever two of their pieces have no guard, there’s probably one move that hits both. Go looking for it.",
  ],
  pin: [
    "A piece in front of the king or queen can’t run. When you see one, attack it again.",
  ],
  skewer: [
    "When their king and another piece share a line, a check may win the one behind.",
  ],
  discovery: [
    "If one of your pieces blocks another, ask what it could do with a free jump. That’s where the double attacks are.",
  ],
  king: [
    "The pawns in front of your king don’t move back. Push one only when you know exactly why.",
  ],
  endgame: [
    "In the endgame, slow down and ask two things: where do the kings want to be, and which pawn is going to run?",
    "With few pieces left, one move decides. Count for both sides before you go.",
    "Before you push a pawn here, look at the king first. It’s usually the piece with the most to do.",
  ],
  opening: [
    "In the first ten moves three questions do the work: is every piece coming out, is the center held, can I castle?",
    "If you don’t know the opening, move the piece that has done the least so far.",
    "Early on, look at their last move first. Most opening trouble is a threat that nobody noticed.",
  ],
  won: [
    "When you’re winning, the question changes. Not how do I win more, but what could still go wrong?",
  ],
};
