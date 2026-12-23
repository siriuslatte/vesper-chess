import { Icon, type Theme } from "./art";
import { Guide } from "./coach";
import { Badge, colorOf } from "./badge";
import { average, ep, labels, rated, type Row } from "./review";
import type { Terms } from "./level";
import { moodOf, verdicts } from "./voice";
import "./review.css";
import { mainTrace, sans, type RecordGame } from "./game";
import { explain, type Story } from "./explain";
import { display, type Line } from "./shared";
import type { Study } from "./store";
import { dayOf } from "./tactics";
import { Ways } from "./ways";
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
/** The first thoughts of the coach, as far as they fit in a summary. */
function short(text: string, limit = 130) {
  let out = "";
  for (const part of text.split(/(?<=[a-zA-Z0-9#+][.!?]) (?=[A-Za-z])/)) {
    if (out && out.length + part.length > limit) break;
    out += (out ? " " : "") + part;
  }
  return out;
}
export function Summary({
  rows,
  g,
  jump,
  you,
}: {
  rows: Row[];
  g: RecordGame;
  jump: (i: number) => void;
  /** The side of the player the coach is talking to. */
  you?: "white" | "black";
}) {
  const worst = rows.reduce((a, b) => (b.loss > a.loss ? b : a), rows[0]);
  const star = rows.find((r) => r.label === "Brilliant"),
    key = star || (worst.loss > 0.05 ? worst : undefined);
  const { history, nodes } = mainTrace(g);
  const move = key && num(history[key.i]) + " " + nodes[key.i].data.san;
  return (
    <div className="talk brief">
      <Guide mood={star ? "wow" : key ? "calm" : "happy"} />
      <div className="bubble">
        <div className="bubble-head">
          {key && <Badge name={key.label} />}
          <h2>
            {star
              ? "Best moment: " + move
              : key
                ? "Turning point: " + move
                : "A steady game"}
          </h2>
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
        <p>
          {key
            ? short(
                explain(
                  history[key.i],
                  key,
                  nodes[key.i - 1]?.data.san,
                  undefined,
                  undefined,
                  you,
                ).why,
              )
            : "No serious mistakes from either side."}
        </p>
      </div>
    </div>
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
/** Accuracy in each part of the game, for the Info tab. */
export function Phases({ rows }: { rows: Row[] }) {
  return ["Opening", "Middlegame", "Endgame"].map((phase) => {
    const own = [true, false].map((white) =>
      average(rows, (r) => r.phase === phase && r.white === white),
    );
    return rows.filter((r) => r.phase === phase).length >= 4 ? (
      <div key={phase}>
        <dt>{phase} accuracy</dt>
        <dd>{own.join(" / ")}</dd>
      </div>
    ) : null;
  });
}
export type Playback = {
  title: string;
  base: number[];
  moves: string[];
  step: number;
  auto: boolean;
  /** How the engine rates the line, and whether White is to move in it. */
  score?: readonly [Line, boolean];
  /** The suggestions the line was picked from, to go on to another one. */
  ideas?: Line[];
};
type CoachPosition = {
  r: Row;
  p: Chess;
  browse: (label: string, moves: string[], offset?: number) => void;
};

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
}: CoachPosition & {
  story: Story;
  lastBook: boolean;
  theme: Theme;
  flip: boolean;
}) {
  const actual = sans(p, r.actual.pv),
    best = sans(p, r.best.pv),
    v = r.verification,
    score = display(r.actual, r.white);
  return (
    <>
      <div className="talk">
        <Guide mood={moodOf(r.label)} />
        <div className="bubble">
          <div className="bubble-head">
            <Badge name={r.label} />
            <h2>
              {actual[0]}{" "}
              {r.forced && r.label === "Best"
                ? "is forced"
                : lastBook
                  ? "is the last book move"
                  : verdicts[r.label]}
            </h2>
            <span className={"eval" + (score.startsWith("−") ? " dark" : "")}>
              {score}
            </span>
          </div>
          <p>{story.why}</p>
        </div>
      </div>
      {story.better && (
        <button
          className="better"
          onClick={() => browse("Best line", r.best.pv)}
        >
          <Badge name="Best" />
          <span>{story.better}</span>
          <Icon name="play" size={14} />
        </button>
      )}
      <Ways {...{ r, p, browse, theme, flip }} />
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
                    {sans(p, line.pv).slice(0, 6).join(" ")}
                  </button>
                ),
            )}
          </div>
        ))}
      </details>
    </>
  );
}
