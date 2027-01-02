// The boards of the drills: one to click squares on, two halves for light and
// dark, and the map of the squares that take long.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Board as Grid } from "chessops/board";
import type { Chess } from "chessops/chess";
import { parseSquare } from "chessops/util";
import { Piece, type Theme as Skin } from "./art";
import { Board } from "./board";
import { sq } from "./game";
import { heat, isLight, type Sight } from "./vision";
/** What the color of a square says. */
export type Mark = "good" | "bad" | "here";
type FieldProps = {
  grid: Grid;
  skin: Skin;
  flip: boolean;
  /** Given while squares can be chosen. */
  choose?: (square: string) => void;
  /** An answer is due, so the keys belong to the board. */
  due?: boolean;
  marks?: Record<string, Mark>;
  /** The square with the flag. */
  goal?: string;
  /** A piece that walks from square to square. */
  walker?: { square: string; k: string };
  /** Squares a line runs through. */
  route?: string[];
  /** Hides the names of files and ranks. */
  plain?: boolean;
  /** Hides the pieces. */
  blind?: boolean;
  pos?: Chess;
  last?: string;
  arrows?: string[];
};
/** Column and row of a square on the screen. */
const spot = (square: string, flip: boolean) => {
  const n = parseSquare(square)!;
  return flip ? [7 - (n % 8), n >> 3] : [n % 8, 7 - (n >> 3)];
};
const steps: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};
export function Field({
  grid,
  skin,
  flip,
  choose,
  due,
  marks = {},
  goal,
  walker,
  route = [],
  plain,
  blind,
  pos,
  last,
  arrows,
}: FieldProps) {
  // The arrow keys move a frame over the board, Enter takes its square.
  const [frame, move] = useState<string>();
  const root = useRef<HTMLDivElement>(null),
    clicked = useRef({ square: "", at: 0 });
  useEffect(() => {
    if (due) root.current?.focus({ preventScroll: true });
  }, [due]);
  // Colors lie below the pieces, so they belong to the squares themselves.
  useLayoutEffect(() => {
    for (const { dataset } of root.current!.querySelectorAll<HTMLElement>(
      "[data-square]",
    )) {
      const mark = marks[dataset.square!];
      if (mark) dataset.mark = mark;
      else delete dataset.mark;
    }
  });
  /** The second half of a double click is not another answer. */
  function click(square: string) {
    const at = performance.now(),
      last = clicked.current;
    clicked.current = { square, at };
    if (square !== last.square || at - last.at > 300) choose?.(square);
  }
  const place = (square: string) => {
      const [x, y] = spot(square, flip);
      return { left: x * 12.5 + "%", top: y * 12.5 + "%" };
    },
    line = route.map((k) =>
      spot(k, flip)
        .map((x) => x + 0.5)
        .join(),
    );
  return (
    <div
      ref={root}
      className={
        "vision-field" + (plain ? " plain" : "") + (blind ? " blind" : "")
      }
      role="group"
      aria-label="Board"
      data-due={due || undefined}
      tabIndex={choose ? 0 : undefined}
      onBlur={() => move(undefined)}
      onPointerDown={() => move(undefined)}
      onKeyDown={(e) => {
        if (!choose || e.target !== e.currentTarget) return;
        const step = steps[e.key];
        if (step) {
          const n = frame ? parseSquare(frame)! : flip ? 36 : 28,
            side = flip ? -1 : 1,
            f = (n % 8) + step[0] * side,
            r = (n >> 3) + step[1] * side;
          if (f >= 0 && r >= 0 && f < 8 && r < 8) move(sq(f + 8 * r));
        } else if (frame && (e.key === "Enter" || e.key === " ")) {
          // A key that is held down is one answer.
          if (!e.repeat) choose(frame);
        } else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <Board
        grid={grid}
        theme={skin}
        flip={flip}
        {...{ pos, last, arrows }}
        edit={choose && ((n) => click(sq(n)))}
      />
      <div className="vision-layer" aria-hidden>
        {route.length > 1 && (
          <svg className="route" viewBox="0 0 8 8">
            {["line", "core"].map((name) => (
              <g key={name} className={name}>
                <polyline points={line.join(" ")} />
                {line.slice(1, -1).map((at) => (
                  <path key={at} d={"M" + at + "h0"} />
                ))}
              </g>
            ))}
          </svg>
        )}
        {goal && (
          <i className="goal" style={place(goal)}>
            <svg viewBox="0 0 24 24">
              <path d="M7 21V3.5" />
              <path d="M7 4.5c4-2.5 7 2 11.5-.3v8.6C14 15 11 10.5 7 13z" />
            </svg>
          </i>
        )}
        {walker && (
          <div className="walker" style={place(walker.square)}>
            <Piece k={walker.k} theme={skin} />
          </div>
        )}
        {frame && choose && <i className="frame" style={place(frame)} />}
      </div>
    </div>
  );
}
/**
 * Two fields in the place of the board. The right one lights up after an
 * answer, and the wrong one if it was taken.
 */
export const Halves = ({
  asked,
  missed,
  paint,
}: {
  /** The square that was answered a moment ago. */
  asked?: string;
  missed?: boolean;
  /** Given while there is something to answer. */
  paint?: (light: boolean) => void;
}) => (
  <div className="vision-halves">
    {[true, false].map((light) => {
      const Tag = paint ? "button" : "span",
        name = light ? "Light" : "Dark";
      return (
        <Tag
          key={name}
          className={light ? "light" : "dark"}
          data-mark={
            !asked
              ? undefined
              : isLight(asked) === light
                ? "good"
                : missed
                  ? "bad"
                  : undefined
          }
          onPointerDown={paint && (() => paint(light))}
          onClick={
            paint &&
            ((e) => {
              // A click without a pointer comes from the keyboard.
              if (!e.detail) paint(light);
            })
          }
        >
          <b>{name}</b>
        </Tag>
      );
    })}
  </div>
);
export const secs = (ms: number) => (ms / 1000).toFixed(1);
/** How a square compares with the usual one, from 0 for quick to 1 for slow. */
const heatOf = (x = 0.5) =>
  x > 0.77 ? "slowest" : x > 0.6 ? "slow" : x < 0.35 ? "quick" : undefined;
/**
 * Every square by its name: green where the student is quick, red where it
 * takes long, and as it is in between.
 */
export function HeatMap({
  sight,
  flip,
  times,
  sure,
}: {
  sight: Sight;
  flip: boolean;
  /** Squares with their seconds on them. */
  times: string[];
  /** One look at a square is all there is. */
  sure?: boolean;
}) {
  const hot = heat(sight);
  return (
    <div className="vision-map">
      {Array.from({ length: 64 }, (_, i) => {
        const k = sq(flip ? i ^ 7 : i ^ 56),
          [n, ms] = sight.squares[k] || [0, 0],
          known = n > 1 || (!!n && sure),
          shade = heatOf(hot[k]);
        return (
          <span
            key={k}
            className={isLight(k) ? "light" : "dark"}
            title={known ? k + " · " + secs(ms) + " s" : k}
            // Mostly one look at a square says less than several.
            data-heat={
              known ? shade : shade?.startsWith("slow") ? "slow" : undefined
            }
          >
            {k}
            {times.includes(k) && <b>{secs(ms)}</b>}
          </span>
        );
      })}
    </div>
  );
}
