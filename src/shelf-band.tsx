// What the games of the library add up to: the first line of the list, which
// follows the filters, and the headings between the months.
import { Spark } from "./chart";
import type { Card, Summary, Tally } from "./shelf";
const parts = [
  ["won", "good"],
  ["drawn", "soft"],
  ["lost", "bad"],
] as const;
export const gamesIn = (n: number) =>
  n.toLocaleString("en") + (n === 1 ? " game" : " games");
/** Each value as the average of the last five. A single game says little. */
const steady = (values: number[]) =>
  values.map((_, i) => {
    const some = values.slice(Math.max(0, i - 4), i + 1);
    return some.reduce((s, x) => s + x, 0) / some.length;
  });
/** All games that pass the filters. */
export const Band = ({ sum }: { sum: Summary }) => (
  <div className="entry band">
    <span className="lead">{sum.games.toLocaleString("en")}</span>
    <span className="fits">
      <b>{sum.games === 1 ? "game" : "games"}</b>
      {sum.reviewed > 5 && <Spark values={steady(sum.trend)} />}
    </span>
    {parts.map(
      ([k, tone]) =>
        sum[k] > 0 && (
          <span key={k} className={tone}>
            {sum[k].toLocaleString("en")} {k}
          </span>
        ),
    )}
    {/* An average of one or two games would say nothing. */}
    {sum.reviewed >= 3 && (
      <span className="mark" title="Average accuracy">
        {sum.accuracy!.toFixed(1)}
      </span>
    )}
  </div>
);
/** The games of a month, a day or a year, and how they went. */
export function Heading({ title, t }: { title: string; t: Tally }) {
  // "December 2026" is Dec 2026 on a narrow panel.
  const [start, end, rest] = title.split(/(?<=^[A-Z]..)([a-z]+)(?= )/);
  return (
    <h3 className="entry soft shelf-date">
      <span>
        {start}
        <span className="long">{end}</span>
        {rest}
      </span>
      <span className="note" title={gamesIn(t.games)}>
        {parts.flatMap(([k]) => (t[k] ? t[k] + " " + k : [])).join(", ") ||
          gamesIn(t.games)}
      </span>
    </h3>
  );
}
/**
 * How the student stood after each move, or White in a game of others. The
 * line across is an even game.
 */
export function Course({ c: { s, mine } }: { c: Card }) {
  const rows = s.report?.complete ? s.report.rows : [];
  if (rows.length < 2) return null;
  return (
    <svg
      className="spark course"
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      aria-hidden
    >
      <path d="M0 15h100" />
      <polyline
        points={rows
          .map(
            (r, i) =>
              ((i * 100) / (rows.length - 1)).toFixed(1) +
              "," +
              (r.white === (mine !== "black")
                ? 29 - 28 * r.a
                : 1 + 28 * r.a
              ).toFixed(1),
          )
          .join(" ")}
      />
    </svg>
  );
}
