// The road to candidate master. Four things lead there, and each is a pawn on
// its way up the board. Between them stand stops that are close enough to reach
// soon.
import { learned, lessons } from "./endings";
import { usualRating } from "./mistakes";
import { form, loadBook, master, played, type Target } from "./progress";
import type { Study } from "./store";
import { read } from "./tactics";
export type Leg = {
  /** The stop behind and the one ahead. */
  from: number;
  to: number;
  /** How far along between the two, from 0 to 1. */
  part: number;
};
/** Where a number stands between two stops. The goal is the last one. */
export function legOf(value: number, goal: number, step: number): Leg {
  if (value >= goal) return { from: goal - step, to: goal, part: 1 };
  const from = Math.max(0, Math.floor(value / step) * step),
    to = Math.min(goal, from + step);
  return { from, to, part: Math.max(0, (value - from) / (to - from)) };
}
/** The distance between stops of each mark. */
export const steps = { rating: 100, endgames: 5, openings: 3 };
export type Mark = {
  id: "puzzles" | "rating" | "endgames" | "openings";
  name: string;
  /** Nothing as long as there are no games or puzzles to tell it from. */
  value?: number;
  goal: number;
  /** The way behind it, from 0 to 1. */
  part: number;
  /** The next stop. None at the goal, and none without a value. */
  next?: number;
};
/** Where the pawns start, on the second rank. The eighth is the goal. */
const START = { puzzles: 800, rating: 400, endgames: 0, openings: 0 };
export function marks(now: {
  puzzles?: number;
  rating?: number;
  /** The rating is the level of the reviewed games, for lack of a real one. */
  guessed?: boolean;
  endgames: number;
  openings: number;
}): Mark[] {
  const mark = (
    id: Mark["id"],
    name: string,
    value: number | undefined,
    goal: number,
    step: number,
  ): Mark => ({
    id,
    name,
    value,
    goal,
    part:
      value === undefined
        ? 0
        : Math.max(0, Math.min(1, (value - START[id]) / (goal - START[id]))),
    next:
      value === undefined || value >= goal
        ? undefined
        : legOf(value, goal, step).to,
  });
  return [
    mark(
      "rating",
      now.guessed ? "Game rating" : "Rating",
      now.rating,
      master.games,
      steps.rating,
    ),
    mark("puzzles", "Puzzles", now.puzzles, master.tactics, steps.rating),
    mark("endgames", "Endgames", now.endgames, master.endgames, steps.endgames),
    mark("openings", "Openings", now.openings, master.openings, steps.openings),
  ];
}
/** The marks from the games and from what is saved on this computer. */
export function standing(items: Study[], me: string) {
  const real = usualRating(items, me),
    rating = real ?? form(played(items, me)).rating,
    kept = read(localStorage.getItem("puzzles")),
    endgames = loadBook("endgames");
  let lines = {};
  try {
    lines = JSON.parse(localStorage.getItem("openings") || "{}").progress || {};
  } catch {}
  return marks({
    rating: rating && Math.round(rating / 10) * 10,
    guessed: !real && !!rating,
    puzzles: kept.played ? kept.rating : undefined,
    endgames: lessons.filter((l) => learned(endgames[l.id])).length,
    openings: Object.keys(lines).length,
  });
}
/** What has the longest way left. */
export const behind = (list: Mark[]) =>
  list.reduce((a, b) => (b.part < a.part ? b : a));
/** Where each of them is trained, and what the button for it says. */
export const training: Record<Mark["id"], { cta: string; go: Target }> = {
  rating: { cta: "Play a bot", go: { room: "bots" } },
  puzzles: { cta: "Solve puzzles", go: { room: "puzzles", mode: "rated" } },
  endgames: { cta: "Train endgames", go: { room: "endgames" } },
  openings: { cta: "Train openings", go: { room: "openings" } },
};
const nouns: Record<Mark["id"], [one: string, many: string]> = {
  rating: ["point", "points"],
  puzzles: ["point", "points"],
  endgames: ["endgame", "endgames"],
  openings: ["opening line", "opening lines"],
};
/** What the coach says about the road, and about one of its four parts. */
export function onTheRoad(list: Mark[], m = behind(list)) {
  const rating = list.find((m) => m.id === "rating")!,
    away = rating.goal - (rating.value ?? 0),
    all = list.every((m) => m.part === 1),
    left = (m.next ?? 0) - (m.value ?? 0);
  return {
    title: all
      ? "All the way up"
      : rating.value === undefined
        ? "The road to candidate master"
        : away > 0
          ? away + " points to candidate master"
          : "The rating of a candidate master",
    text:
      m.value === undefined
        ? m.id === "rating"
          ? "Play and review a few games, and I can tell you where you stand."
          : "Solve your first puzzles, and I can tell you where you stand."
        : m.next === undefined
          ? "Your " +
            m.name.toLowerCase() +
            (m.id === "rating" ? " is" : " are") +
            " where a candidate master has " +
            (m.id === "rating" ? "it." : "them.")
          : (m === behind(list)
              ? "Your " +
                m.name.toLowerCase() +
                (m.id === "rating" ? " has" : " have") +
                " the longest way left. "
              : "") +
            left +
            " more " +
            nouns[m.id][+(left !== 1)] +
            " to the next stop. The goal is " +
            m.goal +
            ".",
  };
}
