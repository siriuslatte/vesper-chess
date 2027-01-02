// Moves on the screen, written as on every score sheet: "1. d4 d6".
import { Fragment, type ReactNode, type Ref } from "react";
import { pairs } from "./notation";
import "./score.css";
type Props = {
  /** The position before the first move. */
  first: { turn: "white" | "black"; fullmoves: number };
  count: number;
  /** One move, by its place in the list. */
  cell: (i: number) => ReactNode;
};
/** How high one row is, for the list it scrolls in. */
export const turn = "calc(var(--half) * 2 / 3)";
/** A whole game: a row for each number, White on the left, Black on the right. */
export function ScoreSheet({
  first,
  count,
  cell,
  below,
}: Props & {
  /** What stands below the row of a move, such as the lines beside it. */
  below?: (i: number) => ReactNode;
}) {
  return pairs(first, count).map(({ n, white, black }) => (
    <Fragment key={n}>
      <div className="turn">
        <small>{n}.</small>
        {white === undefined ? <span>…</span> : cell(white)}
        {black !== undefined && cell(black)}
      </div>
      {white !== undefined && below?.(white)}
      {black !== undefined && below?.(black)}
    </Fragment>
  ));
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
      <span className="pair" key={n}>
        <small>{n + (white === undefined ? "..." : ".")}</small>
        {white !== undefined && cell(white)}
        {black !== undefined && cell(black)}
      </span>
    ))}
  </div>
);
