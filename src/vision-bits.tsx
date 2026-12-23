// What the rounds of board vision have in common.
import { useEffect, useRef, type ReactNode } from "react";
import { Icon, type Theme as Skin } from "./art";
import { Guide } from "./coach";
import { isLight, type Sight } from "./vision";
export type RoundProps = {
  title: string;
  sight: Sight;
  skin: Skin;
  /** The board is seen from the black side. */
  flip: boolean;
  /** Keeps a finished round. */
  finish: (score: number) => void;
  leave: () => void;
  again: () => void;
};
/** The name of a square on its own color. */
export function Tile({
  square,
  skin,
  ok,
  children,
}: {
  square: string;
  skin: Skin;
  ok?: boolean;
  children?: ReactNode;
}) {
  const light = isLight(square);
  return (
    <span
      className={"vision-tile" + (ok === false ? " missed" : "")}
      style={{
        backgroundColor: light ? skin.light : skin.dark,
        color: light ? "#2c3327" : "#f6f8ef",
      }}
    >
      {square}
      {children}
    </span>
  );
}
/** A word across the board. */
export function Call({ text, next }: { text: string; next?: string }) {
  return (
    <div className="vision-call" role="status">
      <b>{text}</b>
      {next && <span aria-hidden>{next}</span>}
    </div>
  );
}
export function Title({ title, leave }: { title: string; leave: () => void }) {
  return (
    <div className="lesson-title">
      <button title="All exercises" onClick={leave}>
        <Icon name="back" />
      </button>
      <h2>{title}</h2>
    </div>
  );
}
export function Figures({ list }: { list: [string, ReactNode][] }) {
  return (
    <div className="outcome">
      {list.map(([name, value]) => (
        <div key={name}>
          <small>{name}</small>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}
const cheers = ["Well done.", "Good round.", "Nice work."];
export function Verdict({
  best,
  none,
  text,
}: {
  best: boolean;
  /** Not one answer was right. */
  none: boolean;
  text: string;
}) {
  const cheer = useRef(cheers[Math.floor(Math.random() * 3)]).current;
  return (
    <div className="say">
      <Guide mood={best ? "happy" : "calm"} />
      <div>
        <h3>{best ? "Your best yet!" : none ? "Not your round." : cheer}</h3>
        {text && <p>{text}</p>}
      </div>
    </div>
  );
}
/** A ring around the score of a round, with a line below it if there is one. */
export function Dial({
  score,
  share = 1,
  low,
  children,
}: {
  score: number;
  /** How much of the ring is left. */
  share?: number;
  low?: boolean;
  children?: ReactNode;
}) {
  const r = 54,
    around = 2 * Math.PI * r;
  return (
    <div className={"vision-dial" + (low ? " low" : "")}>
      <svg viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r={r} />
        {share > 0 && (
          <circle
            cx="60"
            cy="60"
            r={r}
            className="rest"
            strokeDasharray={around}
            strokeDashoffset={around * (1 - share)}
            transform="rotate(-90 60 60)"
          />
        )}
      </svg>
      <div>
        <b data-score={score}>{score}</b>
        {children && <span>{children}</span>}
      </div>
    </div>
  );
}
/** The latest rounds as bars. */
export function Rounds({ values }: { values: number[] }) {
  const list = values.slice(-12),
    top = Math.max(1, ...list);
  if (list.length < 2) return null;
  return (
    <div className="vision-rounds" aria-hidden>
      {list.map((v, i) => (
        <div key={i}>
          <small>{v}</small>
          {/* The number above the bar takes 20px. */}
          <i style={{ height: "calc((100% - 20px) * " + v / top + ")" }} />
        </div>
      ))}
    </div>
  );
}
export function Ends({ again, leave }: Pick<RoundProps, "again" | "leave">) {
  return (
    <>
      <button className="primary" autoFocus onClick={again}>
        Play again
      </button>
      <button className="outline" onClick={leave}>
        Done
      </button>
    </>
  );
}
/**
 * Enter goes on, also when the last click left the focus on some button. A
 * button that was reached with the keyboard does its own work.
 */
export function useEnter(go?: () => void) {
  useEffect(() => {
    if (!go) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat) return;
      if ((e.target as Element).matches?.("button:focus-visible")) return;
      e.preventDefault();
      go();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
}
