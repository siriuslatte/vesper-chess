// What the review says and counts: the coach's words, both players in
// numbers, and what the engine knows about a move.
import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { Chess } from "chessops/chess";
import { Icon } from "./art";
import { Badge } from "./badge";
import { Guide } from "./coach";
import { sans, type RecordGame } from "./game";
import { dated } from "./games";
import { Over, Rest, Row as Entry, Rows, Say, useFrame } from "./kit";
import type { Terms } from "./level";
import { written } from "./notation";
import { lasted, phases } from "./progress";
import { tell, type Recap } from "./recap";
import { average, ep, labels, rated, type Row } from "./review";
import { display, type Line } from "./shared";
import type { Study } from "./store";
import { dayOf } from "./tactics";
import { bits, lineOf } from "./talk";
export const tag = (g: RecordGame, s: string) =>
  g.headers.get(s) === "?" ? "" : g.headers.get(s) || "";
/** The day of a game. That of a pasted one is what its PGN knows. */
export const dateOf = (g: RecordGame, s: Study) =>
  dated(
    s.match || s.source ? dayOf(s.date).replaceAll("-", ".") : tag(g, "Date"),
  );
export const nameOf = (g: RecordGame, w: boolean) =>
  tag(g, w ? "White" : "Black") || (w ? "White" : "Black");
export const num = (p: Chess) =>
  p.fullmoves + (p.turn === "white" ? "." : "...");
export type Playback = {
  title: string;
  base: number[];
  moves: string[];
  step: number;
  auto: boolean;
  /** Where it stops by itself, when that is before the end. */
  stop?: number;
  /** A step of the coach, who stays beside the board while it plays. */
  guided?: boolean;
  /**
   * How the engine rates the line, whether White is to move in it, and how
   * many of its moves come before these.
   */
  score?: readonly [line: Line, white: boolean, before?: number];
  /** The suggestions the line was picked from, to go on to another one. */
  ideas?: Line[];
};
export type Browse = (
  label: string,
  moves: string[],
  offset?: number,
  step?: number,
) => void;
/** What the coach says. A move in it shows its position on the board. */
export function Said({
  text,
  r,
  browse,
  playing,
}: {
  text: string;
  r: Row;
  browse: Browse;
  /** The line on the big board right now, and how far it has come. */
  playing?: { moves: string[]; step: number };
}) {
  const list = bits(text);
  return list.map(({ text, of, n }, i) => {
    // A comma stays on the line of the move before it.
    const mark = (list[i - 1]?.of && text.match(/^[,.;:!?]+/)?.[0]) || "",
      stop =
        (of &&
          !list[i + 1]?.of &&
          list[i + 1]?.text.match(/^[,.;:!?]+/)?.[0]) ||
        "";
    if (!of) return text.slice(mark.length);
    const move = (
      <button
        key={i}
        className="said"
        aria-current={
          (playing?.step === n! + 1 &&
            playing.moves.join() === lineOf(r, of).join()) ||
          undefined
        }
        onClick={() =>
          browse(
            of === "b" ? "Best line" : of === "t" ? "Trap" : "Played line",
            lineOf(r, of),
            0,
            n! + 1,
          )
        }
      >
        {text}
      </button>
    );
    return stop ? (
      <span key={i} className="kept">
        {move}
        {stop}
      </span>
    ) : (
      move
    );
  });
}
/**
 * The coach on the game as a whole. The table below stays as it is, so the
 * story is as long as the window lets it be: what matters least goes first.
 */
export function Story({
  recap,
  end,
  open,
}: {
  recap: Recap;
  /** How the game ended, "Won by checkmate". */
  end: string;
  /** Goes to the move the story is about. */
  open: (r: Row) => void;
}) {
  const { key, title, parts } = recap,
    ref = useRef<HTMLParagraphElement>(null),
    // A larger window has room for more of it.
    frame = useFrame(),
    [cut, setCut] = useState<{ of: unknown; at: unknown; to: number }>(),
    most = cut?.of === parts && cut.at === frame ? cut.to : parts.length;
  useLayoutEffect(() => {
    const words = ref.current!.parentElement!;
    if (words.scrollHeight > words.clientHeight + 1 && most > 1)
      setCut({ of: parts, at: frame, to: most - 1 });
  });
  return (
    <Say
      who={
        <Guide
          mood={
            /^Lost/.test(end)
              ? "calm"
              : key?.label === "Brilliant"
                ? "wow"
                : key && !/^Won/.test(end)
                  ? "calm"
                  : "happy"
          }
        />
      }
      title={end || title}
    >
      <p ref={ref}>
        {!!end && (
          <>
            {key ? (
              <button className="said" onClick={() => open(key)}>
                {title}.
              </button>
            ) : (
              <b>{title}.</b>
            )}{" "}
          </>
        )}
        {tell(parts, most)}
      </p>
    </Say>
  );
}
/** Both players in numbers. A number opens the moves it counts. */
export function Tally({
  g,
  rows,
  complete,
  theirs,
  terms,
  you,
  about,
  details,
  choose,
  claim,
}: {
  g: RecordGame;
  rows: Row[];
  complete: boolean;
  /** Accuracy of White and Black on the site the game was played on. */
  theirs?: [number, number];
  /** How the game was played, for the game rating. */
  terms: () => Terms;
  you?: "white" | "black";
  /** When and how long it was played. */
  about: string;
  /** Opens everything else about the game. */
  details: () => void;
  /** Goes to a move with this label, of one side or of either. */
  choose: (label: string, side?: "White" | "Black") => void;
  /** Says who the student was, in a game that does not tell. */
  claim?: (side: "White" | "Black") => void;
}) {
  // The student comes first.
  const sides = you === "black" ? [false, true] : [true, false],
    of = (white: boolean) => rows.filter((r) => r.white === white),
    given = labels.filter((l) => rows.some((r) => r.label === l)),
    // The parts of the game both had enough moves in to be judged by.
    lived = complete
      ? phases.filter((name) =>
          sides.every((white) => lasted({ rows, white }, name)),
        )
      : [],
    // Every label at once leaves no room for them.
    more = given.length + lived.length < 12 ? lived : [];
  const pair = (
    title: string,
    value: (white: boolean) => string,
    hint?: string,
    size = "large",
  ) => (
    <div className={size} title={hint}>
      <i />
      <span>{title}</span>
      {sides.map((w) => (
        <b key={+w}>{value(w)}</b>
      ))}
    </div>
  );
  return (
    <div
      className="tally"
      style={{ "--count": given.length + more.length } as CSSProperties}
    >
      <div className="large">
        <i />
        <button
          className="about"
          title="Game details"
          aria-label={"Game details, " + about}
          onClick={details}
        >
          {about}
          <Icon name="more" />
        </button>
        {sides.map((w) => {
          const mine = !!you && w === (you === "white"),
            field = {
              className: mine ? "me" : "",
              children: mine ? "You" : nameOf(g, w),
            };
          return claim ? (
            <button
              key={+w}
              title={mine ? "This is not me" : "This is me"}
              onClick={() => claim(w ? "White" : "Black")}
              {...field}
            />
          ) : (
            <b key={+w} {...field} />
          );
        })}
      </div>
      {pair(complete ? "Accuracy" : "Accuracy so far", (w) =>
        average(rows, (x) => x.white === w),
      )}
      {theirs &&
        pair(
          "On Chess.com",
          (w) => theirs[w ? 0 : 1].toFixed(1),
          "The accuracy Chess.com gave this game in its own review.",
          "",
        )}
      {pair(
        "Game rating",
        // It needs the moves of both sides.
        (w) => (complete ? String(rated(rows, w, terms) ?? "—") : "…"),
        "Like on Chess.com: from both ratings and the accuracy. A game without ratings is judged by its moves.",
      )}
      <hr />
      {given.map((l) => (
        <div key={l}>
          <Badge name={l} />
          <button onClick={() => choose(l)}>{l}</button>
          {sides.map((w) => {
            const n = of(w).filter((r) => r.label === l).length;
            return (
              <button
                key={+w}
                disabled={!n}
                aria-label={n + " " + l + ", " + (w ? "White" : "Black")}
                onClick={() => choose(l, w ? "White" : "Black")}
              >
                {n}
              </button>
            );
          })}
        </div>
      ))}
      {!!more.length && (
        <>
          <hr />
          {more.map((name) =>
            pair(
              name,
              (w) => average(rows, (x) => x.white === w && x.phase === name),
              "Accuracy in this part of the game.",
              "",
            ),
          )}
        </>
      )}
    </div>
  );
}
/** How deep the engine has looked, for whoever wants to know. */
export function EngineDetails({
  r,
  p,
  browse,
  close,
}: {
  r: Row;
  p: Chess;
  browse: Browse;
  close: () => void;
}) {
  const fact = (name: string, value: ReactNode) => (
    <Entry note={value}>{name}</Entry>
  );
  return (
    <Over name="Engine details" title={r.info.name} close={close}>
      <Rest>
        {[r, ...(r.verification ? [r.verification] : [])].map((row) => (
          <div key={row.engine} className="rows">
            {row !== r && fact("Checked with", row.info.name)}
            {fact(
              "Given away",
              (row.loss * 100).toFixed(1) +
                "%" +
                (row.uncertain ? ", not certain" : ""),
            )}
            {fact(
              "Runs on",
              [row.info.device, row.info.backend, row.info.network]
                .filter(Boolean)
                .join(", "),
            )}
            {(
              [
                ["Best line", row.best],
                ["Played line", row.actual],
                ["Second choice", row.second],
              ] as const
            ).map(
              ([name, line]) =>
                line && (
                  <div className="depth" key={name}>
                    <Rows>
                      <Entry
                        lead={display(line, row.white)}
                        note={
                          "Depth " +
                          line.depth +
                          " · " +
                          line.nodes.toLocaleString("en") +
                          " positions · " +
                          (ep(line, row.engine) * 100).toFixed(1) +
                          "%"
                        }
                        press={() => {
                          close();
                          browse(name, line.pv);
                        }}
                      >
                        {name}
                      </Entry>
                    </Rows>
                    <p>{written(p, sans(p, line.pv).slice(0, 8))}</p>
                  </div>
                ),
            )}
          </div>
        ))}
      </Rest>
    </Over>
  );
}
