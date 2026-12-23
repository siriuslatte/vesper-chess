// What stands beside an exercise: the results so far, the rating and where it
// is going, the last days, and the themes once a puzzle is over. Nothing here
// says anything about a puzzle that is not solved yet.
import { useId, type CSSProperties, type ReactNode } from "react";
import { Badge } from "./badge";
import type { Slip } from "./mistakes";
import type { Puzzle } from "./online";
import { phases, readLog } from "./progress";
import {
  lastDays,
  lately,
  levels,
  score,
  themeOf,
  today,
  type Kept,
} from "./tactics";
import "./puzzle-side.css";
/** One mark for every exercise of a session, a check or a cross. */
export function Marks({
  list,
  now,
  most = 24,
}: {
  list: boolean[];
  now?: boolean;
  most?: number;
}) {
  const from = Math.max(0, list.length - most);
  return (
    <div
      className="dots puzzle-marks"
      role="img"
      aria-label={list.filter(Boolean).length + " of " + list.length + " right"}
    >
      {list.slice(from).map((ok, i) => (
        <i key={from + i} className={ok ? "won" : "lost"} />
      ))}
      {now && <i className="now" />}
    </div>
  );
}
/** Puzzles solved in a row, next to the title. */
export function InARow({ kept }: { kept: Kept }) {
  const text = kept.run + " solved in a row, best " + kept.longest;
  return (
    <div
      className={"puzzle-run" + (kept.run ? " on" : "")}
      role="img"
      aria-label={text}
      title={text}
    >
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M12.500 2c.6 3.400-1.200 5-2.800 6.800C8 10.600 6 12.600 6 15.600 6 19.200 8.800 22 12.300 22s6.200-2.700 6.200-6.200c0-2.300-1-3.900-2-5.300-.5 1.300-1.300 2.100-2.300 2.500.6-3.800-.3-7.900-1.700-11z" />
      </svg>
      <b key={kept.run}>{kept.run}</b>
    </div>
  );
}
const signed = (n: number) => (n < 0 ? "−" : "+") + Math.abs(n);
export const Cell = ({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}) => (
  <div>
    <small>{name}</small>
    <b>{children}</b>
  </div>
);
/** Mistakes from own games that were practiced on each of the last days. */
const fixed = () => {
  const log = readLog(localStorage.getItem("activity"));
  return lastDays().map((key) => ({
    key,
    solved: log[key]?.fixes || 0,
    missed: 0,
  }));
};
/** Two figures while an exercise is being solved, in the place of its outcome. */
export function Standing({
  kept,
  rest,
  puzzle,
  slip,
  rated,
}: {
  kept: Kept;
  /** Exercises left in this session, with the one on the board. */
  rest: number;
  puzzle?: Puzzle;
  slip?: Slip;
  rated: boolean;
}) {
  const day = today(kept),
    again = puzzle && kept.again[puzzle.id];
  return (
    <div className="puzzle-standing">
      {rated ? (
        <>
          <Cell name="Your rating">{kept.rating}</Cell>
          <Cell name="Today">
            {day ? (
              <span
                className={
                  day.change < 0 ? "down" : day.change > 0 ? "up" : undefined
                }
              >
                {day.change ? signed(day.change) : "0"}
              </span>
            ) : (
              "–"
            )}
          </Cell>
        </>
      ) : (
        <>
          <Cell name="To go">{rest}</Cell>
          {slip ? (
            <Cell name="Done today">{fixed().at(-1)!.solved}</Cell>
          ) : (
            <Cell name="Solved">
              <Pips done={(again?.progress.box ?? 1) - 1} />
            </Cell>
          )}
        </>
      )}
    </div>
  );
}
/** How often a missed puzzle was solved since. Three times and it is learned. */
const Pips = ({ done }: { done: number }) => (
  <span className="puzzle-pips" role="img" aria-label={done + " of 3"}>
    {[0, 1, 2].map((i) => (
      <i key={i} className={i < done ? "on" : ""} />
    ))}
  </span>
);
const Bar = ({ share, color }: { share: number; color?: string }) => (
  <i className="puzzle-track">
    <i
      className={color}
      style={{ width: Math.max(share && 3, share * 100) + "%" }}
    />
  </i>
);
/** What a puzzle is about, without its part of the game and its length. */
export const ideasOf = (puzzle: Puzzle) =>
  puzzle.themes
    .map(themeOf)
    .filter((t) => t && !/game$|^opening$|long$/i.test(t.id));
/** The ideas of a solved puzzle, and how the student does with each. */
export function Ideas({ puzzle, kept }: { puzzle: Puzzle; kept: Kept }) {
  const list = ideasOf(puzzle).slice(0, 4);
  if (!list.length) return null;
  return (
    <div className="puzzle-ideas">
      {list.map((t) => {
        const share = score(kept, t!.id);
        return (
          <div key={t!.id} title={t!.about}>
            <span>{t!.name}</span>
            {/* A few tries say nothing yet. */}
            {share !== undefined && (
              <>
                <Bar
                  share={share}
                  color={share >= 0.75 ? "high" : share < 0.5 ? "low" : "mid"}
                />
                <b>{Math.round(share * 100)}%</b>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
/** Winning chances after the better move and after the one from the game. */
function Cost({ slip, best }: { slip: Slip; best: string }) {
  const rows = [
    [best, slip.row.b, "high"],
    [slip.played, slip.row.a, "low"],
  ] as const;
  return (
    <div className="puzzle-kinds cost" title="Your winning chances">
      {rows.map(([san, chance, color]) => (
        <div key={color}>
          <span>{san}</span>
          <Bar share={chance} color={color} />
          <b>{Math.round(chance * 100)}%</b>
        </div>
      ))}
    </div>
  );
}
/** The rating at the end of each day, then after every puzzle of today. */
function Course({ values }: { values: number[] }) {
  const id = useId(),
    list = values.length > 1 ? values : [values[0], values[0]],
    low = Math.min(...list),
    high = Math.max(...list),
    // A quiet day should not look like a storm.
    pad = Math.max(12, (60 - (high - low)) / 2),
    y = (v: number) => (100 * (high + pad - v)) / (high - low + 2 * pad),
    points = list.map((v, i) => [(100 * i) / (list.length - 1), y(v)]),
    line = points.map((p) => p.map((n) => n.toFixed(2)).join(",")).join(" "),
    // Two numbers that would touch give way to the rating of today.
    marks = y(low) - y(high) < 24 ? [list.at(-1)!] : [high, low];
  return (
    <div className="puzzle-course" aria-hidden>
      <div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="var(--green)" stopOpacity=".26" />
              <stop offset="1" stopColor="var(--green)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {marks.map((v) => (
            <line
              key={v}
              x1="0"
              x2="100"
              y1={y(v)}
              y2={y(v)}
              className="puzzle-grid"
            />
          ))}
          <polygon
            points={"0,100 " + line + " 100,100"}
            fill={"url(#" + id + ")"}
          />
          <polyline points={line} />
        </svg>
        <i style={{ top: points.at(-1)![1] + "%" }} />
      </div>
      <div className="puzzle-scale">
        {marks.map((v) => (
          <small key={v} style={{ top: y(v) + "%" }}>
            {v}
          </small>
        ))}
      </div>
    </div>
  );
}
/** Exercises solved and missed, or just done, on each of the last seven days. */
function Days({
  list,
  what,
}: {
  list: ReturnType<typeof lately>;
  what: "solved" | "done";
}) {
  const most = Math.max(8, ...list.map((d) => d.solved + d.missed));
  return (
    <div className="puzzle-days">
      {!list.some((d) => d.solved + d.missed) && <p>Your week starts here.</p>}
      {list.map((d, i) => (
        <div
          key={d.key}
          className={i === list.length - 1 ? "now" : ""}
          title={
            d.solved +
            " " +
            what +
            (d.missed ? ", " + d.missed + " missed" : "")
          }
        >
          <span>{d.solved + d.missed || ""}</span>
          <i
            className="lost"
            style={{ height: (74 * d.missed) / most + "%" }}
          />
          <i className="won" style={{ height: (74 * d.solved) / most + "%" }} />
          <small>
            {new Date(d.key + "T12:00").toLocaleDateString("en", {
              weekday: "short",
            })}
          </small>
        </div>
      ))}
    </div>
  );
}
const kinds = ["Blunder", "Mistake", "Miss"];
/** What went wrong in the games, and in which part of them. */
function Faults({ list }: { list: Slip[] }) {
  const count = (names: readonly string[], of: (s: Slip) => string) =>
    names
      .map((name) => ({ name, n: list.filter((s) => of(s) === name).length }))
      .filter((x) => x.n);
  const labels = count(kinds, (s) => s.row.label),
    parts = count(phases, (s) => s.row.phase),
    // A box grows with its rows, so a single one does not float in a big one.
    rows = (n: number) => ({ "--rows": n }) as CSSProperties;
  return (
    <>
      <div className="puzzle-kinds" style={rows(labels.length)}>
        {labels.map(({ name, n }) => (
          <div key={name}>
            <span>
              <Badge name={name} />
              {name}
            </span>
            <Bar share={n / list.length} color={name} />
            <b>{n}</b>
          </div>
        ))}
      </div>
      <div className="puzzle-kinds" style={rows(parts.length)}>
        {parts.map(({ name, n }) => (
          <div key={name}>
            <span>{name}</span>
            <Bar share={n / list.length} />
            <b>{n}</b>
          </div>
        ))}
      </div>
    </>
  );
}
/**
 * Pictures in whatever room the panel has left. The last ones step aside
 * when a verdict or a long solution needs the space.
 */
export function Beside({
  kept,
  climb,
  slips,
  over,
}: {
  kept: Kept;
  /** The rating at the start of the session and after each of its puzzles. */
  climb: number[];
  /** The mistakes of this session, when it is about those. */
  slips?: Slip[];
  /** The mistake that is done, with the better move. */
  over?: { slip: Slip; best: string };
}) {
  return (
    <div className="puzzle-beside" aria-live="off">
      <div>
        {over && <Cost {...over} />}
        {slips ? (
          <Faults list={slips} />
        ) : (
          <Course values={[...levels(kept), ...climb]} />
        )}
        <Days
          list={slips ? fixed() : lately(kept)}
          what={slips ? "done" : "solved"}
        />
      </div>
    </div>
  );
}
