// Sounds of the board.
export type Sound =
  | "move"
  | "capture"
  | "castle"
  | "check"
  | "promote"
  | "end"
  | "right"
  | "wrong"
  | "low";
/** Plays a sound, unless they are off. */
export function sound(_kind: Sound) {}
