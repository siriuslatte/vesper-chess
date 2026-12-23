// What the games in the library add up to: a band over the list that follows
// the filters, the headings between months, and small pictures for them.
import { Spark } from "./bits";
import type { Row } from "./review";
import type { Summary, Tally } from "./shelf";
import "./shelf-band.css";
const parts = ["won", "drawn", "lost"] as const;
/** Wins, draws and losses as one bar. */
export function Score({ t, counts }: { t: Tally; counts?: boolean }) {
  const all = t.won + t.drawn + t.lost;
  if (!all) return null;
  return (
    <span
      className={"band-bar" + (counts ? " tall" : "")}
      role="img"
      aria-label={parts.map((k) => t[k] + " " + k).join(", ")}
    >
      {parts.map(
        (k) =>
          t[k] > 0 && (
            <i key={k} className={k} style={{ flexGrow: t[k] }}>
              {counts && t[k]}
            </i>
          ),
      )}
    </span>
  );
}
export function Band({
  sum,
  opening,
  choose,
}: {
  sum: Summary;
  /** The opening family that is chosen, or "any". */
  opening: string;
  choose: (family: string) => void;
}) {
  return (
    <div className="band">
      <div>
        <b>{sum.games.toLocaleString("en")}</b>
        <small>{sum.games === 1 ? "Game" : "Games"}</small>
      </div>
      {sum.won + sum.drawn + sum.lost > 0 && (
        <div className="band-score">
          <Score t={sum} counts />
          <span>
            {parts.map((k) => (
              <small key={k} className={k}>
                {k}
              </small>
            ))}
          </span>
        </div>
      )}
      {/* An average of one or two games would say nothing. */}
      {sum.reviewed >= 3 && (
        <>
          <div>
            <b>{sum.accuracy!.toFixed(1)}</b>
            <small>Accuracy</small>
          </div>
          <Spark values={sum.trend} />
        </>
      )}
      <div className="band-openings">
        {sum.openings.map((o) => (
          <button
            key={o.name}
            aria-pressed={o.name === opening}
            aria-label={o.name + ", " + o.games}
            onClick={() => choose(o.name === opening ? "any" : o.name)}
          >
            <span>
              <em>{o.name}</em>
              <small>{o.games}</small>
            </span>
            <Score t={o} />
          </button>
        ))}
      </div>
    </div>
  );
}
/** How the game went: the light part is what White had of it. */
export function Curve({ rows }: { rows: Row[] }) {
  if (rows.length < 2) return null;
  const line = rows
    .map(
      (r, i) =>
        ((i * 200) / (rows.length - 1)).toFixed(1) +
        "," +
        (40 * (r.white ? 1 - r.a : r.a)).toFixed(1),
    )
    .join(" ");
  return (
    <svg
      className="band-curve"
      viewBox="0 0 200 40"
      preserveAspectRatio="none"
      aria-hidden
    >
      <polygon points={"0,40 " + line + " 200,40"} />
      <path d="M0 20h200" />
      <polyline points={line} />
    </svg>
  );
}
