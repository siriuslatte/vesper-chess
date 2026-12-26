import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon, type Theme } from "./art";
import { Guide } from "./coach";
import { Badge, colorOf } from "./badge";
import { average, ep, labels, rated, type Row } from "./review";
import type { Terms } from "./level";
import { moodOf, verdicts } from "./voice";
import "./review.css";
import { mainTrace, sans, type RecordGame } from "./game";
import { tell, type Recap } from "./recap";
import { bits, lineOf, type Talk } from "./talk";
import { written } from "./notation";
import { display, type Line } from "./shared";
import type { Study } from "./store";
import { dayOf } from "./tactics";
import { Ways } from "./ways";
import { Diagram } from "./board";
import type { Memory } from "./memory";
import type { Step } from "./steps";
import type { Chess } from "chessops/chess";
export const tag = (g: RecordGame, s: string) =>
  g.headers.get(s) === "?" ? "" : g.headers.get(s) || "";
/** "Nov 22, 2026", or as much of the date as the PGN of a pasted game knows. */
export function dateOf(g: RecordGame, s: Study) {
  const date =
    s.match || s.source ? dayOf(s.date).replaceAll("-", ".") : tag(g, "Date");
  return /^\d{4}\.\d\d\.\d\d$/.test(date)
    ? new Date(date.replaceAll(".", "-") + "T12:00").toLocaleDateString("en", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : date.replaceAll(".??", "");
}
export const nameOf = (g: RecordGame, w: boolean) =>
  tag(g, w ? "White" : "Black") || (w ? "White" : "Black");
export const num = (p: Chess) =>
  p.fullmoves + (p.turn === "white" ? "." : "...");
/** The coach on the game as a whole. */
export function Summary({
  recap,
  jump,
}: {
  recap: Recap;
  jump: (i: number) => void;
}) {
  const { key, title, parts } = recap,
    ref = useRef<HTMLDivElement>(null),
    [height, setHeight] = useState(0),
    [cut, setCut] = useState<{ of: unknown; at: number; to: number }>(),
    most = cut?.of === parts && cut.at === height ? cut.to : parts.length;
  // The report below stays in view, so the story is as long as the window lets
  // it be. What matters least goes first.
  useLayoutEffect(() => {
    const room = ref.current!.closest<HTMLElement>(".content")!;
    if (room.scrollHeight > room.clientHeight + 1 && most > 1)
      setCut({ of: parts, at: height, to: most - 1 });
  }, [parts, height, most]);
  useEffect(() => {
    const room = ref.current!.closest<HTMLElement>(".content")!,
      watch = new ResizeObserver(() =>
        setHeight(room.clientHeight * 1e4 + room.clientWidth),
      );
    watch.observe(room);
    return () => watch.disconnect();
  }, []);
  return (
    <div className="talk brief told" ref={ref}>
      <Guide
        mood={key?.label === "Brilliant" ? "wow" : key ? "calm" : "happy"}
      />
      <div className="bubble">
        <div className="bubble-head">
          {key && <Badge name={key.label} />}
          <h2>{title}</h2>
          {key && (
            <button
              className="listen"
              title="Go to this move"
              onClick={() => jump(key.i + 1)}
            >
              <Icon name="arrow" size={19} />
            </button>
          )}
        </div>
        <p>{tell(parts, most)}</p>
      </div>
    </div>
  );
}
/**
 * How a comment gets into the room it has: 0 as it is, 1 in smaller letters,
 * and 2 for one that is longer still. That one is as large as the others and
 * scrolls, with the boards whole below it.
 */
function useFit(what: string) {
  const ref = useRef<HTMLDivElement>(null),
    [height, setHeight] = useState(0),
    [found, find] = useState({ what, height, fit: 0 }),
    fit = found.what === what && found.height === height ? found.fit : 0;
  const roomOf = () => ref.current!.closest<HTMLElement>(".content")!;
  useLayoutEffect(() => {
    roomOf().scrollTop = 0;
  }, [what]);
  useLayoutEffect(() => {
    const room = roomOf();
    // The engine details are opened to be scrolled to.
    if (room.querySelector("details[open]")) return;
    if (fit < 2 && room.scrollHeight > room.clientHeight + 1)
      find({ what, height, fit: fit + 1 });
  }, [what, height, fit]);
  useEffect(() => {
    const room = roomOf(),
      watch = new ResizeObserver(() =>
        setHeight(room.clientHeight * 1e4 + room.clientWidth),
      );
    watch.observe(room);
    return () => watch.disconnect();
  }, []);
  return { ref, fit };
}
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
  return bits(text).map(({ text, of, n }, i) =>
    of ? (
      <button
        key={i}
        className="said-move"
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
    ) : (
      text
    ),
  );
}
export function Overview({
  g,
  rows,
  complete,
  theirs,
  terms,
  choose,
}: {
  g: RecordGame;
  rows: Row[];
  complete: boolean;
  /** How the game was played, for the game rating. */
  terms: () => Terms;
  /** Accuracy of White and Black on the site the game was played on. */
  theirs?: [number, number];
  choose: (label: string) => void;
}) {
  const sides = [rows.filter((r) => r.white), rows.filter((r) => !r.white)];
  const own = (f: (rows: Row[], white: boolean) => string) =>
    [true, false].map((white) => f(rows, white));
  const pair = (title: string, values: string[], hint?: string) => (
    <div className="row-line" title={hint}>
      <span>{title}</span>
      <span className="tile">{values[0]}</span>
      <span className="tile black">{values[1]}</span>
    </div>
  );
  return (
    <>
      <div className="sheet">
        <div className="heads">
          <b title={nameOf(g, true)}>{nameOf(g, true)}</b>
          <b title={nameOf(g, false)}>{nameOf(g, false)}</b>
        </div>
        {pair(
          complete ? "Accuracy" : "Accuracy so far",
          own((r, white) => average(r, (x) => x.white === white)),
        )}
        {theirs &&
          pair(
            "On Chess.com",
            theirs.map((x) => x.toFixed(1)),
            "The accuracy Chess.com gave this game in its own review.",
          )}
        {labels.map((l) => {
          const [left, right] = sides.map(
            (x) => x.filter((r) => r.label === l).length,
          );
          const count = (n: number) => (
            <strong
              className={n ? "" : "none"}
              style={n ? { color: colorOf(l) } : undefined}
            >
              {n}
            </strong>
          );
          return (
            <button
              key={l}
              disabled={!left && !right}
              onClick={() => choose(l)}
            >
              <span>{l}</span>
              {count(left)}
              <Badge name={l} />
              {count(right)}
            </button>
          );
        })}
        {pair(
          "Game rating",
          own((r, white) =>
            complete ? String(rated(r, white, terms) ?? "—") : "…",
          ),
          "Like on Chess.com: from both ratings and the accuracy. A game without ratings is judged by its moves.",
        )}
      </div>
    </>
  );
}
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
  /** How the engine rates the line, and whether White is to move in it. */
  score?: readonly [Line, boolean];
  /** The suggestions the line was picked from, to go on to another one. */
  ideas?: Line[];
};
type Browse = (
  label: string,
  moves: string[],
  offset?: number,
  step?: number,
) => void;
type CoachPosition = { r: Row; p: Chess; browse: Browse };

export function CoachActions({
  r,
  p,
  browse,
  retry,
  next,
}: CoachPosition & { retry: () => void; next?: () => void }) {
  const reply = sans(p, r.actual.pv)[1],
    answer = r.threat || reply?.match(/[x+#]/) ? "Threat" : "Reply";
  return (
    <div className="row actions coach-actions">
      {r.loss > 0.02 && (
        <button className="outline" onClick={retry}>
          <Icon name="undo" size={15} />
          Retry
        </button>
      )}
      {(r.threat || (reply && r.loss > 0.02)) && (
        <button
          onClick={() =>
            browse(answer, r.threat ? r.threat.pv : r.actual.pv.slice(1), 1)
          }
        >
          {answer}
        </button>
      )}
      <button onClick={() => browse("Best line", r.best.pv)}>Best line</button>
      {next && (
        <button className="primary" onClick={next}>
          Next <Icon name="arrow" size={18} />
        </button>
      )}
    </div>
  );
}

export function Coach({
  r,
  p,
  browse,
  story,
  lastBook,
  theme,
  flip,
  steps,
  at,
  go,
  point,
  playing,
  memory,
  whom,
  visit,
}: CoachPosition & {
  story: Talk;
  lastBook: boolean;
  theme: Theme;
  flip: boolean;
  /** What there is to go through, or nothing for a move that needs no more. */
  steps: Step[];
  at: number;
  go: (n: number) => void;
  /** Shows a move of a step on the board. */
  point: Browse;
  playing?: { moves: string[]; step: number };
  /** What the coach remembers of earlier games, shown in the last step. */
  memory?: Memory;
  /** The opponent of an earlier game. */
  whom: (game: string) => string;
  visit: (game: string, i: number) => void;
}) {
  const actual = sans(p, r.actual.pv),
    best = sans(p, r.best.pv),
    v = r.verification,
    step = steps[at],
    after = step?.id === "better",
    lesson = step?.id === "habit",
    boards = lesson ? memory?.cases : undefined,
    score = display(after ? r.best : r.actual, r.white),
    { ref, fit } = useFit(r.i + (step?.id || "") + story.why);
  return (
    <>
      {!!steps.length && (
        <div className="coach-steps" role="tablist" aria-label="Steps">
          {steps.map((x, i) => (
            <button
              key={x.id}
              role="tab"
              aria-selected={i === at}
              data-seen={i < at || undefined}
              onClick={() => go(i)}
            >
              {x.name}
            </button>
          ))}
        </div>
      )}
      <div
        className={"talk brief told" + (step ? " in-steps" : "")}
        data-fit={fit || undefined}
        ref={ref}
      >
        <Guide
          mood={
            after || (lesson && memory?.good)
              ? "happy"
              : lesson
                ? "calm"
                : moodOf(r.label)
          }
        />
        <div className="bubble" key={step?.id}>
          <div className="bubble-head">
            {lesson ? (
              <Icon name="bulb" size={22} />
            ) : (
              <Badge name={after ? "Best" : r.label} />
            )}
            <h2>
              {lesson ? step.name : after ? best[0] : actual[0]}{" "}
              {lesson
                ? ""
                : after
                  ? "was stronger"
                  : r.forced && r.label === "Best"
                    ? "is forced"
                    : lastBook
                      ? "is the last book move"
                      : verdicts[r.label]}
            </h2>
            {!lesson && (
              <span className={"eval" + (score.startsWith("−") ? " dark" : "")}>
                {score}
              </span>
            )}
          </div>
          <p>
            {step ? (
              <>
                {lesson && memory && memory.text + " "}
                <Said text={step.text} browse={point} {...{ r, playing }} />
              </>
            ) : (
              <Said text={story.why} {...{ r, browse }} />
            )}
          </p>
        </div>
      </div>
      {!!boards?.length && (
        <div className="coach-memory">
          {boards.map((x) => (
            <button
              key={x.id}
              title="Open this game"
              onClick={() => visit(x.game, x.i)}
            >
              <Diagram
                p={x.p}
                theme={theme}
                flip={!x.white}
                last={x.last}
                marks={x.marks}
              />
              <span>{whom(x.game)}</span>
            </button>
          ))}
        </div>
      )}
      {!step && story.better && (
        <div className="better">
          <Badge name="Best" />
          <p>
            <Said text={story.better} {...{ r, browse }} />
          </p>
        </div>
      )}
      {!step && story.tip && (
        <div className="better habit">
          <Icon name="bulb" size={21} />
          <p>{story.tip}</p>
        </div>
      )}
      {!boards?.length && <Ways {...{ r, p, browse, theme, flip }} />}
      <details className="evidence">
        <summary>Engine details</summary>
        <div className="compare">
          <div>
            Played <b>{actual[0]}</b>
            <strong>{display(r.actual, r.white)}</strong>
          </div>
          <div>
            Best <b>{best[0]}</b>
            <strong>{display(r.best, r.white)}</strong>
          </div>
        </div>
        {[r, ...(v ? [v] : [])].map((row) => (
          <div key={row.engine}>
            <p>
              {row.info.name} · {row.info.backend} · {row.info.network}
              <br />
              {row.info.device}
            </p>
            <p>
              {row.label} · {(row.loss * 100).toFixed(2)} percentage points lost{" "}
              {row.uncertain ? " · Low confidence" : ""}
            </p>
            {[row.best, row.actual, row.second].map(
              (line, i) =>
                line && (
                  <button
                    key={i}
                    className="variation"
                    onClick={() =>
                      browse(
                        ["Best line", "Played line", "Second choice"][i],
                        line.pv,
                      )
                    }
                  >
                    {["Best", "Played", "Second"][i]} ·{" "}
                    {display(line, row.white)} ·{" "}
                    {(ep(line, row.engine) * 100).toFixed(1)}%
                    <small>
                      Depth {line.depth} · {line.nodes} nodes · TB {line.tb} ·{" "}
                      {line.wdl ? "W/D/L " + line.wdl.join("/") : "No WDL"}
                    </small>
                    {written(p, sans(p, line.pv).slice(0, 6))}
                  </button>
                ),
            )}
          </div>
        ))}
      </details>
    </>
  );
}
