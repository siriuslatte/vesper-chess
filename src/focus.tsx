// "Work on this" on Home: the problem that costs the student the most points,
// with the positions it comes from and training for it.
import { useState } from "react";
import { Icon, type Theme as Skin } from "./art";
import { Ring } from "./bits";
import { Diagram } from "./board";
import { Guide } from "./coach";
import type { Slip } from "./mistakes";
import { Portrait } from "./portraits";
import type { Advice, Target } from "./progress";
import { rivals } from "./rivals";
import { RoomIcon } from "./rooms";
import {
  examples,
  practice,
  training,
  type Case,
  type Kind,
  type Weakness,
} from "./weakness";
import { replay } from "./game";
import "./focus.css";
type Shot = Pick<Case, "id" | "game" | "i" | "p" | "white" | "last" | "marks">;
/** The position a mistake was made in, for when no problem stands out. */
function shotOf(s: Slip): Shot {
  return {
    id: s.id,
    game: s.study,
    i: s.i,
    p: replay(s).p,
    white: s.white,
    last: s.moves.at(-1),
    marks: [],
  };
}
/** Where to go on when nothing stands out. */
const rooms = [
  ["endgames", "Train endgames"],
  ["openings", "Train openings"],
  ["bots", "Play a bot"],
] as const;
/** The mistakes an advice is about. */
const fits = (tip: Advice) => (s: Slip) =>
  tip.phase
    ? s.row.phase === tip.phase
    : "mode" in tip.go && tip.go.mode === "mistakes";
/** How often it happened, one column for each game. */
function Counts({ counts }: { counts: number[] }) {
  const most = Math.max(2, ...counts);
  return (
    <div className="focus-counts" aria-hidden>
      {counts.map((n, i) => (
        <i
          key={i}
          className={n ? "hit" : ""}
          style={{ height: n ? 22 + (78 * n) / most + "%" : undefined }}
        />
      ))}
    </div>
  );
}
function Rate({ w }: { w: Weakness }) {
  const games = w.counts.length,
    few = games < 5;
  return (
    <div className="focus-rate">
      <span>
        <b>{few ? w.cases.length : (w.cases.length / games).toFixed(1)}</b>
        <small>{few ? "in " + games + " games" : "per game"}</small>
        {w.trend && (
          <em className={w.trend}>
            <Icon name="arrow" size={13} />
            {w.trend === "better" ? "Better" : "Worse"}
          </em>
        )}
      </span>
      <Counts counts={w.counts} />
    </div>
  );
}
export function Focus({
  skin,
  problems,
  tip,
  slips,
  themes,
  go,
  open,
}: {
  skin: Skin;
  /** What costs the most points, the worst first. */
  problems: Weakness[];
  /** What to do when no problem can be named. */
  tip: Advice;
  slips: Slip[];
  /** Puzzles solved and missed for each theme. */
  themes: Record<string, [number, number]>;
  go: (to: Target) => void;
  /** Opens a game after one of its half-moves. */
  open: (game: string, ply: number) => void;
}) {
  const top = problems.slice(0, 3),
    [kind, choose] = useState<Kind>();
  const w = top.find((x) => x.kind === kind) || top[0],
    shots: Shot[] = w
      ? examples(w)
      : slips.filter(fits(tip)).slice(0, 3).map(shotOf),
    more = w && training(w),
    theme = tip.go.room === "puzzles" && "theme" in tip.go && tip.go.theme,
    [solved, missed] = (!w && theme && themes[theme]) || [0, 0];
  return (
    <div className="card focus">
      <div className="home-head">
        <h2>Work on this</h2>
        {w && top.length > 1 && (
          <div className="focus-other">
            {top
              .filter((x) => x !== w)
              // By place, so that the focus stays when the two swap.
              .map((x, i) => (
                <button key={i} onClick={() => choose(x.kind)}>
                  {x.name}
                </button>
              ))}
          </div>
        )}
      </div>
      <h3>{w ? w.name : tip.title}</h3>
      <div className="focus-body" key={w?.kind}>
        {shots.map((c) => {
          const slip = slips.find((s) => s.id === c.id),
            foe = slip?.title.replace(/^Against /, "");
          return (
            <button
              key={c.id}
              className="focus-case"
              aria-label={[slip?.played, foe].filter(Boolean).join(" against ")}
              onClick={() => open(c.game, c.i)}
            >
              <Diagram
                p={c.p}
                theme={skin}
                flip={!c.white}
                last={c.last}
                marks={c.marks}
              />
              <span>
                <b>{slip?.played}</b> {foe}
              </span>
            </button>
          );
        })}
        {!w &&
          (tip.go.room === "bots" ? (
            <div className="focus-bots">
              {rivals.slice(0, 4).map((b) => (
                <Portrait key={b.id} b={b} />
              ))}
            </div>
          ) : (
            <>
              <Guide mood={shots.length || missed ? "calm" : "happy"} />
              {solved + missed > 0 ? (
                <Ring done={solved} goal={solved + missed} />
              ) : (
                !shots.length &&
                rooms.map(([room, name]) => (
                  <button
                    key={room}
                    className="focus-room"
                    onClick={() => go({ room })}
                  >
                    <RoomIcon name={room} />
                    {name}
                  </button>
                ))
              )}
            </>
          ))}
        {w && <Rate w={w} />}
      </div>
      <div className="focus-do">
        <button
          className="primary"
          onClick={() => go(w ? practice(w) : tip.go)}
        >
          {w ? "Practice these " + w.cases.length : tip.cta}
          <Icon name="arrow" />
        </button>
        {more && (
          <button className="outline" onClick={() => go(more.go)}>
            <RoomIcon name={more.icon} />
            {more.name}
          </button>
        )}
      </div>
    </div>
  );
}
