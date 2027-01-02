// Board vision: the exercises to choose from, and what the student has reached.
import { useRef, useState, type ReactNode } from "react";
import { Board as Grid } from "chessops/board";
import { parseBoardFen } from "chessops/fen";
import type { Theme as Skin } from "./art";
import { Spark } from "./chart";
import { Guide } from "./coach";
import { Choice, Go, Row, Rows, Say, Stage, useKeys } from "./kit";
import { note } from "./progress";
import { Field, Halves, HeatMap } from "./vision-board";
import type { RoundProps } from "./vision-bits";
import { Follow } from "./vision-follow";
import { Timed } from "./vision-timed";
import {
  drills,
  readSight,
  scored,
  slowest,
  timed,
  type Drill,
  type Look,
  type Sight,
} from "./vision";
import "./vision.css";
const names: Record<Drill, string> = {
  squares: "Find the square",
  colors: "Light or dark",
  knight: "Knight routes",
  follow: "Follow the game",
};
/** What the coach says before it begins. */
const calls: Record<Drill, string> = {
  squares: "I name a square, you tap it. You have a minute.",
  colors: "I name a square, you tell me its color. You have a minute.",
  knight: "Take the knight to the flag, the shortest way. You have a minute.",
  follow: "I call the moves, you follow them without the pieces.",
};
const looks: readonly (readonly [Look, string])[] = [
  ["white", "White"],
  ["random", "Random"],
  ["black", "Black"],
];
export function Vision({ skin, leave }: { skin: Skin; leave: () => void }) {
  const [sight, setSight] = useState(() =>
      readSight(localStorage.getItem("vision")),
    ),
    [drill, choose] = useState<Drill>("squares"),
    [round, setRound] = useState<{ n: number; flip: boolean }>();
  const kept = useRef(sight);
  function keep(next: Sight) {
    kept.current = next;
    setSight(next);
    try {
      localStorage.setItem("vision", JSON.stringify(next));
    } catch {}
  }
  const go = () =>
      setRound({
        n: (round?.n || 0) + 1,
        flip:
          sight.look === "random"
            ? Math.random() < 0.5
            : sight.look === "black",
      }),
    stop = () => setRound(undefined);
  const list = (
    <Rows tall={!round} label="Exercises">
      {drills.map((d) => (
        <Row
          key={d}
          data-drill={d}
          on={d === drill}
          lead={sight.best[d] || ""}
          title={sight.best[d] ? "Best " + sight.best[d] : undefined}
          note={!round && <Spark values={sight.recent[d] || []} />}
          press={() => {
            choose(d);
            stop();
          }}
        >
          {names[d]}
        </Row>
      ))}
    </Rows>
  );
  if (round) {
    const props: RoundProps = {
      ...{ sight, skin, list },
      flip: round.flip,
      finish: (score) => {
        keep(scored(kept.current, drill, score));
        note("drills");
      },
      leave: stop,
      again: go,
    };
    return drill === "follow" ? (
      <Follow
        key={round.n}
        {...props}
        reached={(level) => keep({ ...kept.current, level })}
      />
    ) : (
      <Timed
        key={round.n}
        {...props}
        drill={drill}
        found={(square, ms) => keep(timed(kept.current, square, ms))}
      />
    );
  }
  return (
    <Lobby {...{ sight, skin, drill, list, leave, go }}>
      <Choice
        label="Seen from"
        name="Side"
        value={sight.look}
        options={looks}
        choose={(look) => keep({ ...sight, look })}
      />
    </Lobby>
  );
}
/** Where an exercise is chosen. The board shows what it will be like. */
function Lobby({
  sight,
  skin,
  drill,
  list,
  leave,
  go,
  children,
}: {
  sight: Sight;
  skin: Skin;
  drill: Drill;
  list: ReactNode;
  leave: () => void;
  go: () => void;
  children: ReactNode;
}) {
  const slow = slowest(sight, 7).map((s) => s.square),
    fresh = drill === "squares" && !slow.length,
    flip = sight.look === "black";
  useKeys({ Escape: leave });
  return (
    <Stage
      name="drill vision"
      field={
        <button
          className="vision-start"
          aria-label="Start"
          data-sample={drill}
          tabIndex={-1}
          onClick={go}
        >
          {drill === "squares" ? (
            <HeatMap {...{ sight, flip }} times={slow} />
          ) : drill === "colors" ? (
            <Halves />
          ) : drill === "knight" ? (
            // Each picture is a board of its own, so none of them is a move.
            <Field
              key="knight"
              {...{ skin, flip }}
              grid={Grid.empty()}
              walker={{ square: flip ? "g8" : "b1", k: flip ? "n" : "N" }}
              route={flip ? ["g8", "f6", "d5", "c3"] : ["b1", "c3", "e4", "f6"]}
              goal={flip ? "c3" : "f6"}
            />
          ) : (
            <Field key="follow" {...{ skin, flip }} grid={middlegame} />
          )}
        </button>
      }
    >
      {children}
      <Say who={<Guide mood={fresh ? "happy" : "calm"} />} title="Board vision">
        {fresh
          ? "Learn the names of the squares first. The rest gets easier."
          : calls[drill] +
            (drill === "squares"
              ? " You look longest for " + slow[0] + "."
              : "")}
      </Say>
      {list}
      <div className="acts">
        <button title="Back to the puzzles" onClick={leave}>
          Puzzles
        </button>
        <Go eager press={go}>
          {fresh ? "Learn them" : "Start"}
        </Go>
      </div>
    </Stage>
  );
}
const middlegame = parseBoardFen(
  "r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1",
).unwrap();
