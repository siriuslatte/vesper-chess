// Games that review themselves while the student does something else, and
// the finished reviews nobody has looked at yet.
import { useEffect, useRef, useState } from "react";
import { model, type Report } from "./review";
import type { Config } from "./shared";
import type { Study } from "./store";
/** Games of the student that still need a review, the newest first. */
export const waiting = (items: Study[], skip?: Set<string>) =>
  items
    .filter(
      (s) =>
        (s.source || s.match) &&
        !s.example &&
        !s.archived &&
        !s.quiet &&
        !s.report?.complete &&
        !skip?.has(s.id),
    )
    .sort((a, b) => b.date - a.date);
/** Reviews that are ready and have not been opened, the newest first. */
export const unseen = (items: Study[]) =>
  items
    .filter((s) => s.fresh && !s.archived && s.report?.complete)
    .sort((a, b) => b.date - a.date);
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/**
 * Reviews waiting games one after the other, at low priority. A review on
 * screen always goes first: this one stops and takes the game up again later,
 * where the engine results it already has are kept.
 */
export function useReviews(x: {
  items: Study[];
  config: Config;
  on: boolean;
  /** True while a review on screen runs, or the student plays or solves. */
  busy: () => boolean;
  /** The game that is open in the review room, which reviews itself. */
  open: () => string | undefined;
  done: (s: Study, report: Report) => void;
}) {
  const [now, setNow] = useState<string>();
  const live = useRef(x),
    failed = useRef(new Set<string>()),
    running = useRef(false);
  live.current = x;
  const next = () => {
    const { items, on, open } = live.current,
      skip = new Set(failed.current),
      shown = open();
    if (shown) skip.add(shown);
    return on ? waiting(items, skip) : [];
  };
  async function work() {
    if (running.current) return;
    running.current = true;
    try {
      for (;;) {
        const [game] = next();
        if (!game) break;
        if (live.current.busy()) {
          await pause(1200);
          continue;
        }
        setNow(game.id);
        const config = live.current.config;
        try {
          const rows = await window.desk.reviewQuiet(game.pgn, config);
          const still = live.current.items.find((s) => s.id === game.id);
          if (still && still.pgn === game.pgn && !still.report?.complete)
            live.current.done(still, { rows, complete: true, model, config });
        } catch (e) {
          // Stopped for a review on screen: wait and try again. Anything
          // else is a game that cannot be reviewed, and it is left alone.
          if (String(e).includes("Canceled")) await pause(1200);
          else failed.current.add(game.id);
        }
        setNow(undefined);
      }
    } finally {
      running.current = false;
      setNow(undefined);
    }
  }
  // One that has begun makes way as soon as the student sits down to play. What
  // it has found so far is kept on the disk.
  useEffect(() => {
    if (!now) return;
    const timer = setInterval(() => {
      if (live.current.busy()) void window.desk.cancelQuiet();
    }, 1500);
    return () => clearInterval(timer);
  }, [now]);
  useEffect(() => {
    if (x.on) void work();
    else void window.desk.cancelQuiet();
  }, [x.items, x.on]);
  return { now, left: next().length };
}
