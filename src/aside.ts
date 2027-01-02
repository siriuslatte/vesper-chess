// The coach beside the student in a game against a bot. Before a move that
// would be a real blunder is played, he says what is wrong with it. He never
// says what to play instead. As in talk.ts, every word is checked on the
// board or follows the engine's line.
import type { Chess } from "chessops/chess";
import { makeSquare } from "chessops/util";
import { exchange, loose, worth } from "./explain";
import { play, sans } from "./game";
import { odds } from "./odds";
import { at } from "./sense";
import type { Line } from "./shared";
import { pick, seedOf } from "./voice";
import { gain, trick } from "./weakness";

/** Nodes for each of the two searches, a fraction of a second on most PCs. */
export const EFFORT = 80000;
/** He never keeps the student waiting longer than this, in milliseconds. */
export const PATIENCE = 1000;
/** Points a move has to give away before he says anything. */
const BLUNDER = 0.2;

/** The warning before a move that ends a won game in a draw, or nothing. */
export function thrown(
  reason: string,
  best: Line,
  rating: number,
  foe: string,
): string | undefined {
  if (odds(best, rating) < 0.5 + BLUNDER) return;
  return {
    Stalemate:
      "Careful, that’s stalemate: " +
      foe +
      " has no legal move left, and it’s a draw.",
    "Threefold repetition":
      "That’s the same position for the third time, and the game is a draw.",
    "Fifty-move draw":
      "That’s fifty moves without a capture or a pawn move, and it’s a draw.",
  }[reason];
}
/**
 * The warning before `move`, or nothing. `best` is the engine's line in the
 * position, `reply` the one after the move, from the other side.
 */
export function warning(
  p: Chess,
  move: string,
  best: Line,
  reply: Line,
  rating: number,
  foe: string,
): string | undefined {
  if (best.pv[0] === move) return;
  const had = odds(best, rating),
    has = 1 - odds(reply, rating);
  if (had - has < BLUNDER || !reply.pv.length) return;
  const q = p.clone();
  play(q, move);
  const me = p.turn,
    answer = reply.pv[0],
    target = at(answer, true),
    seed = seedOf(move + answer),
    say = (...list: string[]) => pick(list, seed);

  if (reply.mate !== undefined && reply.mate > 0)
    return reply.mate === 1
      ? say(
          "Careful, that lets " + foe + " mate you on the next move.",
          "Look at your king first: " + foe + " would have mate in one.",
        )
      : say(
          "Careful, " + foe + " can force mate after that.",
          "Your king doesn’t survive that one.",
        );

  const victim = q.board.get(target),
    costs = (gain(q, reply.pv) ?? 0) >= 2;
  if (costs && victim?.color === me && exchange(q, target) >= 2) {
    const role = victim.role,
      place = makeSquare(target);
    if (target === at(move, true)) {
      const took = p.board.getRole(target);
      if (!took)
        return say(
          "Look at " + place + " again, your " + role + " can be taken there.",
          "Your " + role + " isn’t safe on " + place + ".",
        );
      if (exchange(q, target) - worth[took] >= 2)
        return say(
          "That " +
            took +
            " is protected, and your " +
            role +
            " is worth more than it.",
          "Count that capture again, " +
            foe +
            " can take back on " +
            place +
            ".",
        );
    } else if (p.isCheck())
      return "After that your " + role + " on " + place + " can be taken.";
    else if (loose(p, me).some((x) => x.s === target))
      return say(
        "Your " +
          role +
          " on " +
          place +
          " is attacked, and this leaves it there.",
        "Before you play that, what about your " + role + " on " + place + "?",
      );
    else
      return say(
        "After that your " + role + " on " + place + " isn’t safe any more.",
        "That move leaves your " + role + " on " + place + " to be taken.",
      );
  }
  const tactic = costs && trick(q, reply.pv);
  if (tactic) {
    const name = {
      fork: "a fork",
      pin: "a pin",
      skewer: "a skewer",
      discovery: "a discovered attack",
    }[tactic.kind];
    return say(
      "That gives " + foe + " " + name + ".",
      "Look for " + name + ", " + foe + " has one after that.",
    );
  }
  if (sans(q, [answer])[0]?.includes("+"))
    return say(
      "That goes wrong, and it begins with a check from " + foe + ".",
      "Which checks does " + foe + " have after that?",
    );
  if (had >= 0.75 && has >= 0.35)
    return say(
      "You’re doing very well here, and that lets most of it go.",
      "That gives away most of your advantage, so look once more.",
    );
  return say(
    "That costs you a lot, so look for " + foe + "’s best answer first.",
    "I’d look at that again, " + foe + " has a strong answer.",
  );
}
