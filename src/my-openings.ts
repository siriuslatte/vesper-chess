// What the openings room knows about the student: the openings they play, and
// every line they learned.
import type { Mine } from "./games";
import { ENOUGH, families, looks } from "./repertoire";
import {
  gaps,
  isDue,
  named,
  type Drill,
  type Named,
  type Progress,
  type Saved,
  type Side,
} from "./training";
export type Played = {
  family: string;
  games: number;
  /** Points in percent, once enough games stand behind it. */
  score?: number;
  /** The variation they reach most often. */
  usual: Named;
};
/** The student's openings with one side, the most frequent first. */
export function played(
  games: Mine[],
  side: Side,
  all: Named[],
  most = 6,
): Played[] {
  // Where known moves end does not matter here.
  const list = families(looks(games, side, new Set())).flatMap((f) => {
    const top = f.branches[0].list,
      // The deepest name that several of these games share, or the last one's.
      count = new Map<string, { o: Named; n: number }>();
    for (const { g } of top) {
      const o = named(all, g.sans);
      if (!o) continue;
      const k = o.sans.join(" ");
      count.set(k, { o, n: (count.get(k)?.n || 0) + 1 });
    }
    const [first] = [...count.values()].sort(
      (a, b) => b.n - a.n || a.o.sans.length - b.o.sans.length,
    );
    return first
      ? [
          {
            family: f.name,
            games: f.games,
            score: f.score,
            usual: first.o,
          },
        ]
      : [];
  });
  // One game is no habit, unless there is nothing else to show.
  const often = list.filter((x) => x.games >= 2);
  return (often.length ? often : list.slice(0, ENOUGH)).slice(0, most);
}
export type Line = {
  drill: Drill;
  progress: Progress;
  due: boolean;
  /** How far it sits, from 0 to 1. */
  share: number;
};
/** Every learned line of both sides, the one to review first on top. */
export const lines = (saved: Saved, now = Date.now()): Line[] =>
  Object.values(saved.extra)
    .flatMap((drill) => {
      const progress = saved.progress[drill.id];
      return progress
        ? [
            {
              drill,
              progress,
              due: isDue(progress, now),
              share: progress.box / (gaps.length - 1),
            },
          ]
        : [];
    })
    .sort((a, b) => a.progress.due - b.progress.due);
