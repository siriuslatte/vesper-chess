// Moves on the screen, written as on every score sheet: "1. d4 d6".
import type { ReactNode, Ref } from "react";
import { pairs } from "./notation";
import "./score.css";
type Props = {
  /** The position before the first move. */
  first: { turn: "white" | "black"; fullmoves: number };
  count: number;
  /** One move, by its place in the list. */
  cell: (i: number) => ReactNode;
};
/** A whole game: a row for each number, White on the left, Black on the right. */
export function ScoreSheet({
  first,
  count,
  cell,
  empty = 0,
  className = "",
}: Props & {
  /** Rows of a sheet that waits for its first move. */
  empty?: number;
  className?: string;
}) {
  return (
    <div className={"score-sheet " + className}>
      {pairs(first, count).map(({ n, white, black }) => (
        <div className="score-row" key={n}>
          <small>{n}.</small>
          {white === undefined ? <span>…</span> : cell(white)}
          {black !== undefined && cell(black)}
        </div>
      ))}
      {!count &&
        Array.from({ length: empty }, (_, i) => (
          <div className="score-row blank" key={i} aria-hidden>
            <small>{i + 1}.</small>
          </div>
        ))}
    </div>
  );
}
/** A short line in running text. A number and its two moves stay together. */
export const MoveLine = ({
  first,
  count,
  cell,
  className = "strip",
  ref,
}: Props & { className?: string; ref?: Ref<HTMLDivElement> }) => (
  <div className={className} ref={ref}>
    {pairs(first, count).map(({ n, white, black }) => (
      <div className="pair" key={n}>
        <small>{n + (white === undefined ? "..." : ".")}</small>
        {white !== undefined && cell(white)}
        {black !== undefined && cell(black)}
      </div>
    ))}
  </div>
);
