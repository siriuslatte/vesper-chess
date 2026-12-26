// The overview of the Progress room: accuracy and rating from game to game,
// and where the points of a stretch of games went.
import { useDeferredValue, useMemo, useState } from "react";
import { Icon, Piece } from "./art";
import { Badge, colorOf } from "./badge";
import { Spark } from "./bits";
import { Diagram } from "./board";
import { Chart, Columns, Delta, Tally, type Dot } from "./chart";
import { Guide } from "./coach";
import type { Mine, PageProps } from "./games";
import { steady } from "./scales";
import { describe } from "./shelf";
import { speedName } from "./sync";
import {
  compared,
  fitting,
  frame,
  labelled,
  measured,
  narrow,
  options,
  parts,
  pools,
  ranges,
  ratingName,
  settle,
  slices,
  spots,
  whole,
  type Choice,
  type Metric,
  type Part,
  type Range,
} from "./trends";
import "./trends.css";
type View = { range?: Range; metric: Metric; choice: Choice; pool?: string };
// Kept while the app runs, so a look at a game leads back to the same view.
let last: View = { metric: "accuracy", choice: whole };
/** No games yet, for the first picture of the page. */
const none: Mine[] = [];
const date = (at: number, year = false) =>
  new Date(at).toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
  });
const word = (g: Mine) =>
  g.score === 1 ? "won" : g.score === 0 ? "lost" : g.score ? "drawn" : "";
const shown = (metric: Metric, value: number) =>
  metric === "accuracy" ? value.toFixed(1) : String(Math.round(value));
const filters: [keyof Choice, string, string][] = [
  ["side", "Color", "Both colors"],
  ["speed", "Speed", "Any speed"],
  ["family", "Opening", "Any opening"],
  ["foe", "Opponent", "People and bots"],
];
export function TrendPage({ games, theme, book, me, go, open }: PageProps) {
  const [view, setView] = useState(last),
    set = (patch: Partial<View>) => {
      last = { ...view, ...patch };
      setView(last);
    };
  const offered = useMemo(() => options(games), [games]),
    known = useMemo(() => measured(games), [games]),
    choice = settle(view.choice, offered),
    range = view.range || fitting(games),
    metric = known.includes(view.metric) ? view.metric : known[0];
  const picked = useMemo(
    () => narrow(games, choice),
    [games, choice.side, choice.speed, choice.family, choice.foe],
  );
  const x = useMemo(() => {
    const now = Date.now(),
      { list, sum, was } = compared(picked, range, now, games[0]?.date),
      { from, to } = frame(list, range, now),
      cut = (value: (l: Mine[]) => number) => slices(list, from, to, 12, value);
    return {
      list,
      sum,
      was,
      from,
      to,
      played: cut((l) => l.length),
      marks: list.flatMap((g) => g.accuracy ?? []).slice(-15),
      blunders: cut((l) => {
        const done = l.filter((g) => g.rows.length);
        return done.length
          ? done.reduce(
              (s, g) =>
                s +
                g.rows.filter(
                  (r) => r.white === g.white && r.label === "Blunder",
                ).length,
              0,
            ) / done.length
          : 0;
      }),
      labels: labelled(list),
      kinds: pools(list),
      rating: ratingName(pools(games)),
    };
  }, [games, picked, range]);
  // The page stands before the accuracy of every phase is worked out.
  const seen = useDeferredValue(x.list, none),
    split = useMemo(() => parts(x.list, seen === x.list), [x.list, seen]);
  const pool = x.kinds.find((p) => p.id === view.pool) || x.kinds[0];
  const { dots, line } = useMemo(() => {
    const list = metric ? spots(x.list, metric, pool?.id) : [];
    return {
      dots: list.map((p): Dot => ({
        id: p.g.id,
        at: p.at,
        value: p.value,
        tone: word(p.g),
        name: [
          date(p.at),
          [word(p.g), "against", p.g.foe].filter(Boolean).join(" "),
          shown(metric, p.value),
        ].join(", "),
      })),
      // A rating is a running average already. Single games are not.
      line: metric === "elo" ? list : list.length > 5 ? steady(list) : [],
    };
  }, [x.list, metric, pool?.id]);
  if (!games.length || !known.length)
    return (
      <div className="trends-blank card">
        <Someday />
        <Guide />
        <b>
          {games.length
            ? "Your games are here. Let’s look at one together."
            : "Play me a game and I’ll start drawing your curve."}
        </b>
        <div className="row">
          {games.length ? (
            <button
              className="primary"
              onClick={() => go({ room: "review", id: games.at(-1)!.id })}
            >
              Review a game <Icon name="arrow" />
            </button>
          ) : (
            <button className="primary" onClick={() => go({ room: "bots" })}>
              Play a bot <Icon name="arrow" />
            </button>
          )}
          <button
            className="outline"
            onClick={() => go({ room: "library", tab: "all" })}
          >
            Open the library
          </button>
        </div>
      </div>
    );
  const narrowed = Object.values(choice).some(Boolean),
    names: Record<Metric, string> = {
      accuracy: "Accuracy",
      rating: "Game rating",
      elo: x.rating,
    };
  const { sum, was } = x,
    waiting = [...x.list].reverse().find((g) => !g.rows.length),
    // These games are there, and nobody has looked at them yet.
    unseen = !dots.length && metric !== "elo" && waiting;
  function tip(id: string) {
    const g = x.list.find((g) => g.id === id)!,
      card = describe(g.s, book, me);
    return (
      <>
        <Diagram p={card.p} theme={theme} flip={!g.white} last={card.last} />
        <div>
          <strong>
            {shown(metric, metric === "elo" ? g.elo! : g[metric]!)}
          </strong>
          <b>
            {word(g) && <i className={word(g)} />}
            <span>{g.foe}</span>
            {g.foeElo && <small>{g.foeElo}</small>}
          </b>
          {g.opening && <small className="opening">{g.opening}</small>}
          <small>
            {date(g.date, true)}
            {g.speed && " · " + speedName[g.speed]}
          </small>
        </div>
      </>
    );
  }
  return (
    <div className="trends">
      <div className="trends-bar">
        <div className="trends-switch">
          {ranges.map(([id, name]) => (
            <button
              key={id}
              aria-pressed={id === range}
              onClick={() => set({ range: id })}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="trends-filters">
          {filters.map(
            ([k, label, all]) =>
              offered[k].length > 0 && (
                <select
                  key={k}
                  aria-label={label}
                  className={choice[k] ? "set" : ""}
                  value={choice[k]}
                  onChange={(e) =>
                    set({ choice: { ...choice, [k]: e.target.value } })
                  }
                >
                  <option value="">{all}</option>
                  {offered[k].map(([value, name]) => (
                    <option key={value} value={value}>
                      {name}
                    </option>
                  ))}
                </select>
              ),
          )}
          {narrowed && (
            <button className="clear" onClick={() => set({ choice: whole })}>
              Clear
            </button>
          )}
        </div>
      </div>
      <div className="trends-tiles">
        <div className="card" data-tile="games">
          <small>Games</small>
          <b>
            {sum.games}
            <Delta now={sum.games} was={was.games} />
          </b>
          <Columns values={x.played} />
        </div>
        <div className="card" data-tile="score">
          <small>Score</small>
          <b>
            {sum.score === undefined ? "—" : Math.round(sum.score) + "%"}
            <Delta now={sum.score} was={was.score} good="up" />
          </b>
          <Tally sum={sum} />
        </div>
        <div className="card" data-tile="accuracy">
          <small>Accuracy</small>
          <b>
            {sum.accuracy === undefined ? "—" : sum.accuracy.toFixed(1)}
            <Delta now={sum.accuracy} was={was.accuracy} good="up" digits={1} />
          </b>
          {sum.accuracy !== undefined && <Spark values={x.marks} />}
        </div>
        <div className="card" data-tile="blunders">
          <small>Blunders per game</small>
          <b>
            {sum.blunders === undefined ? "—" : sum.blunders.toFixed(1)}
            <Delta
              now={sum.blunders}
              was={was.blunders}
              good="down"
              digits={1}
            />
          </b>
          {sum.blunders !== undefined && <Columns values={x.blunders} />}
        </div>
      </div>
      <div className="card trends-chart">
        <div className="trends-head">
          <div className="trends-switch">
            {known.map((m) => (
              <button
                key={m}
                data-metric={m}
                aria-pressed={m === metric}
                onClick={() => set({ metric: m })}
              >
                {names[m]}
              </button>
            ))}
          </div>
          {metric === "elo" && (
            <div className="trends-pools">
              {x.kinds.map((p) => (
                <button
                  key={p.id}
                  aria-pressed={p.id === pool.id}
                  onClick={() => set({ pool: p.id })}
                >
                  {p.name}
                  <b>{p.last}</b>
                  {p.games > 1 && (
                    <Delta now={p.last} was={p.first} good="up" />
                  )}
                </button>
              ))}
            </div>
          )}
          <div className="trends-key">
            <span>
              <i className="won" />
              Won
            </span>
            {sum.drawn > 0 && (
              <span>
                <i className="drawn" />
                Drawn
              </span>
            )}
            <span>
              <i className="lost" />
              Lost
            </span>
          </div>
        </div>
        {dots.length ? (
          <Chart
            {...{ dots, line, tip }}
            from={x.from}
            to={x.to}
            exact={metric === "elo"}
            bounds={metric === "accuracy" ? [0, 100] : [0, 4000]}
            least={metric === "accuracy" ? 30 : 200}
            name={names[metric] + " by game"}
            open={(id) => open(id)}
          />
        ) : (
          <div className="trends-none">
            <Guide />
            <b>
              {!sum.games
                ? "No games of yours in here."
                : metric === "elo"
                  ? "No rating in these games."
                  : unseen
                    ? "I haven’t looked at these games yet."
                    : "These games are too short to judge."}
            </b>
            {unseen ? (
              <button
                className="primary"
                onClick={() => go({ room: "review", id: unseen.id })}
              >
                Review a game <Icon name="arrow" />
              </button>
            ) : (
              <button
                className="outline"
                onClick={() => set({ range: "all", choice: whole })}
              >
                Show all games
              </button>
            )}
          </div>
        )}
      </div>
      {x.labels.length > 0 ? (
        <div className="trends-foot">
          <div className="card">
            <h2>Accuracy</h2>
            <div className="trends-parts">
              {split.map((list) => (
                <div key={list[0].id}>
                  {list.map((p) => (
                    <PartBar key={p.id} p={p} />
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <h2>Moves per game</h2>
            <Labels list={x.labels} />
          </div>
        </div>
      ) : (
        dots.length > 0 && (
          <div className="card trends-more">
            <Guide />
            <b>
              {waiting
                ? "Review a few of these and I’ll show you where the points go."
                : "A few more games and I’ll show you where the points go."}
            </b>
            {waiting ? (
              <button
                className="primary"
                onClick={() => go({ room: "review", id: waiting.id })}
              >
                Review a game <Icon name="arrow" />
              </button>
            ) : (
              <button className="primary" onClick={() => go({ room: "bots" })}>
                Play a bot <Icon name="arrow" />
              </button>
            )}
          </div>
        )
      )}
    </div>
  );
}
/** The chart as it will look one day, faint and without a number. */
function Someday() {
  return (
    <svg viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden>
      {[60, 130, 200, 270, 340].map((y) => (
        <path key={y} d={"M0 " + y + "H1000"} />
      ))}
      <path
        className="trends-dream"
        d="M0 356C110 344 160 306 260 322S420 374 520 354 690 296 770 226 900 124 1000 64"
      />
    </svg>
  );
}
function Meter({ value }: { value?: number }) {
  return (
    <div className="track" aria-hidden>
      <i style={{ width: (value || 0) + "%" }} />
    </div>
  );
}
function PartBar({ p }: { p: Part }) {
  return (
    <div
      className="trends-part"
      title={p.games + (p.games === 1 ? " game" : " games")}
    >
      <span>
        {p.id === "white" && <Piece k="K" />}
        {p.id === "black" && <Piece k="k" />}
        {p.name}
      </span>
      <Meter value={p.value} />
      <b>{p.value === undefined ? "—" : Math.round(p.value)}</b>
    </div>
  );
}
/** One column for every move label, over its icon. */
function Labels({ list }: { list: ReturnType<typeof labelled> }) {
  const most = Math.max(...list.map((l) => l.each), 0.001);
  return (
    <div className="trends-labels">
      {list.map((l) => (
        <div key={l.name} title={l.name}>
          <b>
            {l.each >= 9.95 || !l.each
              ? Math.round(l.each)
              : l.each < 0.05
                ? "<0.1"
                : l.each.toFixed(1)}
          </b>
          <i
            style={{
              height: (100 * l.each) / most + "%",
              background: colorOf(l.name),
            }}
          />
          <Badge name={l.name} />
        </div>
      ))}
    </div>
  );
}
