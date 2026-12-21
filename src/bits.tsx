// Small pictures shared by the training rooms.
/** A line through a few numbers, for a trend at a glance. */
export function Spark({
  values,
  color = "var(--green)",
}: {
  values: number[];
  color?: string;
}) {
  if (values.length < 2) return null;
  const low = Math.min(...values),
    high = Math.max(...values),
    span = Math.max(1, high - low);
  const points = values.map(
    (v, i) =>
      ((i * 100) / (values.length - 1)).toFixed(1) +
      "," +
      (27 - ((v - low) * 24) / span).toFixed(1),
  );
  const [x, y] = points.at(-1)!.split(",");
  return (
    <svg className="spark" viewBox="-3 0 106 30" aria-hidden>
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={x} cy={y} r="3" fill={color} />
    </svg>
  );
}
/** A ring that fills as a task gets done. */
export function Ring({ done, goal }: { done: number; goal: number }) {
  const share = goal ? Math.min(1, done / goal) : 0,
    r = 15.5,
    around = 2 * Math.PI * r;
  return (
    <svg
      className={"ring" + (share >= 1 ? " full" : "")}
      viewBox="0 0 40 40"
      aria-hidden
    >
      <circle cx="20" cy="20" r={r} className="ring-track" />
      <circle
        cx="20"
        cy="20"
        r={r}
        className="ring-fill"
        strokeDasharray={around}
        strokeDashoffset={around * (1 - share)}
        transform="rotate(-90 20 20)"
      />
      {share >= 1 ? (
        <path d="M13 20.5l5 5 9.500-10.500" className="ring-tick" />
      ) : (
        <text x="20" y="24.500" textAnchor="middle">
          {goal > 1 ? done + "/" + goal : ""}
        </text>
      )}
    </svg>
  );
}
