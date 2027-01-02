// The coach's story of a whole game: how the opening went, where it turned,
// what was left on the board, how it ended, and the one thing to work on.
import type { Chess } from "chessops/chess";
import type { Color } from "chessops/types";
import { level } from "./explain";
import type { Row } from "./review";
import { sans } from "./game";
import { written } from "./notation";
import { count } from "./sense";
import { plain, talk, type Scene } from "./talk";
import { cause, type Kind } from "./weakness";
export type Game = {
  rows: Row[];
  /** The position before each move, and the last one. */
  history: Chess[];
  /** The moves as written. */
  sans: string[];
  you?: Color;
  /** The first move the players made themselves, in a game taken up later. */
  from?: number;
  /** "1-0", "0-1", "1/2-1/2" or anything else. */
  result?: string;
  /** The opening family, "Italian Game". */
  opening?: string;
};
/** One thing to say about a game, and how much it matters. */
export type Part = { weight: number; text: string };
export type Recap = {
  title: string;
  parts: Part[];
  /** The move the title is about. */
  key?: Row;
};
const slip = /Mistake|Miss|Blunder/;
const better = (p: Chess, uci: string) => written(p, sans(p, [uci]));
const number = (p: Chess) => p.fullmoves + (p.turn === "white" ? "." : "...");
/** What went wrong most often, for the last word. */
const lessons: Partial<Record<Kind, [string, string]>> = {
  hung: ["left a piece hanging", "before every move, check what they can take"],
  trade: [
    "lost material in a trade",
    "count a capture to the end before you start it",
  ],
  mated: ["overlooked a mate", "look at their checks before anything else"],
  forked: ["ran into a fork", "look where their knights and queen can jump"],
  mate: [
    "let a mate go",
    "when their king looks tight, go through every check",
  ],
  free: [
    "left a free piece on the board",
    "ask after each of their moves what it left unguarded",
  ],
  fork: ["missed a fork", "look for one square that hits two things"],
  king: ["opened your own king", "leave the pawns in front of it alone"],
  opening: [
    "went wrong in the first ten moves",
    "develop first and ask what their move threatens",
  ],
  endgame: [
    "slipped in the endgame",
    "slow down there and count both sides’ moves",
  ],
};
const sentence = (s: string) =>
  s[0].toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? "" : ".");
/** What matters most, in the order it happened, in so many parts. */
export function tell(parts: Part[], most = 4) {
  const kept = [...parts].sort((a, b) => b.weight - a.weight).slice(0, most);
  return parts
    .filter((x) => kept.includes(x))
    .map((x) => sentence(x.text))
    .join(" ");
}
/**
 * The move that decided a game with a winner: the worst one of the loser since
 * the winner last had to worry. A slip the winner got away with decided nothing.
 */
function decisive({ result }: Game, rows: Row[]) {
  if (result !== "1-0" && result !== "0-1") return;
  const white = result === "1-0",
    chance = (r: Row) => (r.white === white ? r.a : 1 - r.a);
  const from = rows.findLastIndex((r) => chance(r) < 0.6);
  // The move after which the winner was no longer in danger counts as well.
  const late = rows.slice(from + 1).filter((r) => r.white !== white),
    worst = late.reduce((a, b) => (b.loss > a.loss ? b : a), late[0]);
  return worst && worst.loss > 0.05 ? worst : undefined;
}
export function recap(g: Game): Recap {
  const { rows, history, sans, you } = g,
    done = rows.filter((r) => r && r.i >= (g.from ?? 0));
  const said = (r: Row) => number(history[r.i]) + " " + sans[r.i],
    scene = (r: Row): Scene => ({
      p: history[r.i],
      r,
      prev: sans[r.i - 1],
      you,
      rows,
      history,
    });
  const most = (list: Row[]) =>
    list.reduce((a, b) => (b.loss > a.loss ? b : a), list[0]);
  function mine(r: Row) {
    return r.white === (you === "white");
  }
  const star = done.find((r) => r.label === "Brilliant" && (!you || mine(r))),
    decided = decisive(g, done),
    worst = decided ?? most(done),
    // Whoever won without it, on time or by a gift, did not win by that move.
    swing = !decided && /^(1-0|0-1)$/.test(g.result ?? "");
  if (!worst || (worst.loss <= 0.05 && !star))
    return {
      title: "A steady game",
      parts: [
        {
          weight: 1,
          text: "No serious mistakes from either side. Games like this are decided by small things, so look at the moments where you had a choice.",
        },
      ],
    };
  /** A game with a brilliant move may be without any bad one. */
  const turned = worst.loss > 0.05;
  const { point } = talk(scene(worst));
  /** The same thing in other words, by the length of the game. */
  const vary = (options: string[]) => options[sans.length % options.length];
  const who = (r: Row) =>
    you === undefined
      ? r.white
        ? "White"
        : "Black"
      : mine(r)
        ? "you"
        : "they";
  const reason = point ? plain(point).replace(/\.$/, "") : "",
    // The title names the move already, unless it is about a brilliant one.
    lead = star
      ? swing
        ? "the biggest swing came with " + said(worst)
        : vary([
            "the game turned when " + who(worst) + " played " + said(worst),
            "then came " + said(worst) + ", and that’s where it turned",
            "the moment that decided it was " + said(worst),
          ])
      : swing || you === undefined
        ? ""
        : mine(worst)
          ? vary([
              "here the game slipped away from you",
              "up to here you were in the game",
              "this is the move to look at again",
            ])
          : vary([
              "here they let you in",
              "up to here it was still a fight",
              "this is where they went wrong",
            ]),
    turn = reason
      ? !lead
        ? reason
        : lead + ". " + sentence(reason).slice(0, -1)
      : (lead || "no other move changed the game as much") +
        // Without a reason worth telling, the better move says more.
        (worst.best.pv[0]
          ? ". " + better(history[worst.i], worst.best.pv[0]) + " was the move"
          : "");
  // Without a student there is no side to take.
  if (you === undefined)
    return {
      title: star
        ? "Best moment: " + said(star)
        : "Turning point: " + said(worst),
      key: star || worst,
      parts: [
        ...(star
          ? [
              {
                weight: 2,
                text: plain(talk(scene(star)).why).split(/(?<=[a-z]\.) /)[0],
              },
            ]
          : []),
        ...(turned ? [{ weight: 1, text: turn }] : []),
      ],
    };
  /** The student's chances after a move. */
  const mineAt = (r: Row) => (mine(r) ? r.a : 1 - r.a),
    own = done.filter(mine),
    errors = own.filter((r) => slip.test(r.label)),
    theirs = done.filter((r) => !mine(r) && /Mistake|Blunder/.test(r.label));
  const out: Part[] = [],
    add = (weight: number, text: string) => out.push({ weight, text });
  // The opening.
  const early = done.filter((r) => r.phase === "Opening"),
    first = early.at(-1);
  if (first && early.length >= 12) {
    const l = level(mineAt(first)),
      name = g.opening ? "the " + g.opening : "the opening";
    add(
      l === 2 ? 2 : 3,
      l >= 4
        ? "you were winning by the end of " + name
        : l === 3
          ? "you came out of " + name + " with the better game"
          : l === 2
            ? "you came out of " + name + " on even terms"
            : "you had trouble in " +
              name +
              " and came out of it " +
              (l ? "worse" : "losing"),
    );
  }
  if (star)
    add(
      9.5,
      "your " +
        said(star) +
        " was brilliant, and that’s the move to remember from this game",
    );
  if (turned) add(9, turn);
  // What was given and what was taken.
  const punished = theirs.filter((r) => rows[r.i + 1]?.loss <= 0.02).length;
  if (theirs.length >= 2)
    add(
      4,
      "they gave you " +
        count(theirs.length) +
        " real chances and you took " +
        (punished === theirs.length
          ? "all of them"
          : punished
            ? count(punished)
            : "none of them"),
    );
  // The end.
  const won = g.result === (you === "white" ? "1-0" : "0-1"),
    lost = g.result === (you === "white" ? "0-1" : "1-0"),
    peak = done.reduce((a, b) => (mineAt(b) > mineAt(a) ? b : a), done[0]),
    low = done.reduce((a, b) => (mineAt(b) < mineAt(a) ? b : a), done[0]);
  if (lost && level(mineAt(peak)) === 4)
    add(
      6,
      "you were winning after " +
        said(peak) +
        ", so the game was there to be won",
    );
  else if (won && level(mineAt(low)) === 0)
    add(
      5,
      "you were losing after " +
        said(low) +
        " and still turned it around, which says something about your fight",
    );
  else if (g.result === "1/2-1/2" && level(mineAt(peak)) === 4)
    add(
      6,
      "you had a winning position after " +
        said(peak) +
        ", so half a point got away",
    );
  // The one thing to take along.
  const kinds = new Map<Kind, number>();
  for (const r of errors) {
    const k = cause(history[r.i], r)?.kind;
    if (k && lessons[k]) kinds.set(k, (kinds.get(k) || 0) + 1);
  }
  // "In the opening" says where it went wrong. What went wrong says more.
  const vague = (k: Kind) => +(k === "opening" || k === "endgame"),
    [top] = [...kinds].sort((a, b) => vague(a[0]) - vague(b[0]) || b[1] - a[1]);
  if (top) {
    const [what, how] = lessons[top[0]]!,
      n = top[1];
    add(
      8,
      (n > 1
        ? "you " + what + " " + (n === 2 ? "twice" : count(n) + " times")
        : errors.length > 1
          ? "one thing to take along: you " + what
          : "your only real slip: you " + what) +
        ". Next game, " +
        how,
    );
  } else if (!errors.length)
    add(8, "you made no real mistake yourself, and that’s how games are won");
  return {
    title: star
      ? "Best moment: " + said(star)
      : (swing ? "Biggest swing: " : "Turning point: ") + said(worst),
    key: star || worst,
    parts: out,
  };
}
