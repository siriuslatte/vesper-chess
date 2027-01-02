// Charts stand in the place of the board and use its squares: the numbers go
// up the ranks and the time runs along the files.
import {
  memo,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { curve, dates, ladder, straight, type Vertex } from "./scales";
import "./chart.css";
export type Dot = Vertex & {
  id: string;
  /** How the game went, which gives the point its color. */
  tone: "won" | "drawn" | "lost" | "";
  /** The game in words, for a screen reader. */
  name: string;
};
/** One square, in the units the charts are drawn in. */
const SIDE = 100;
/** The dark squares of an empty board. */
const CHECKED = Array.from({ length: 64 }, (_, i) =>
  ((i >> 3) + i) % 2 ? "M" + (i % 8) + " " + (i >> 3) + "h1v1h-1z" : "",
).join("");
/**
 * An empty board to draw on. A word for a rank stands at its upper edge, and
 * that edge is where its value is. One for a file stands at the lower right.
 */
export const Squares = ({
  ranks = [],
  files = [],
  children,
}: {
  /** From the top down. */
  ranks?: ReactNode[];
  files?: ReactNode[];
  children?: ReactNode;
}) => (
  <div className="squares">
    <svg viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden>
      <path d={CHECKED} />
    </svg>
    {ranks.map(
      (text, i) =>
        text !== undefined && (
          <small
            key={"r" + i}
            className={i % 2 ? "on-dark" : "on-light"}
            style={{ top: (i * 100) / 8 + "%", left: 0 }}
          >
            {text}
          </small>
        ),
    )}
    {files.map(
      (text, i) =>
        text !== undefined && (
          <small
            key={"f" + i}
            className={i % 2 ? "on-light" : "on-dark"}
            style={{ right: 100 - ((i + 1) * 100) / 8 + "%", bottom: 0 }}
          >
            {text}
          </small>
        ),
    )}
    {children}
  </div>
);
/** From here on the points are small, and the line is drawn on top of them. */
const CROWD = 120;
/** And from here on they fit into the line, or an evening is a dark stack. */
const MANY = 40;
type Place = { x: (at: number) => number; y: (value: number) => number };
/** All the points. They stay as they are while the pointer moves. */
const Dots = memo(function Dots({ dots, x, y }: { dots: Dot[] } & Place) {
  const n = dots.length,
    size = n > 400 ? 3 : n > CROWD ? 4.5 : n > MANY ? 6 : 10;
  return (
    <g className={"dots" + (n > CROWD ? " crowd" : n > MANY ? " many" : "")}>
      {dots.map((d) => (
        <circle
          key={d.id}
          className={d.tone}
          cx={x(d.at)}
          cy={y(d.value)}
          r={size}
        />
      ))}
    </g>
  );
});
/** One point for each game over time, and a line through them. */
export function Chart({
  dots,
  line,
  exact,
  from,
  to,
  bounds,
  least,
  name,
  tip,
  open,
}: {
  dots: Dot[];
  /** The line through the points, left to right. */
  line: Vertex[];
  /** Draws that line from point to point instead of as a curve. */
  exact?: boolean;
  from: number;
  to: number;
  /** The smallest and largest value there can be. */
  bounds: [number, number];
  /** The least the ranks cover, so small steps do not look large. */
  least: number;
  name: string;
  /** What to show of a game while it is under the pointer. */
  tip: (id: string) => ReactNode;
  open: (id: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    [at, point] = useState<number>();
  // Another set of points: the old place in the list means nothing now.
  const shown = useRef(dots);
  if (shown.current !== dots) {
    shown.current = dots;
    if (at !== undefined) point(undefined);
  }
  const { x, y, ranks, files } = useMemo(() => {
    const all = [...dots, ...line].map((d) => d.value),
      steps = ladder(Math.min(...all), Math.max(...all), bounds, least),
      [low, high] = [steps[0], steps.at(-1)!],
      span = to - from || 1,
      // The first file belongs to the numbers.
      x = (t: number) => SIDE * 1.15 + ((t - from) * SIDE * 6.65) / span,
      files: string[] = [];
    for (const d of dates(from, to, 7))
      files[Math.floor(x(d.at) / SIDE)] ??= d.text;
    return {
      x,
      y: (v: number) => SIDE * 8 * (1 - (v - low) / (high - low)),
      // Halves of a step are not worth a word.
      ranks: steps
        .slice(1)
        .map((v) => (v % 1 ? undefined : v))
        .reverse(),
      files,
    };
  }, [dots, line, from, to]);
  const path = useMemo(
    () => (exact ? straight : curve)(line.map((p) => [x(p.at), y(p.value)])),
    [line, exact, x, y],
  );
  /** The point nearest to the pointer, when one is near enough. */
  function find(e: React.MouseEvent) {
    const r = root.current!.getBoundingClientRect(),
      px = ((e.clientX - r.left) * SIDE * 8) / r.width,
      py = ((e.clientY - r.top) * SIDE * 8) / r.height;
    let best: number | undefined,
      reach = 50;
    dots.forEach((d, i) => {
      const far = Math.hypot(x(d.at) - px, y(d.value) - py);
      if (far < reach) [best, reach] = [i, far];
    });
    return best;
  }
  function key(e: React.KeyboardEvent) {
    const now = at ?? dots.length,
      next = {
        ArrowLeft: now - 1,
        ArrowRight: now + 1,
        Home: 0,
        End: dots.length - 1,
      }[e.key];
    if (next !== undefined) point(Math.max(0, Math.min(dots.length - 1, next)));
    else if (e.key === "Escape") point(undefined);
    else if ((e.key === "Enter" || e.key === " ") && dots[at!])
      open(dots[at!].id);
    else return;
    e.preventDefault();
  }
  const hit = at === undefined ? undefined : dots[at],
    // Points a line runs through from one to the next stay in front of it.
    above = !exact && dots.length > CROWD,
    trend = path && (
      <g key={path} className="trend">
        <path d={path} />
        <path d={path} />
      </g>
    );
  return (
    <Squares {...{ ranks, files }}>
      <div
        ref={root}
        className={"plot" + (hit ? " hit" : "")}
        role="slider"
        tabIndex={0}
        aria-label={name}
        aria-valuemin={1}
        aria-valuemax={dots.length}
        aria-valuenow={(at ?? dots.length - 1) + 1}
        aria-valuetext={(hit || dots.at(-1))?.name}
        onPointerMove={(e) => point(find(e))}
        onPointerLeave={() => point(undefined)}
        onClick={(e) => {
          const i = find(e);
          if (i !== undefined) open(dots[i].id);
        }}
        onFocus={(e) => {
          // A click has a place of its own. The keyboard starts at the newest.
          if (e.currentTarget.matches(":focus-visible"))
            point((i) => i ?? dots.length - 1);
        }}
        onBlur={() => point(undefined)}
        onKeyDown={key}
      >
        {dots.length > 0 && (
          <svg viewBox="0 0 800 800" aria-hidden>
            {!above && trend}
            <Dots {...{ dots, x, y }} />
            {above && trend}
            {hit && (
              <g className="dots here">
                <circle
                  className={hit.tone}
                  cx={x(hit.at)}
                  cy={y(hit.value)}
                  r="15"
                />
              </g>
            )}
          </svg>
        )}
        {hit && (
          <Tip x={x(hit.at) / 8} y={y(hit.value) / 8}>
            {tip(hit.id)}
          </Tip>
        )}
      </div>
    </Squares>
  );
}
/** What is known about a point, beside it and never off the board. */
export function Tip({
  x,
  y,
  children,
}: {
  /** In percent of the board. */
  x: number;
  y: number;
  children: ReactNode;
}) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const { style, offsetWidth: w, offsetHeight: h } = el.current!,
      side = el.current!.parentElement!.clientWidth,
      left = (x * side) / 100,
      top = (y * side) / 100 - h / 2;
    style.left = (left + 24 + w > side ? left - 24 - w : left + 24) + "px";
    style.top = Math.max(0, Math.min(side - h, top)) + "px";
  });
  return (
    <div ref={el} className="tip">
      {children}
    </div>
  );
}
/**
 * Something counted for up to eight things: a column for each on the files,
 * and its number and name in the square below. Longer lists, such as one for
 * each game, get thin columns and only a tooltip.
 */
export function Columns({
  list,
  name,
  most,
  show = String,
  press,
}: {
  list: {
    /** A short word below the column. */
    name: string;
    /** Nothing when there is not enough to say a number. */
    value?: number;
    /** Another one as a line across it, such as that of the opponents. */
    other?: number;
    title?: string;
    tone?: "good" | "bad" | "off";
  }[];
  name: string;
  /** The highest value there can be, when it has one. */
  most?: number;
  /** How a value is written. */
  show?: (value: number) => string;
  press?: (i: number) => void;
}) {
  const count = list.length,
    few = count <= 8,
    // Up to four have a free file between them, and stand on the same color.
    step = few ? (count < 5 ? 2 : 1) : 8 / count,
    wide = few ? 1 : step,
    from = count < 3 ? 3 : count < 5 ? 1 : few ? (8 - count) >> 1 : 0,
    high =
      most ?? Math.max(...list.flatMap((x) => [x.value ?? 0, x.other ?? 0]));
  return (
    <Squares>
      <div className="columns" role="list" aria-label={name}>
        {list.map((x, i) => {
          const Tag = press ? "button" : "div",
            part = (v: number) => (v * 100) / (high || 1) + "%";
          return (
            <div
              key={i}
              role="listitem"
              className={(from + i * step) % 2 ? "on-light" : "on-dark"}
              style={{
                left: (from + i * step) * 12.5 + "%",
                width: wide * 12.5 + "%",
              }}
            >
              <Tag
                title={x.title}
                aria-label={
                  x.title ||
                  x.name + " " + (x.value === undefined ? "—" : show(x.value))
                }
                onClick={press && (() => press(i))}
              >
                <span>
                  {x.value !== undefined && (
                    <i className={x.tone} style={{ height: part(x.value) }} />
                  )}
                  {x.other !== undefined && (
                    <i className="other" style={{ height: part(x.other) }} />
                  )}
                </span>
                {few && (
                  <small>
                    <b>{x.value === undefined ? "—" : show(x.value)}</b>
                    <em>{x.name}</em>
                  </small>
                )}
              </Tag>
            </div>
          );
        })}
      </div>
    </Squares>
  );
}
/** How far a number has moved. The color says whether that is good. */
export function Delta({
  now,
  was,
  good,
  digits = 0,
}: {
  now?: number;
  was?: number;
  good?: "up" | "down";
  digits?: number;
}) {
  if (now === undefined || was === undefined) return null;
  const by = Number((now - was).toFixed(digits));
  if (!by) return null;
  return (
    <span
      className={
        "delta" + (good ? (by > 0 === (good === "up") ? " good" : " bad") : "")
      }
      title={was.toFixed(digits) + " before"}
    >
      {(by > 0 ? "+" : "−") + Math.abs(by).toFixed(digits)}
    </span>
  );
}
/** A line through a few numbers, for a trend at a glance. */
export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const low = Math.min(...values),
    span = Math.max(...values) - low;
  return (
    <svg
      className="spark"
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      aria-hidden
    >
      <polyline
        points={values
          .map(
            (v, i) =>
              ((i * 100) / (values.length - 1)).toFixed(1) +
              "," +
              (span ? 28 - ((v - low) * 26) / Math.max(1, span) : 15).toFixed(
                1,
              ),
          )
          .join(" ")}
      />
    </svg>
  );
}
