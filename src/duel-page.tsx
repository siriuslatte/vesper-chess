// The Opponents page of the Progress room: the student next to the people they
// played, the games that turned around, and what a loss or a late hour does.
import { useMemo, useState } from "react";
import { Icon } from "./art";
import { Badge } from "./badge";
import { Diagram } from "./board";
import { Guide } from "./coach";
import { duel, turns, type Pair, type Turn } from "./duel";
import { INITIAL_FEN, replay } from "./game";
import type { PageProps } from "./games";
import { flagged, written } from "./pace";
import { inWords, rhythm, type Contrast } from "./rhythm";
import { speedName } from "./sync";
import {
  fitting,
  narrow,
  options,
  ranges,
  settle,
  stretch,
  whole,
  type Choice,
  type Range,
} from "./trends";
import "./trends.css";
import "./duel-page.css";
// Kept while the app runs, so a look at a game leads back to the same view.
let last: { range?: Range; foe: Choice["foe"] } = { foe: "" };
const took = (s: number) => (s < 9.95 ? s.toFixed(1) : Math.round(s)) + " s";
const percent = (x: number) => Math.round(100 * x) + "%";
/** One number of both sides, growing out from its name in the middle. */
function Versus({
  name,
  pair,
  most,
  say,
}: {
  name: string;
  pair: Pair;
  most: number;
  say: (n: number) => string;
}) {
  const wide = (n: number) => Math.min(100, (100 * n) / most) + "%";
  return (
    <div className="duel-row" title={pair.games + " games"}>
      <b>{say(pair.me)}</b>
      <div className="me">
        <i style={{ width: wide(pair.me) }} />
      </div>
      <span>{name}</span>
      <div>
        <i style={{ width: wide(pair.foe) }} />
      </div>
      <b>{say(pair.foe)}</b>
    </div>
  );
}
const few = (n: number) =>
  n >= 9.95 || !n ? Math.round(n) : n < 0.05 ? "<0.1" : n.toFixed(1);
function Labels({
  list,
}: {
  list: NonNullable<ReturnType<typeof duel>>["labels"];
}) {
  const most = Math.max(...list.flatMap((l) => [l.me, l.foe]), 0.001);
  return (
    <div className="duel-labels">
      {list.map((l) => (
        <div
          key={l.name}
          title={l.name}
          aria-label={
            l.name + ": you " + few(l.me) + ", opponents " + few(l.foe)
          }
          role="img"
        >
          <small className="me">{few(l.me)}</small>
          <small>{few(l.foe)}</small>
          <div>
            <i className="me" style={{ height: (100 * l.me) / most + "%" }} />
            <i style={{ height: (100 * l.foe) / most + "%" }} />
          </div>
          <Badge name={l.name} />
        </div>
      ))}
    </div>
  );
}
/** All the games of one sort: how many went well, three boards, every link. */
function Turned({
  id,
  title,
  list,
  good,
  bad,
  pick,
  none,
  theme,
  open,
}: {
  id: string;
  title: string;
  list: Turn[];
  /** What the two outcomes are called. */
  good: string;
  bad: string;
  /** The outcome worth a look: wins that got away, losses that did not come. */
  pick: boolean;
  none: string;
} & Pick<PageProps, "theme" | "open">) {
  const well = list.filter((x) => x.good).length,
    looks = [...list]
      .reverse()
      .sort((a, b) => +(b.good === pick) - +(a.good === pick))
      .slice(0, 3);
  const name = (x: Turn) =>
    x.g.foe + " · " + (x.good ? good : flagged(x.g) ? "Lost on time" : bad);
  return (
    <div className="card duel-turns" data-turns={id}>
      <div className="duel-head">
        <h2>{title}</h2>
        {list.length > 0 && (
          <span>
            <b>{well}</b> of {list.length} {good.toLowerCase()}
          </span>
        )}
      </div>
      {list.length ? (
        <>
          <div className="duel-boards">
            {looks.map((x) => (
              <button
                key={x.g.id}
                aria-label={name(x)}
                onClick={() => open(x.g.id, x.i)}
              >
                <Shot x={x} theme={theme} />
                <span>
                  <i className={x.good ? "good" : "bad"} />
                  {x.g.foe}
                </span>
              </button>
            ))}
          </div>
          <div className="duel-strip">
            {list.slice(-40).map((x) => (
              <button
                key={x.g.id}
                className={x.good ? "good" : "bad"}
                title={name(x)}
                aria-label={name(x) + ", " + written(x.g, x.i)}
                onClick={() => open(x.g.id, x.i)}
              />
            ))}
          </div>
        </>
      ) : (
        <p>{none}</p>
      )}
    </div>
  );
}
function Shot({ x, theme }: { x: Turn } & Pick<PageProps, "theme">) {
  const { g, i } = x,
    p = useMemo(
      () =>
        replay({
          fen: g.s.pgn.match(/\[FEN "([^"]+)"\]/)?.[1] || INITIAL_FEN,
          moves: g.ucis.slice(0, i),
        }).p,
      [g, i],
    );
  return <Diagram p={p} theme={theme} flip={!g.white} last={g.ucis[i - 1]} />;
}
function Habit({ kind, c }: { kind: "loss" | "late"; c: Contrast }) {
  const rows = [
    [kind === "loss" ? "After a loss" : "After ten", c.here, c.games[0]],
    [kind === "loss" ? "After a win or draw" : "Earlier", c.there, c.games[1]],
  ] as const;
  return (
    <div className="card duel-habit" data-habit={kind}>
      <div className="duel-head">
        <h2>{kind === "loss" ? "The next game" : "Late in the evening"}</h2>
        <span>
          {[c.speed && speedName[c.speed], c.bots && "Bots"]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      {rows.map(([name, value, games]) => (
        <div key={name} className="duel-mark">
          <span>
            {name} <small>{games} games</small>
          </span>
          <div className="track" aria-hidden>
            <i style={{ width: value + "%" }} />
          </div>
          <b>{value.toFixed(1)}</b>
        </div>
      ))}
      <div className="duel-say">
        <Guide mood={c.way === "up" ? "happy" : "calm"} />
        <p>{inWords(kind, c)}</p>
      </div>
    </div>
  );
}
export function DuelPage({ games, theme, go, open }: PageProps) {
  const [view, setView] = useState(last),
    set = (patch: Partial<typeof last>) => {
      last = { ...view, ...patch };
      setView(last);
    };
  const offered = useMemo(() => options(games).foe, [games]),
    range = view.range || fitting(games),
    foe = offered.some(([v]) => v === view.foe) ? view.foe : "";
  const x = useMemo(() => {
    const { from } = stretch(range),
      list = narrow(games, { ...whole, foe }).filter((g) => g.date >= from);
    return { d: duel(list), ...turns(list) };
  }, [games, range, foe]);
  // Habits take all the games there are, or there would never be enough.
  const habits = useMemo(() => rhythm(games), [games]);
  const { d } = x,
    waiting = games.findLast((g) => !g.rows.length),
    slow = d?.spent && 1.15 * Math.max(d.spent.me, d.spent.foe);
  return (
    <div className="duel">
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
          {offered.length > 0 && (
            <select
              aria-label="Opponent"
              className={foe ? "set" : ""}
              value={foe}
              onChange={(e) => set({ foe: e.target.value as Choice["foe"] })}
            >
              <option value="">People and bots</option>
              {offered.map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </select>
          )}
          {d && (
            <div className="duel-key">
              <span className="me">You</span>
              <span>Opponents</span>
            </div>
          )}
        </div>
      </div>
      {!d ? (
        <div className="card trends-none">
          <Guide />
          <b>
            {waiting
              ? "Review a few games and I’ll hold you against your opponents."
              : "A few more games and I’ll hold you against your opponents."}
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
      ) : (
        <>
          <div className="duel-pair">
            <div className="card duel-rows">
              <Versus
                name="Accuracy"
                pair={d.accuracy}
                most={100}
                say={(n) => n.toFixed(1)}
              />
              {d.phases.map((p) => (
                <Versus
                  key={p.name}
                  name={p.name}
                  pair={p}
                  most={100}
                  say={(n) => n.toFixed(1)}
                />
              ))}
              {d.spent && (
                <Versus
                  name="Per move"
                  pair={d.spent}
                  most={slow || 1}
                  say={took}
                />
              )}
              {d.left && (
                <Versus
                  name="Clock left"
                  pair={d.left}
                  most={1}
                  say={percent}
                />
              )}
            </div>
            <div className="card duel-moves">
              <h2>Moves per game</h2>
              <Labels list={d.labels} />
            </div>
          </div>
          <div className="duel-pair even">
            <Turned
              id="won"
              title="Won positions"
              list={x.won}
              good="Won"
              bad="Got away"
              pick={false}
              none="You were never clearly winning in these games."
              {...{ theme, open }}
            />
            <Turned
              id="lost"
              title="Lost positions"
              list={x.lost}
              good="Saved"
              bad="Lost"
              pick
              none="You were never clearly lost in these games."
              {...{ theme, open }}
            />
          </div>
          {(habits.loss || habits.late) && (
            <div className="duel-pair even">
              {habits.loss && <Habit kind="loss" c={habits.loss} />}
              {habits.late && <Habit kind="late" c={habits.late} />}
            </div>
          )}
        </>
      )}
    </div>
  );
}
