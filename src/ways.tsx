// The boards and the words in the middle of the review: where a move leads
// and where another one would have led, what the engine suggests, and what
// there is to see before a game has been reviewed.
import type { ReactNode } from "react";
import type { Chess } from "chessops/chess";
import { Icon, Piece, type Theme } from "./art";
import { Badge } from "./badge";
import { Diagram } from "./board";
import { Guide } from "./coach";
import { INITIAL_FEN, position, sans } from "./game";
import { ahead, places } from "./moments";
import type { Row } from "./review";
import { display, type Line } from "./shared";
import type { Mood } from "./voice";
import { written } from "./notation";
import "./ways.css";
type Look = { theme: Theme; flip: boolean };
type Browse = (label: string, moves: string[], offset?: number) => void;
/** The first moves most games start with. */
const openers = ["e2e4", "d2d4", "g1f3", "c2c4", "g2g3", "b2b3"];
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
  playing,
  ...look
}: Look & {
  r: Row;
  p: Chess;
  browse: Browse;
  /** The line that is on the big board right now. */
  playing?: string[];
}) {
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
        const moves = sans(p, pv),
          to = ahead(p, pv);
        return (
          <button
            key={name}
            aria-label={name + ", " + moves[0] + " " + display(line, r.white)}
            aria-current={pv.join() === playing?.join() || undefined}
            onClick={() => browse(name, pv)}
          >
            <Diagram {...look} p={to.p} last={to.last} />
            <span>
              {badge && <Badge name={badge} />}
              <b>{moves[0]}</b>
              <i>{display(line, r.white)}</i>
            </span>
            <em>{written(p, moves.slice(0, to.count), 1) || "\u00a0"}</em>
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
  playing,
  ...look
}: Look & {
  p: Chess;
  /** Nothing yet while the engine looks at a new position. */
  lines?: Line[];
  count: number;
  white: boolean;
  browse: Browse;
  /** The line that is on the big board right now. */
  playing?: string[];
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
        const line = sans(p, l.pv).slice(0, 10),
          to = ahead(p, l.pv);
        return (
          <button
            key={i}
            className="variation review-idea"
            title={"Depth " + l.depth}
            aria-current={l.pv === playing || undefined}
            onClick={() => browse("Engine line", l.pv)}
          >
            <Diagram {...look} p={to.p} last={to.last} />
            <span>
              <b>{display(l, white)}</b> <strong>{line[0]}</strong>
              <em>
                <span>{written(p, line.slice(0, to.count), 1)}</span>{" "}
                {written(p, line, to.count)}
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
  most,
  history,
  names,
  last,
  jump,
  ...look
}: Look & {
  keys?: Row[];
  /** How many boards there is room for. */
  most?: number;
  history: Chess[];
  /** Every move as a player writes it: "12... Nf6". */
  names: string[];
  last: string[];
  jump: (ply: number) => void;
}) {
  const list = places(keys, names.length, most);
  return (
    <div className={"review-stations" + (list.length > 3 ? " many" : "")}>
      {list.map((n) => {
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
/** The usual first moves, to play one with a click on an empty board. */
export function Openers({
  move,
  ...look
}: Look & { move: (m: string) => void }) {
  const p = position(INITIAL_FEN);
  return (
    <div className="review-stations">
      {openers.map((m) => (
        <button key={m} onClick={() => move(m)}>
          <Diagram {...look} p={ahead(p, [m]).p} last={m} />
          <span>
            <b>1. {sans(p, [m])[0]}</b>
          </span>
        </button>
      ))}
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
