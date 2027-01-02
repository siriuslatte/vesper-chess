// The ways to train, as rows. Every exercise can show them, so the next one is
// a click away.
import { useState, type ReactNode } from "react";
import { Row, Rows } from "./kit";
import { readRuns } from "./rush";
import { readScan } from "./scan";
import { readSight } from "./vision";
const modes = [
  ["mistakes", "Your mistakes"],
  ["again", "Try again"],
  ["rush", "Puzzle rush"],
  ["hangs", "What hangs here?"],
  ["tactic", "Tactic or not?"],
  ["guess", "Guess the move"],
  ["vision", "Board vision"],
  ["theme", "By theme"],
] as const;
export type Mode = (typeof modes)[number][0];
type Notes = Partial<Record<Mode, ReactNode>>;
/** The best result in each exercise that counts points. */
function bests(): Notes {
  const saved = (key: string) => localStorage.getItem(key),
    best = (...list: (number | undefined)[]) => {
      const most = Math.max(0, ...list.map((n) => n || 0));
      return most ? "Best " + most : undefined;
    },
    scan = readScan(saved("scan")).best;
  return {
    rush: best(...readRuns(saved("rush")).map((r) => r.score)),
    hangs: best(scan.hangs),
    tactic: best(scan.tactic),
    vision: best(...Object.values(readSight(saved("vision")).best)),
  };
}
export type Ways = {
  /** The one that is on the board. */
  at?: Mode;
  /** What else is known: how many are left, or why there is none. */
  notes?: Notes;
  /** Those without anything to do right now. */
  off?: readonly Mode[];
  begin: (mode: Mode) => void;
};
export function Modes({ at, notes = {}, off = [], begin }: Ways) {
  const [known] = useState(bests);
  return (
    <Rows label="Ways to train">
      {modes.map(([id, name]) => (
        <Row
          key={id}
          on={id === at}
          note={notes[id] ?? known[id]}
          disabled={off.includes(id) && id !== at}
          press={() => begin(id)}
        >
          {name}
        </Row>
      ))}
    </Rows>
  );
}
