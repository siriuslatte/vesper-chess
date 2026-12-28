// What an opponent says about a game that is over: where it turned, what that
// cost, and who had a chance before. It rests on what its own searches saw
// during the game and on the pieces that changed hands. Where neither says
// anything, it says nothing.
import { chance } from "./human";
import { given, viewMatch, type Match } from "./match";
import { written } from "./notation";
import { bag, calm, swapped, type Swap } from "./sense";
import type { Mood } from "./shared";
import { pick, seedOf } from "./voice";

type Color = "white" | "black";
/** A move after which its maker stood clearly worse than before. */
type Slip = {
  i: number;
  /** The opponent's own mistake, not the student's. */
  own: boolean;
  /** The chances of the side that erred, before and after. */
  from: number;
  to: number;
};
/** The mistakes both sides made, as far as the searches show them. */
export function slips(moods: Map<number, Mood>): Slip[] {
  const out: Slip[] = [];
  for (const [k, { top, picked }] of [...moods].sort((a, b) => a[0] - b[0])) {
    const before = moods.get(k - 2);
    if (before)
      out.push({
        i: k - 1,
        own: false,
        from: 1 - chance(before.picked),
        to: 1 - chance(top),
      });
    out.push({ i: k, own: true, from: chance(top), to: chance(picked) });
  }
  return out.filter((x) => x.from - x.to >= 0.15);
}
/**
 * What the side that did not err won by the mistake at `i`, counted when the
 * captures are over.
 */
function won(
  history: ReturnType<typeof viewMatch>["history"],
  i: number,
  side: Color,
): Swap | undefined {
  // Material that was already on its way counts from the last quiet moment.
  if (!history[i] || !calm(history[i])) return;
  for (let j = i + 2; j <= i + 7 && j < history.length; j++)
    if (calm(history[j])) return swapped(history[i], history[j], side);
}
const traded = ({ got, gave }: Swap) =>
  bag(got) + (gave.length ? " for " + bag(gave) : "");

export function recount(m: Match, moods: Map<number, Mood>): string {
  if (!m.end) return "";
  const { history, notation } = viewMatch(m),
    me: Color = m.side === "White" ? "black" : "white",
    you: Color = me === "white" ? "black" : "white",
    seed = seedOf(m.id),
    drawn = m.end.result === "1/2-1/2",
    lost = !drawn && (m.end.result === "1-0") === (m.side === "White"),
    first = given(m);
  const move = (i: number) => written(history[i], [notation[i]]),
    number = (ply: number) => history[ply].fullmoves;
  const seen = [...moods]
      .filter(([k]) => k >= first && k < history.length)
      .sort((a, b) => a[0] - b[0]),
    /** How it saw its own chances, turn by turn. */
    mine = seen.map(([k, x]) => ({ k, c: chance(x.top) })),
    last = mine.at(-1);
  const out: string[] = [];

  // The end itself, when the board said something else than the result. Only
  // what it saw a moment ago says how the last position was.
  const fresh = last && last.k >= m.moves.length - 2 ? last.c : undefined;
  if (fresh !== undefined && m.end.reason === "Resignation" && !lost) {
    if (fresh < 0.65)
      out.push(
        pick(
          [
            "I didn’t think it was over when you resigned.",
            "You resigned a little early. I saw nothing decided yet.",
          ],
          seed,
        ),
      );
  } else if (fresh !== undefined && m.end.reason === "Time out")
    if (lost ? fresh >= 0.6 : fresh <= 0.4)
      out.push(
        lost
          ? "On the board I was better. My clock wasn’t."
          : "On the board you were better. Only the clock went my way.",
      );

  // Where it turned: the largest mistake of the side that lost, from a
  // position that was not lost yet.
  const turn = slips(new Map(seen))
    .filter((x) => !drawn && x.own === lost && x.from >= 0.35 && x.to < 0.45)
    .sort((a, b) => b.from - b.to - (a.from - a.to))[0];
  if (turn) {
    const what = move(turn.i),
      prize = won(history, turn.i, turn.own ? you : me);
    out.push(
      turn.own
        ? pick(
            ["My mistake was " + what + ".", "I went wrong with " + what + "."],
            seed,
          )
        : pick(
            [
              "It turned on " + what + ".",
              "The move that hurt you was " + what + ".",
            ],
            seed,
          ),
    );
    if (prize && prize.net >= 2)
      out.push(
        turn.own
          ? "That gave you " + traded(prize) + "."
          : "I got " + traded(prize) + " out of it.",
      );
    else if (turn.from < 0.6) {
      if (turn.from >= 0.4) out.push("Until then it was about level.");
    } else
      out.push(
        turn.own
          ? "I was doing well until then."
          : "You were doing well until then.",
      );
  } else if (!drawn) {
    // Without a search to go by, the pieces still tell a part of it.
    const side = lost ? you : me;
    let from = -1,
      best: { i: number; swap: Swap } | undefined;
    for (const [j, p] of history.entries()) {
      if (j < first || !calm(p)) continue;
      if (from >= 0) {
        const swap = swapped(history[from], p, side);
        if (swap.net >= 2 && swap.net > (best?.swap.net ?? 0))
          // The trade is over with the move that leads here.
          best = { i: j - 1, swap };
      }
      from = j;
    }
    if (best)
      out.push(
        (lost ? "You won " : "I won ") +
          traded(best.swap) +
          " around move " +
          number(best.i) +
          ".",
      );
  }

  // A chance that came to nothing, for whoever did not win.
  const peak = (sign: 1 | -1) =>
    mine
      .filter((x) => !turn || x.k < turn.i - 2)
      .sort((a, b) => sign * (b.c - a.c))[0];
  const high = peak(1),
    low = peak(-1);
  if (drawn || lost)
    if (high && high.c >= 0.75)
      out.push("Around move " + number(high.k) + " I thought I was winning.");
  if (drawn || !lost)
    if (low && low.c <= 0.25)
      out.push("Around move " + number(low.k) + " I thought you were winning.");
  if (drawn && !out.length && mine.length >= 10)
    if (mine.every((x) => x.c > 0.3 && x.c < 0.7))
      out.push("Neither of us was ever really in trouble.");
  return out.slice(0, 4).join(" ");
}
