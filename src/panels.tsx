import { useState } from "react";
import { Icon } from "./art";
import { Guide } from "./coach";
import { Badge, colorOf } from "./badge";
import { average, ep, labels, notable, rated, type Row } from "./review";
import { moodOf, verdicts } from "./voice";
import "./review.css";
import { mainTrace, sans, type RecordGame } from "./game";
import { explain, type Story } from "./explain";
import { display, type Line } from "./shared";
import type { Chess } from "chessops/chess";
export const tag = (g: RecordGame, s: string) =>
  g.headers.get(s) === "?" ? "" : g.headers.get(s) || "";
export const nameOf = (g: RecordGame, w: boolean) =>
  tag(g, w ? "White" : "Black") || (w ? "White" : "Black");
export const num = (p: Chess) =>
  p.fullmoves + (p.turn === "white" ? "." : "...");
export function Graph({
  rows,
  total,
  cursor,
  jump,
}: {
  rows: Row[];
  total: number;
  cursor: number;
  jump: (i: number) => void;
}) {
  const [hover, set] = useState(-1);
  const x = (n: number) => Math.max(0, Math.min(100, (n * 100) / total));
  const y = (line: Line, w: boolean) =>
    50 -
    (w ? 1 : -1) *
      46 *
      (line.mate ? Math.sign(line.mate) : Math.tanh((line.cp || 0) / 350));
  const points = rows.map((r, i) => [x(i + 1), y(r.actual, r.white)]),
    at = hover >= 0 ? hover : cursor;
  if (!rows.length) return null;
  points.unshift([0, y(rows[0].best, rows[0].white)]);
  const a = points[at],
    r = rows[at - 1],
    v = r ? display(r.actual, r.white) : display(rows[0].best, rows[0].white);
  return (
    <div className="timeline">
      <div className="timeline-label">
        <b>Evaluation</b>
        <span>
          {a ? (
            <>
              <strong>{v}</strong>{" "}
              <small>· {at ? `Ply ${at} of ${total}` : "Start"}</small>
            </>
          ) : (
            <small>Awaiting review for this move</small>
          )}
        </span>
      </div>
      <div
        className="chart"
        role="slider"
        tabIndex={0}
        aria-label="Evaluation timeline"
        aria-valuemin={0}
        aria-valuemax={rows.length}
        aria-valuenow={Math.min(cursor, rows.length)}
        onKeyDown={(e) => {
          const target: Record<string, number> = {
            ArrowLeft: cursor - 1,
            ArrowRight: cursor + 1,
            ArrowDown: cursor - 1,
            ArrowUp: cursor + 1,
            Home: 0,
            End: rows.length,
          };
          if (!Object.hasOwn(target, e.key)) return;
          e.preventDefault();
          e.stopPropagation();
          set(-1);
          jump(Math.max(0, Math.min(rows.length, target[e.key])));
        }}
        onMouseLeave={() => set(-1)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          set(
            Math.min(
              rows.length,
              Math.max(
                0,
                Math.round((total * (e.clientX - rect.x)) / rect.width),
              ),
            ),
          );
        }}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          jump(
            Math.min(
              rows.length,
              Math.round(((e.clientX - box.x) * total) / box.width),
            ),
          );
        }}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <polygon
            points={
              points.map((t) => t.join(",")).join(" ") +
              " " +
              x(rows.length) +
              ",100 0,100"
            }
            className="chart-fill"
          />
          <path
            d="M0 50H100"
            stroke="var(--line-bright)"
            strokeWidth="1"
            strokeDasharray="1 1"
          />
          <polyline
            points={points.map((t) => t.join(",")).join(" ")}
            stroke="var(--green)"
            vectorEffect="non-scaling-stroke"
            strokeWidth="2"
            fill="none"
          />
        </svg>
        {rows.map(
          (r, i) =>
            notable.includes(r.label) && (
              <i
                key={i}
                style={{
                  left: x(i + 1) + "%",
                  top: points[i + 1][1] + "%",
                  background: colorOf(r.label),
                }}
              />
            ),
        )}
        {a && <div className="cursor" style={{ left: a[0] + "%" }} />}
      </div>
    </div>
  );
}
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
  known,
  choose,
}: {
  g: RecordGame;
  rows: Row[];
  complete: boolean;
  /** The rating of White and of Black, where it is known. */
  known?: (number | undefined)[];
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
            <strong className={n ? "" : "none"} style={{ color: colorOf(l) }}>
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
            complete
              ? rated(r, (x) => x.white === white, known?.[white ? 0 : 1])
              : "…",
          ),
          "The level each player showed in this one game: their own rating, moved by how well they played.",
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
  const reply = sans(p, r.actual.pv)[1];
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
            r.threat
              ? browse("Threat", r.threat.pv, 1)
              : browse("Reply", r.actual.pv.slice(1), 1)
          }
        >
          {r.threat || reply?.match(/[x+#]/) ? "Show threat" : "Show reply"}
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
}: CoachPosition & {
  story: Story;
  lastBook: boolean;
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
      {r.acceptance && (
        <button
          className="line"
          onClick={() => browse("If they take", r.acceptance!)}
        >
          If they take · {sans(p, r.acceptance).slice(0, 5).join(" ")}
          <Icon name="play" />
        </button>
      )}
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
