// Opening courses. What the coach says in them stands in assets/courses.json:
// the idea, three plans, what the other side wants, and a note for each key
// move in two voices. "you" speaks to a student who plays the side of the
// course, "book" names the sides by their colors.
import written from "../assets/courses.json";
import type { Plan } from "./plans";
export type Voices = { you: string; book: string };
export type Course = {
  id: string;
  name: string;
  side: "white" | "black";
  level: "Easy" | "Medium" | "Hard";
  /** Moves every line of the course starts with. */
  root: string;
  /** Opening names that belong to the course. */
  match: string[];
  idea: string;
  plans: Plan[];
  /** What the other side is after. */
  watch: { text: string; when?: string };
  /** Reasons for key moves, by the moves played so far. */
  notes: Record<string, Voices>;
};
type Texts = Pick<Course, "idea" | "plans" | "watch" | "notes">;
const texts = written.courses as unknown as Record<string, Texts>;
/** The first moves of nearly every game, whatever opening comes of them. */
export const firsts = written.firsts as unknown as Record<string, string>;
const course = (
  id: string,
  name: string,
  side: Course["side"],
  level: Course["level"],
  root: string,
  match: string[],
): Course => ({ id, name, side, level, root, match, ...texts[id] });
export const courses: Course[] = [
  course("italian", "Italian Game", "white", "Easy", "e4 e5 Nf3 Nc6 Bc4", [
    "Italian Game",
  ]),
  course("ruy", "Ruy Lopez", "white", "Medium", "e4 e5 Nf3 Nc6 Bb5", [
    "Ruy Lopez",
  ]),
  course("scotch", "Scotch Game", "white", "Easy", "e4 e5 Nf3 Nc6 d4", [
    "Scotch Game",
  ]),
  course("vienna", "Vienna Game", "white", "Easy", "e4 e5 Nc3", [
    "Vienna Game",
    "Vienna Gambit",
  ]),
  course("kings-gambit", "King's Gambit", "white", "Hard", "e4 e5 f4", [
    "King's Gambit",
    "King's Gambit Accepted",
    "King's Gambit Declined",
  ]),
  course("open-sicilian", "Open Sicilian", "white", "Hard", "e4 c5 Nf3", [
    "Sicilian Defense",
  ]),
  course("alapin", "Alapin against the Sicilian", "white", "Easy", "e4 c5 c3", [
    "Sicilian Defense: Alapin",
    "Sicilian Defense",
  ]),
  course(
    "french-white",
    "Against the French",
    "white",
    "Medium",
    "e4 e6 d4 d5",
    ["French Defense"],
  ),
  course(
    "caro-white",
    "Against the Caro-Kann",
    "white",
    "Medium",
    "e4 c6 d4 d5",
    ["Caro-Kann Defense"],
  ),
  course("queens-gambit", "Queen's Gambit", "white", "Medium", "d4 d5 c4", [
    "Queen's Gambit Declined",
    "Queen's Gambit Accepted",
    "Queen's Gambit",
    "Slav Defense",
    "Semi-Slav Defense",
    "Tarrasch Defense",
  ]),
  course("london", "London System", "white", "Easy", "d4", [
    "Queen's Pawn Game: London System",
    "Indian Defense: London System",
    "London System",
    "Queen's Pawn Game: Accelerated London System",
  ]),
  course("catalan", "Catalan Opening", "white", "Hard", "d4 Nf6 c4 e6 g3", [
    "Catalan Opening",
  ]),
  course("english", "English Opening", "white", "Medium", "c4", [
    "English Opening",
  ]),
  course(
    "najdorf",
    "Sicilian Najdorf",
    "black",
    "Hard",
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6",
    ["Sicilian Defense: Najdorf"],
  ),
  course(
    "dragon",
    "Sicilian Dragon",
    "black",
    "Hard",
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6",
    ["Sicilian Defense: Dragon"],
  ),
  course("french", "French Defense", "black", "Medium", "e4 e6", [
    "French Defense",
  ]),
  course("caro", "Caro-Kann Defense", "black", "Easy", "e4 c6", [
    "Caro-Kann Defense",
  ]),
  course("scandinavian", "Scandinavian Defense", "black", "Easy", "e4 d5", [
    "Scandinavian Defense",
  ]),
  course("petrov", "Petrov's Defense", "black", "Medium", "e4 e5 Nf3 Nf6", [
    "Petrov's Defense",
    "Russian Game",
  ]),
  course("pirc", "Pirc Defense", "black", "Medium", "e4 d6 d4 Nf6", [
    "Pirc Defense",
  ]),
  course(
    "kings-indian",
    "King's Indian Defense",
    "black",
    "Hard",
    "d4 Nf6 c4 g6",
    ["King's Indian Defense"],
  ),
  course(
    "nimzo",
    "Nimzo-Indian Defense",
    "black",
    "Medium",
    "d4 Nf6 c4 e6 Nc3 Bb4",
    ["Nimzo-Indian Defense"],
  ),
  course("qgd", "Queen's Gambit Declined", "black", "Easy", "d4 d5 c4 e6", [
    "Queen's Gambit Declined",
  ]),
  course("slav", "Slav Defense", "black", "Medium", "d4 d5 c4 c6", [
    "Slav Defense",
    "Semi-Slav Defense",
  ]),
  course(
    "grunfeld",
    "Grünfeld Defense",
    "black",
    "Hard",
    "d4 Nf6 c4 g6 Nc3 d5",
    ["Grünfeld Defense"],
  ),
  course("dutch", "Dutch Defense", "black", "Medium", "d4 f5", [
    "Dutch Defense",
  ]),
];
