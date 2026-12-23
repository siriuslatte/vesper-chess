// The boards and the words in the middle of the review: where a move leads
// and where another one would have led, what the engine suggests, and what
// there is to see before a game has been reviewed.
import type { ReactNode } from "react";
import type { Chess } from "chessops/chess";
import { Icon, Piece, type Theme } from "./art";
import { Badge } from "./badge";
import { Diagram } from "./board";
import { Guide } from "./coach";
import { sans } from "./game";
import { ahead, loudest, stations } from "./moments";
import type { Row } from "./review";
import { display, type Line } from "./shared";
import type { Mood } from "./voice";
import "./ways.css";
type Look = { theme: Theme; flip: boolean };
type Browse = (label: string, moves: string[], offset?: number) => void;
/** Something the coach says, with room for more below its words. */
export function Talk({
  mood,
  title,
  children,
}: {
  mood: Mood;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="talk">
      <Guide mood={mood} />
      <div className="bubble">
        <div className="bubble-head">
          <h2>{title}</h2>
        </div>
        {children && <p>{children}</p>}
      </div>
    </div>
  );
}
/**
 * The move that was played next to the best one, or next to the second best
 * when it was the best itself. Each board stands a few moves further on.
 */
export function Ways({
  r,
  p,
  browse,
  ...look
}: Look & { r: Row; p: Chess; browse: Browse }) {
  const top = r.best.pv[0] === r.actual.pv[0],
    other = top ? r.second : r.best;
  const ways: [string, string, Line, string[]][] = [
    // An offer is shown as it goes when it is taken.
    r.acceptance
      ? [r.label, "If they take", r.actual, r.acceptance]
      : [r.label, "Played line", r.actual, r.actual.pv],
  ];
  if (other)
    ways.push([
      top ? "" : "Best",
      top ? "Second choice" : "Best line",
      other,
      other.pv,
    ]);
  return (
    <div className="review-ways">
      {ways.map(([badge, name, line, pv]) => {
        const [first, ...rest] = sans(p, pv),
          to = ahead(p, pv);
        return (
          <button
            key={name}
            aria-label={name + ", " + first + " " + display(line, r.white)}
            onClick={() => browse(name, pv)}
          >
            <Diagram {...look} p={to.p} last={to.last} />
            <span>
              {badge && <Badge name={badge} />}
              <b>{first}</b>
              <i>{display(line, r.white)}</i>
            </span>
            <em>{rest.slice(0, to.count - 1).join(" ") || "\u00a0"}</em>
          </button>
        );
      })}
    </div>
  );
}
/** What the engine suggests in a position, one board for each line. */
export function Suggestions({
  p,
  lines,
  count,
  white,
  browse,
  ...look
}: Look & {
  p: Chess;
  /** Nothing yet while the engine looks at a new position. */
  lines?: Line[];
  count: number;
  white: boolean;
  browse: Browse;
}) {
  if (!lines)
    return (
      <div className="review-ideas" aria-busy="true">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="review-idea waiting" />
        ))}
      </div>
    );
  // Between two depths the engine can name the same move twice.
  const ideas = lines.filter(
    (l, i) => i === lines.findIndex((x) => x.pv[0] === l.pv[0]),
  );
  return (
    <div className="review-ideas">
      {ideas.map((l, i) => {
        const [first, ...rest] = sans(p, l.pv).slice(0, 10),
          to = ahead(p, l.pv);
        return (
          <button
            key={i}
            className="variation review-idea"
            title={"Depth " + l.depth}
            onClick={() => browse("Engine line", l.pv)}
          >
            <Diagram {...look} p={to.p} last={to.last} />
            <span>
              <b>{display(l, white)}</b> <strong>{first}</strong>
              <em>
                <span>{rest.slice(0, to.count - 1).join(" ")}</span>{" "}
                {rest.slice(to.count - 1).join(" ")}
              </em>
            </span>
          </button>
        );
      })}
    </div>
  );
}
/** The last word when the game is over on the board. */
export function Finish({
  p,
  end,
  theme,
}: {
  p: Chess;
  end: string;
  theme: Theme;
}) {
  const mate = end === "Checkmate",
    kings = mate ? [p.turn === "white" ? "k" : "K"] : ["K", "k"];
  return (
    <div className="review-finish">
      <div>
        {kings.map((k) => (
          <Piece key={k} k={k} theme={theme} />
        ))}
      </div>
      <strong>{mate ? (p.turn === "white" ? "0–1" : "1–0") : "½–½"}</strong>
      <b>{end}</b>
    </div>
  );
}
/** A few places of a game: its key moves, or stops along the way. */
export function Stations({
  keys = [],
  history,
  names,
  last,
  jump,
  ...look
}: Look & {
  keys?: Row[];
  history: Chess[];
  /** Every move as a player writes it: "12... Nf6". */
  names: string[];
  last: string[];
  jump: (ply: number) => void;
}) {
  return (
    <div className="review-stations">
      {(keys.length
        ? loudest(keys, keys.length < 6 ? 3 : 6).map((r) => r.i + 1)
        : stations(names.length)
      ).map((n) => {
        const label = keys.find((r) => r.i === n - 1)?.label;
        return (
          <button
            key={n}
            aria-label={names[n - 1] + (label ? ", " + label : "")}
            onClick={() => jump(n)}
          >
            <Diagram {...look} p={history[n]} last={last[n - 1]} />
            <span>
              {label && <Badge name={label} />}
              <b>{names[n - 1]}</b>
            </span>
          </button>
        );
      })}
    </div>
  );
}
/** The moves the student has tried on a practice position. */
export function Tries({ list }: { list: { name: string; ok: boolean }[] }) {
  return (
    <div className="review-tries">
      {list.map((x, i) => (
        <span key={i} className={x.ok ? "ok" : ""}>
          <Icon name={x.ok ? "arrow" : "close"} size={14} />
          {x.name}
        </span>
      ))}
    </div>
  );
}
