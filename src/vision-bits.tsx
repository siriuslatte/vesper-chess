// What the drills have in common: "What hangs here?", "Tactic or not?" and the
// rounds of Board vision.
import { useRef, type ReactNode } from "react";
import { Icon, type Theme as Skin } from "./art";
import { Columns, Squares } from "./chart";
import { Track, type Mark } from "./kit";
import type { Sight } from "./vision";
import "./drills.css";
export type RoundProps = {
  sight: Sight;
  skin: Skin;
  /** The board is seen from the black side. */
  flip: boolean;
  /** Keeps a finished round. */
  finish: (score: number) => void;
  leave: () => void;
  again: () => void;
  /** The rows of all exercises. */
  list: ReactNode;
};
/**
 * A field of ink with a number in it, as long as there is something left of
 * it, and another number beside it.
 */
export const Gauge = ({
  share,
  low,
  still,
  small,
  beside,
  children,
}: {
  /** How much is left. */
  share: number;
  /** Nearly nothing is. */
  low?: boolean;
  /** It stands still for a while. */
  still?: boolean;
  /** Half as high. */
  small?: boolean;
  beside: ReactNode;
  children: ReactNode;
}) => (
  <div
    className="gauge"
    data-small={small || undefined}
    data-low={low || undefined}
    data-still={still || undefined}
  >
    <div>
      <b>{children}</b>
      <span>
        <i style={{ width: 100 * share + "%" }} />
      </span>
    </div>
    <p>{beside}</p>
  </div>
);
/** The clock of a round and the points so far. */
export function Clock({
  left,
  of,
  score,
  unit,
  ...look
}: {
  /** In milliseconds, as the whole round. */
  left: number;
  of: number;
  /** Nothing before it begins. */
  score?: number;
  /** What is counted, for one of them. */
  unit: string;
  still?: boolean;
  small?: boolean;
}) {
  const rest = Math.ceil(left / 1000);
  return (
    <Gauge
      {...look}
      share={left / of}
      low={rest <= 10}
      beside={
        score !== undefined && (
          <>
            <b data-score={score}>{score}</b> {unit + (score === 1 ? "" : "s")}
          </>
        )
      }
    >
      <span role="timer">
        {Math.floor(rest / 60) + ":" + String(rest % 60).padStart(2, "0")}
      </span>
    </Gauge>
  );
}
/** What is asked or played, large enough to read it beside the board. */
export const Call = ({
  before,
  children,
}: {
  before?: string;
  children: string;
}) => (
  <h1 className="call">
    {before}
    <span className="vision-call" role="status">
      <b>{children}</b>
    </span>
  </h1>
);
/** How it went so far, ten at a time. */
export function Results({
  marks,
  size = Infinity,
  now,
}: {
  marks: boolean[];
  /** How many there are, when that is known. */
  size?: number;
  /** The next one is on the board. */
  now: boolean;
}) {
  const at = marks.length - +!now,
    from = 10 * Math.floor(Math.max(0, Math.min(at, size - 1)) / 10),
    list = Array.from({ length: Math.min(10, size - from) }, (_, i): Mark => {
      const ok = marks[from + i];
      return ok
        ? "right"
        : ok === false
          ? "wrong"
          : now && from + i === at
            ? "now"
            : "";
    });
  return (
    <Track
      marks={list}
      label={marks.filter(Boolean).length + " of " + marks.length + " right"}
    >
      {(i) =>
        list[i] === "right" ? (
          <Icon name="check" />
        ) : (
          list[i] === "wrong" && <Icon name="close" />
        )
      }
    </Track>
  );
}
const cheers = ["Well done.", "Good round.", "Nice work."];
/** What the coach says to a result. */
export function useVerdict(best: boolean, none: boolean) {
  const cheer = useRef(cheers[Math.floor(Math.random() * 3)]).current;
  return best ? "Your best yet!" : none ? "Not your round." : cheer;
}
/** Rounds to show beside each other. One alone says nothing. */
const latest = (values: number[] = []) =>
  values.length > 1 ? values.slice(-12) : [];
/** The latest rounds in the panel, this one at the end. */
export function Rounds({ values }: { values?: number[] }) {
  const list = latest(values),
    top = Math.max(1, ...list);
  return (
    !!list.length && (
      <div
        className="vision-rounds"
        role="img"
        aria-label={"Your last rounds: " + list.join(", ")}
      >
        {list.map((v, i) => (
          <div key={i}>
            <small>{v}</small>
            <i style={{ height: (70 * v) / top + "%" }} />
          </div>
        ))}
        {Array.from({ length: 12 - list.length }, (_, i) => (
          <span key={i} />
        ))}
      </div>
    )
  );
}
/** The same in the place of the board, which is empty without them. */
export function Past({ values, most }: { values?: number[]; most?: number }) {
  const list = latest(values),
    name = "Your last rounds";
  if (!list.length) return <Squares />;
  if (list.length <= 8)
    return (
      <Columns
        {...{ name, most }}
        list={list.map((value) => ({ name: "", value }))}
      />
    );
  // There are not enough files for so many, so two of them share one.
  const from = Math.floor((16 - list.length) / 2),
    top = most ?? Math.max(1, ...list);
  return (
    <Squares>
      <div className="columns" role="list" aria-label={name}>
        {list.map((v, i) => (
          <div
            key={i}
            role="listitem"
            className={((from + i) >> 1) % 2 ? "on-light" : "on-dark"}
            style={{ left: (from + i) * 6.25 + "%", width: "6.25%" }}
          >
            <div>
              <span>
                <i style={{ height: (100 * v) / top + "%" }} />
              </span>
              <small>{v}</small>
            </div>
          </div>
        ))}
      </div>
    </Squares>
  );
}
