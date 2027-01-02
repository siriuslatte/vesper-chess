// Whether the student is in the middle of something that wants the whole
// processor and their whole mind, so that background reviews wait.
/** After this long without a key or a click nobody is at the board. */
export const AWAY = 5 * 60000;
export const occupied = (x: {
  room: string;
  /** Whether a game against a bot is going on, or an exercise on Home. */
  playing: boolean;
  /** The last key or click. */
  last: number;
  now?: number;
}) =>
  (x.now ?? Date.now()) - x.last < AWAY &&
  (x.room === "bots" || x.room === "home"
    ? x.playing
    : ["puzzles", "endgames", "openings"].includes(x.room));
