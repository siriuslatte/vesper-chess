// Who the student is, as they told the coach on the first day. It stays on
// this PC with everything else, and is part of a backup.
import type { Advice } from "./progress";
import { fresh } from "./tactics";
import type { Study } from "./store";
export const levels = [
  { id: "new", name: "I just learned the moves", rating: 600 },
  { id: "casual", name: "I play now and then", rating: 900 },
  { id: "regular", name: "I play a lot", rating: 1300 },
  { id: "club", name: "I play in a club", rating: 1700 },
] as const;
export type Level = (typeof levels)[number]["id"];
export const goals = [
  { id: "tactics", name: "Tactics", icon: "puzzles" },
  { id: "openings", name: "Openings", icon: "openings" },
  { id: "endgames", name: "Endgames", icon: "endgames" },
  { id: "games", name: "My own games", icon: "review" },
] as const;
export type Goal = (typeof goals)[number]["id"];
export type Student = { name?: string; level?: Level; goal?: Goal };
export const KEY = "student";
/** A name as the coach can say it, or nothing. */
export const nameIn = (text: string) =>
  text.replace(/\s+/g, " ").trim().slice(0, 24).trim();
export function readStudent(text: string | null): Student {
  try {
    const s = JSON.parse(text || "{}"),
      name = typeof s.name === "string" ? nameIn(s.name) : "";
    return {
      ...(name && { name }),
      ...(levels.some((l) => l.id === s.level) && { level: s.level }),
      ...(goals.some((g) => g.id === s.goal) && { goal: s.goal }),
    };
  } catch {
    return {};
  }
}
/**
 * Whether nobody has used this copy yet. Any game and anything saved, however
 * small, belongs to somebody who needs no introduction.
 */
export const unknown = (keys: string[], items: Pick<Study, "example">[]) =>
  keys.every((k) => k.startsWith("pc.")) && items.every((s) => s.example);
/** The level puzzles begin at, or nothing when some have been solved. */
export function firstPuzzles(
  saved: string | null,
  s: Student,
  rating?: number,
): string | undefined {
  const level = rating ?? levels.find((l) => l.id === s.level)?.rating;
  if (saved || !level) return;
  return JSON.stringify({
    ...fresh(),
    rating: Math.max(600, Math.min(2000, Math.round(level / 50) * 50)),
  });
}
/** What Home offers to somebody without reviewed games. */
export function wish({ goal }: Student): Advice | undefined {
  if (goal === "tactics")
    return {
      title: "You wanted tactics",
      text: "Start with a few puzzles. They get harder as you get better.",
      cta: "Solve puzzles",
      go: { room: "puzzles", mode: "rated" },
    };
  if (goal === "openings")
    return {
      title: "You wanted openings",
      text: "Pick one opening and learn why each move is played.",
      cta: "Choose an opening",
      go: { room: "openings" },
    };
  if (goal === "endgames")
    return {
      title: "You wanted endgames",
      text: "Start with the basic mates. You will need them often.",
      cta: "Play an endgame",
      go: { room: "endgames" },
    };
}
/** "Good morning, Arden", and "Still up, Arden?" */
export const greet = (hello: string, { name }: Student) =>
  name ? hello.replace(/(\?|)$/, ", " + name + "$1") : hello;
