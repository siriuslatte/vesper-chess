// The coach on one move: a few steps, each with a position on the board, and
// what he remembers of earlier games.
import type { ReactNode } from "react";
import type { Chess } from "chessops/chess";
import type { Theme } from "./art";
import { Diagram } from "./board";
import { Guide } from "./coach";
import { sans } from "./game";
import { Say } from "./kit";
import type { Memory } from "./memory";
import { Said, type Browse } from "./panels";
import type { Row } from "./review";
import type { Step } from "./steps";
import { because, type Talk } from "./talk";
import { moodOf, verdicts } from "./voice";
import type { Case } from "./weakness";
export function Coach({
  r,
  p,
  browse,
  story,
  lastBook,
  steps,
  at,
  go,
  point,
  playing,
  score,
  memory,
  engine,
  children,
}: {
  r: Row;
  /** The position before the move. */
  p: Chess;
  browse: Browse;
  story: Talk;
  lastBook: boolean;
  /** What there is to go through, or nothing for a move that needs no more. */
  steps: Step[];
  at: number;
  go: (n: number) => void;
  /** Shows a move of a step on the board. */
  point: Browse;
  playing?: { moves: string[]; step: number };
  /** The evaluation of what the board shows. */
  score: string;
  /** What the coach remembers of earlier games, told in the last step. */
  memory?: Memory;
  /** Opens what the engine found. */
  engine: () => void;
  children?: ReactNode;
}) {
  const step = steps[at],
    after = step?.id === "better",
    lesson = step?.id === "habit",
    // These two are about more than the move.
    wide = lesson || step?.id === "plan",
    [played] = sans(p, r.actual.pv),
    [best] = sans(p, r.best.pv);
  return (
    <Say
      who={
        <Guide
          mood={
            after || (lesson && memory?.good)
              ? "happy"
              : wide
                ? "calm"
                : moodOf(r.label)
          }
        />
      }
      badge={wide ? undefined : after ? "Best" : r.label}
      title={
        wide
          ? step.name
          : after
            ? best + " was stronger"
            : played +
              " " +
              (r.forced && r.label === "Best"
                ? "is forced"
                : lastBook
                  ? "is the last book move"
                  : verdicts[r.label])
      }
      score={wide ? undefined : score}
      deeper={engine}
      news={r.i + (step?.id || "")}
      least={4}
      foot={
        steps.length > 0 && (
          <div className="steps" role="tablist" aria-label="Steps">
            {steps.map((x, i) => (
              <button
                key={x.id}
                role="tab"
                aria-selected={i === at}
                onClick={() => go(i)}
              >
                {x.name}
              </button>
            ))}
          </div>
        )
      }
    >
      <p>
        {step ? (
          <>
            {lesson && memory && memory.text + " "}
            <Said
              text={after ? because(step.text) : step.text}
              browse={point}
              {...{ r, playing }}
            />
          </>
        ) : (
          <Said text={story.why} {...{ r, browse }} />
        )}
      </p>
      {!step && story.better && (
        <p>
          <Said text={story.better} {...{ r, browse }} />
        </p>
      )}
      {!step && story.tip && <p>{story.tip}</p>}
      {children}
    </Say>
  );
}
/** The times it happened before, as positions to go to. */
export const Before = ({
  list,
  theme,
  whom,
  visit,
}: {
  list: Case[];
  theme: Theme;
  /** The opponent of an earlier game. */
  whom: (game: string) => string;
  visit: (game: string, i: number) => void;
}) => (
  <div className="rest before">
    <div>
      {list.slice(0, 3).map((x) => (
        <button
          key={x.id}
          title="Open this game"
          onClick={() => visit(x.game, x.i)}
        >
          <Diagram
            p={x.p}
            theme={theme}
            flip={!x.white}
            last={x.last}
            marks={x.marks}
          />
          <b>{whom(x.game)}</b>
        </button>
      ))}
    </div>
  </div>
);
