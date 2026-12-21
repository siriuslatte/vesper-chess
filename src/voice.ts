// The coach's verdict on a move and the face that goes with it. What it says
// about the move is put together in explain.ts.
export const pick = <T>(list: T[], seed: number) => list[seed % list.length];
export function seedOf(text: string) {
  let n = 2166136261;
  for (const c of text) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0;
  return (n ^ (n >>> 15)) >>> 0;
}
/** "e4 is a book move", the line next to the icon. */
export const verdicts: Record<string, string> = {
  Brilliant: "is brilliant!",
  Great: "is a great find",
  Tricky: "is a tricky move",
  Book: "is a book move",
  Best: "is the best move",
  Excellent: "is excellent",
  Good: "is a good move",
  Inaccuracy: "is an inaccuracy",
  Mistake: "is a mistake",
  Miss: "is a missed chance",
  Blunder: "is a blunder",
};
export type Mood = "calm" | "happy" | "wow" | "oops";
export const moodOf = (label: string): Mood =>
  ["Brilliant", "Great", "Tricky"].includes(label)
    ? "wow"
    : ["Best", "Excellent"].includes(label)
      ? "happy"
      : ["Mistake", "Miss", "Blunder"].includes(label)
        ? "oops"
        : "calm";
