// The course of the game: the evaluation after every move, with the key moves
// on it. Without a review it shows the material.
import { useEffect, useRef, useState } from "react";
import { Badge, colorOf } from "./badge";
import { pins, signed } from "./moments";
import type { Row } from "./review";
import { along, display, type Line } from "./shared";
import "./timeline.css";
const height = (line: Line, white: boolean) =>
  50 -
  (white ? 1 : -1) *
    46 *
    (line.mate ? Math.sign(line.mate) : Math.tanh((line.cp || 0) / 350));
/** The room an icon needs, in pixels. */
const icon = 24;
/** A place on the chart in percent that keeps `edge` pixels from its rim. */
const within = (percent: number, edge: number) =>
  `clamp(${edge}px, ${percent}%, calc(100% - ${edge}px))`;
export function Timeline({
  rows,
  keys,
  balance,
  names,
  cursor,
  jump,
}: {
  rows: Row[];
  /** The moves that are worth a mark. */
  keys: Row[];
  /** Points White is ahead in each position, for a game without a review. */
  balance: number[];
  /** Every move as a player writes it: "12... Nf6". */
  names: string[];
  cursor: number;
  /** Without it the line is only to look at. */
  jump?: (ply: number) => void;
}) {
  const [hover, setHover] = useState(-1),
    [width, setWidth] = useState(600),
    box = useRef<HTMLDivElement>(null),
    // Held down, the pointer takes the board along.
    held = useRef(-1);
  useEffect(() => {
    const watch = new ResizeObserver(([x]) => setWidth(x.contentRect.width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const total = names.length,
    x = (n: number) => Math.min(100, (n * 100) / total);
  // A running review may know a later move before an earlier one.
  const points: (number | undefined)[] = rows.length
    ? [
        rows[0] ? height(rows[0].best, rows[0].white) : 50,
        ...Array.from(rows, (r?: Row) => r && height(r.actual, r.white)),
      ]
    : balance.map((n) => 50 - 46 * Math.tanh(n / 7));
  const known = points.flatMap((y, n) => (y === undefined ? [] : [[x(n), y]])),
    line = known.map((k) => k.join(",")).join(" "),
    pinned = pins(keys, Math.ceil((icon * total) / width)),
    small = keys.filter((r) => !pinned.includes(r)),
    pointed = hover > 0 ? rows[hover - 1] : undefined;
  const place = (n: number, edge: number) => ({
    left: within(x(n), edge),
    top: within(points[n] ?? 50, edge),
  });
  const at = (e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(
      0,
      Math.min(total, Math.round(((e.clientX - r.x) * total) / r.width)),
    );
  };
  const go = (n: number) => {
    if (held.current === n) return;
    held.current = n;
    jump?.(n);
  };
  return (
    <div className="graph" ref={box}>
      <div
        className="chart"
        role="slider"
        tabIndex={jump ? 0 : -1}
        aria-label={rows.length ? "Evaluation timeline" : "Material timeline"}
        aria-disabled={!jump}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={cursor}
        aria-valuetext={cursor ? names[cursor - 1] : "Start"}
        onKeyDown={(e) => {
          const target: Record<string, number> = {
            ArrowLeft: cursor - 1,
            ArrowRight: cursor + 1,
            ArrowDown: cursor - 1,
            ArrowUp: cursor + 1,
            Home: 0,
            End: total,
          };
          if (!jump || !Object.hasOwn(target, e.key)) return;
          e.preventDefault();
          e.stopPropagation();
          setHover(-1);
          jump(Math.max(0, Math.min(total, target[e.key])));
        }}
        onPointerLeave={() => setHover(-1)}
        onPointerDown={(e) => {
          if (!jump || e.button) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          go(at(e));
        }}
        onPointerMove={(e) => {
          const n = at(e);
          setHover(n);
          if (held.current >= 0) go(n);
        }}
        onPointerUp={() => (held.current = -1)}
        onPointerCancel={() => (held.current = -1)}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <polygon
            points={line + " " + (known.at(-1)?.[0] || 0) + ",100 0,100"}
          />
        </svg>
        {hover >= 0 && hover !== cursor && (
          <u style={{ left: x(hover) + "%" }} />
        )}
        <b className="cursor" style={{ left: x(cursor) + "%" }} />
      </div>
      {small.map((r) => (
        <i
          key={r.i}
          style={{ ...place(r.i + 1, 5), background: colorOf(r.label) }}
        />
      ))}
      {pinned.map((r) => (
        <button
          key={r.i}
          className="pin"
          aria-label={names[r.i] + ", " + r.label}
          aria-current={cursor === r.i + 1 ? "step" : undefined}
          style={place(r.i + 1, 12)}
          onClick={() => jump?.(r.i + 1)}
          onPointerEnter={() => setHover(r.i + 1)}
          onPointerLeave={() => setHover(-1)}
        >
          <Badge name={r.label} />
        </button>
      ))}
      {hover > 0 && hover !== cursor && points[hover] !== undefined && (
        <span className="tip" style={{ left: within(x(hover), 70) }}>
          <b>{names[hover - 1]}</b>
          {pointed
            ? display(along(pointed.actual), pointed.white)
            : signed(balance[hover])}
        </span>
      )}
    </div>
  );
}
