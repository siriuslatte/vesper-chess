// The boards of the vision exercises: one to click squares on, and the small
// map of the squares that take long.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Board as Grid } from "chessops/board";
import type { Chess } from "chessops/chess";
import { parseSquare } from "chessops/util";
import { Piece, type Theme as Skin } from "./art";
import { Board } from "./board";
import { sq } from "./game";
import { isLight } from "./vision";
/** What a square shows besides its piece. */
export type Mark = "good" | "bad" | "goal" | "here";
type FieldProps = {
  grid: Grid;
  skin: Skin;
  flip: boolean;
  /** Given while squares can be chosen. */
  choose?: (square: string) => void;
  /** An answer is due, so the keys belong to the board. */
  due?: boolean;
  marks?: Record<string, Mark>;
  /** Colors and small words on squares, for the result of a round. */
  tint?: Record<string, { color: string; text?: string }>;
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
  children?: ReactNode;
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
  tint = {},
  walker,
  route = [],
  plain,
  blind,
  pos,
  last,
  arrows,
  children,
}: FieldProps) {
  // The arrow keys move a frame over the board, Enter takes its square.
  const [frame, move] = useState<string>();
  const root = useRef<HTMLDivElement>(null),
    clicked = useRef({ square: "", at: 0 });
  useEffect(() => {
    if (due) root.current?.focus({ preventScroll: true });
  }, [due]);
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
  };
  return (
    <div
      ref={root}
      className={
        "vision-field" + (plain ? " plain" : "") + (blind ? " blind" : "")
      }
      role="group"
      aria-label="Board"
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
        {Object.entries(tint).map(([k, { color, text }]) => (
          <i
            key={k}
            className="tint"
            style={{ ...place(k), backgroundColor: color }}
          >
            <small>{k}</small>
            {text}
          </i>
        ))}
        {Object.entries(marks).map(([k, mark]) => (
          <i key={k + mark} className={mark} style={place(k)}>
            {mark === "goal" && (
              <svg viewBox="0 0 24 24">
                <path d="M7 21V3.500M7 4.500c4-2.500 7 2 11.500-.300v8.600C14 15 11 10.500 7 13z" />
              </svg>
            )}
          </i>
        ))}
        {route.length > 1 && (
          <svg className="route" viewBox="0 0 8 8">
            <polyline
              points={route
                .map((k) =>
                  spot(k, flip)
                    .map((x) => x + 0.5)
                    .join(),
                )
                .join(" ")}
            />
            {/* The knight and the flag stand on the two ends. */}
            {route.slice(1, -1).map((k) => {
              const [x, y] = spot(k, flip);
              return <circle key={k} cx={x + 0.5} cy={y + 0.5} r=".13" />;
            })}
          </svg>
        )}
        {walker && (
          <div className="walker" style={place(walker.square)}>
            <Piece k={walker.k} theme={skin} />
          </div>
        )}
        {frame && choose && <i className="frame" style={place(frame)} />}
        {children}
      </div>
    </div>
  );
}
const blend = (a: number[], b: number[], t: number) =>
  a.map((x, i) => Math.round(x + (b[i] - x) * t));
/** From quick to slow: green, amber, red. */
export function warmth(t: number, strength = 1) {
  const [quick, usual, slow] = [
      [104, 146, 84],
      [203, 163, 76],
      [193, 88, 72],
    ],
    c = t < 0.5 ? blend(quick, usual, t * 2) : blend(usual, slow, t * 2 - 1);
  return "rgb(" + c.join(" ") + " / " + strength + ")";
}
export const secs = (ms: number) => (ms / 1000).toFixed(1);
/** Every square by its name, warmer where the student has to search. */
export function HeatMap({
  hot,
  squares,
  flip,
}: {
  hot: Record<string, number>;
  squares: Record<string, [number, number]>;
  flip: boolean;
}) {
  return (
    <div className="vision-map">
      {Array.from({ length: 64 }, (_, i) => {
        const k = sq(flip ? i ^ 7 : i ^ 56),
          seen = squares[k],
          known = hot[k] !== undefined;
        return (
          <span
            key={k}
            className={isLight(k) ? "light" : ""}
            title={seen && seen[0] > 1 ? k + " · " + secs(seen[1]) + " s" : k}
            style={
              known
                ? {
                    // One look at a square says less than several.
                    backgroundColor: warmth(hot[k], seen[0] > 1 ? 0.92 : 0.6),
                    color: "#fff",
                  }
                : undefined
            }
          >
            {k}
          </span>
        );
      })}
    </div>
  );
}
