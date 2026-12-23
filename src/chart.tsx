// A chart with one point per game, and the small figures around it.
import {
  memo,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { curve, dates, marks, straight, type Vertex } from "./scales";
import type { Sum } from "./trends";
import "./chart.css";
export type Dot = Vertex & {
  id: string;
  /** How the game went, which gives the point its shape and color. */
  tone: "won" | "drawn" | "lost" | "";
  /** The game in words, for a screen reader. */
  name: string;
};
const edge = { left: 46, right: 16, top: 12, bottom: 28 };
/** From here on the points cover the line, so it is drawn on top of them. */
const CROWD = 120;
type Place = { x: (at: number) => number; y: (value: number) => number };
/** All the points. They stay as they are while the pointer moves. */
const Dots = memo(function Dots({ dots, x, y }: { dots: Dot[] } & Place) {
  const size = dots.length > 400 ? 2.4 : dots.length > CROWD ? 3.2 : 4.5;
  return (
    <g className={"trends-dots" + (size < 4 ? " many" : "")}>
      {dots.map((d) => (
        <circle
          key={d.id}
          className={d.tone}
          cx={x(d.at)}
          cy={y(d.value)}
          r={d.tone === "lost" ? size - 0.5 : size}
        />
      ))}
    </g>
  );
});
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
  /** The least the value axis covers, so small steps do not look large. */
  least: number;
  name: string;
  /** What to show of a game while it is under the pointer. */
  tip: (id: string) => ReactNode;
  open: (id: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    fill = useId(),
    [box, measure] = useState({ w: 0, h: 0 }),
    [at, point] = useState<number>();
  useLayoutEffect(() => {
    const el = root.current!,
      read = () => measure({ w: el.clientWidth, h: el.clientHeight }),
      eye = new ResizeObserver(read);
    read();
    eye.observe(el);
    return () => eye.disconnect();
  }, []);
  // Another set of points: the old place in the list means nothing now.
  const shown = useRef(dots);
  if (shown.current !== dots) {
    shown.current = dots;
    if (at !== undefined) point(undefined);
  }
  const { w, h } = box,
    floor = h - edge.bottom;
  const { x, y, rows, days } = useMemo(() => {
    const all = [...dots, ...line].map((d) => d.value),
      [bottom, top] = [Math.min(...all), Math.max(...all)],
      room = Math.max((top - bottom) * 0.06, (least - top + bottom) / 2),
      rows = marks(
        Math.max(bounds[0], bottom - room),
        Math.min(bounds[1], top + room),
        Math.max(4, Math.floor(floor / 46)),
      ),
      [low, high] = [rows[0], rows.at(-1)!],
      wide = w - edge.left - edge.right - 12,
      span = to - from || 1;
    return {
      x: (t: number) => edge.left + 6 + ((t - from) * wide) / span,
      y: (v: number) =>
        floor - ((v - low) * (floor - edge.top)) / (high - low || 1),
      rows,
      days: dates(from, to, Math.max(2, Math.floor(wide / 74))),
    };
  }, [dots, line, from, to, w, h]);
  const path = useMemo(
    () => (exact ? straight : curve)(line.map((p) => [x(p.at), y(p.value)])),
    [line, exact, x, y],
  );
  /** The point nearest to a place, when one is near enough. */
  function nearest(px: number, py: number) {
    let best: number | undefined,
      reach = 44;
    dots.forEach((d, i) => {
      const far = Math.hypot(x(d.at) - px, y(d.value) - py);
      if (far < reach) [best, reach] = [i, far];
    });
    return best;
  }
  const find = (e: React.MouseEvent) => {
    const r = root.current!.getBoundingClientRect();
    return nearest(e.clientX - r.left, e.clientY - r.top);
  };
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
    ready = w > 0 && dots.length > 0,
    // Points a line runs through from one to the next stay in front of it.
    above = !exact && dots.length > CROWD,
    trend = path && (
      <g key={path} className="trends-line">
        {above && <path className="halo" d={path} />}
        <path d={path} />
      </g>
    );
  return (
    <div
      ref={root}
      className={"trends-plot" + (hit ? " hit" : "")}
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
      {ready && (
        <svg width={w} height={h} aria-hidden>
          <defs>
            <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--green)" stopOpacity=".16" />
              <stop offset="1" stopColor="var(--green)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g className="trends-grid">
            {rows.map((v) => (
              <g key={v}>
                <path
                  d={"M" + edge.left + " " + y(v) + "H" + (w - edge.right)}
                />
                <text x={edge.left - 10} y={y(v) + 4} textAnchor="end">
                  {v}
                </text>
              </g>
            ))}
            {days.map((d) => (
              <text
                key={d.at}
                x={Math.max(edge.left + 14, Math.min(w - 28, x(d.at)))}
                y={h - 7}
                textAnchor="middle"
              >
                {d.text}
              </text>
            ))}
          </g>
          {path && (
            <path
              className="trends-under"
              d={path + "V" + floor + "H" + x(line[0].at).toFixed(1) + "Z"}
              style={{ fill: "url(#" + fill + ")" }}
            />
          )}
          {!above && trend}
          <Dots {...{ dots, x, y }} />
          {above && trend}
        </svg>
      )}
      {hit && ready && (
        <svg className="trends-here" width={w} height={h} aria-hidden>
          <path
            d={"M" + x(hit.at) + " " + edge.top + "V" + floor}
            className="hair"
          />
          <circle
            className={hit.tone}
            cx={x(hit.at)}
            cy={y(hit.value)}
            r="6.500"
          />
        </svg>
      )}
      {hit && ready && (
        <Tip x={x(hit.at)} y={y(hit.value)} w={w} h={h}>
          {tip(hit.id)}
        </Tip>
      )}
    </div>
  );
}
/** A small window beside a point that never leaves the chart. */
function Tip({
  x,
  y,
  w,
  h,
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  children: ReactNode;
}) {
  const el = useRef<HTMLDivElement>(null),
    [size, measure] = useState({ w: 268, h: 120 });
  useLayoutEffect(() => {
    const { offsetWidth, offsetHeight } = el.current!;
    if (offsetWidth !== size.w || offsetHeight !== size.h)
      measure({ w: offsetWidth, h: offsetHeight });
  });
  const left = x + 16 + size.w > w ? x - 16 - size.w : x + 16;
  return (
    <div
      ref={el}
      className="trends-tip"
      style={{
        left: Math.max(4, left),
        top: Math.max(4, Math.min(h - size.h - 4, y - size.h / 2)),
      }}
    >
      {children}
    </div>
  );
}
/**
 * How far a number has moved, with an arrow. The color says whether that is
 * good, which for blunders is down.
 */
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
  const by = Number((now - was).toFixed(digits)),
    way = by > 0 ? "up" : "down",
    text = Math.abs(by).toFixed(digits);
  return (
    <span
      className={
        "trends-delta" +
        (by && good ? (way === good ? " trends-good" : " trends-bad") : "")
      }
      title={was.toFixed(digits) + " before"}
      role="img"
      aria-label={by ? way + " " + text : "no change"}
    >
      {by ? (
        <svg viewBox="0 0 10 10" aria-hidden>
          <path d={by > 0 ? "M5 1.500 9 8H1z" : "M5 8.500 1 2h8z"} />
        </svg>
      ) : (
        "="
      )}
      {by ? text : ""}
    </span>
  );
}
/** Wins, draws and losses as one bar with their numbers. */
export function Tally({ sum }: { sum: Sum }) {
  const list = [
    ["won", "Won", sum.won],
    ["drawn", "Drawn", sum.drawn],
    ["lost", "Lost", sum.lost],
  ] as const;
  return (
    <div className="trends-tally">
      <div aria-hidden>
        {list
          .filter(([, , n]) => n)
          .map(([id, , n]) => (
            <i key={id} className={id} style={{ flexGrow: n }} />
          ))}
      </div>
      <p>
        {list.map(([id, name, n]) => (
          <span key={id} title={name}>
            <i className={id} />
            <b>{n}</b>
            <span className="trends-hush">{name}</span>
          </span>
        ))}
      </p>
    </div>
  );
}
/** Small columns for something counted in equal slices of time. */
export function Columns({ values }: { values: number[] }) {
  const most = Math.max(...values, 0.001);
  return (
    <div className="trends-columns" aria-hidden>
      {values.map((v, i) => (
        <i key={i} style={{ height: v ? 12 + (88 * v) / most + "%" : 0 }} />
      ))}
    </div>
  );
}
