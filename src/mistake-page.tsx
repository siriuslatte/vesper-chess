// The Mistakes page of the Progress room: every kind of mistake, how often it
// comes up over time, and the boards of the chosen one.
import { useEffect, useMemo, useState } from "react";
import { Icon } from "./art";
import { Diagram } from "./board";
import { Guide } from "./coach";
import type { Mine, PageProps } from "./games";
import { judged, ledger, study, type Line } from "./ledger";
import { written } from "./pace";
import { RoomIcon } from "./rooms";
import { fitting, ranges, stretch, type Range } from "./trends";
import {
  examples,
  invite,
  kinds,
  practice,
  training,
  type Kind,
} from "./weakness";
import "./trends.css";
import "./mistake-page.css";
// Kept while the app runs, so a look at a game leads back to the same view.
let last: { range?: Range; kind?: Kind } = {};
const each = (n: number) => (n && n < 0.05 ? "<0.1" : n.toFixed(1));
const day = (g: Mine) =>
  new Date(g.date).toLocaleDateString("en", { day: "numeric", month: "short" });
/** Whether the causes in these games are known. The first look finds them. */
function useStudied(games: Mine[]) {
  // A month of games is done before anything is drawn.
  const first = useMemo(() => study(games, 40), [games]),
    [ready, tell] = useState<Mine[]>();
  useEffect(() => {
    if (first) return;
    let timer = 0;
    const go = () => {
      if (study(games, 12)) tell(games);
      else timer = window.setTimeout(go);
    };
    go();
    return () => clearTimeout(timer);
  }, [first, games]);
  return first || ready === games;
}
function Trend({ way }: { way: Line["trend"] }) {
  return (
    way && <em className={way}>{way === "better" ? "Better" : "Worse"}</em>
  );
}
function Slices({ values, most }: { values: number[]; most: number }) {
  return (
    <span className="mistakes-slices" aria-hidden>
      {values.map((v, i) => (
        <i key={i} style={{ height: v ? 8 + (92 * v) / most + "%" : 0 }} />
      ))}
    </span>
  );
}
export function MistakePage({ games, theme, go, open }: PageProps) {
  const [view, setView] = useState(last),
    set = (patch: typeof last) => {
      last = { ...view, ...patch };
      setView(last);
    };
  const range = view.range || fitting(games),
    list = useMemo(() => {
      const { from } = stretch(range);
      return judged(games).filter((g) => g.date >= from);
    }, [games, range]),
    ready = useStudied(list),
    x = useMemo(() => (ready ? ledger(list) : undefined), [ready, list]);
  const bar = (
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
      {x && (
        <span className="mistakes-span">
          {x.games.length} games · {day(x.games[0])} – {day(x.games.at(-1)!)}
        </span>
      )}
    </div>
  );
  if (!x || !(x.lines.length + x.rest.count)) {
    const waiting = games.findLast((g) => !g.rows.length);
    return (
      <div className="mistakes">
        {bar}
        <div className="card trends-none">
          <Guide mood={x ? "happy" : "calm"} />
          <b>
            {!ready
              ? "Looking through your games…"
              : x
                ? "Not one costly mistake in these games."
                : waiting
                  ? "Review a few games and I’ll sort your mistakes."
                  : "A few more games and I’ll sort your mistakes."}
          </b>
          {ready &&
            !x &&
            (waiting ? (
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
            ))}
        </div>
      </div>
    );
  }
  const most = Math.max(
      ...[...x.lines, x.rest].flatMap((l) => l.slices),
      0.001,
    ),
    w = x.lines.find((l) => l.kind === view.kind) || x.lines[0],
    more = w && training(w),
    hit = w ? w.counts.filter(Boolean).length : 0;
  return (
    <div className="mistakes">
      {bar}
      <div className="mistakes-body">
        <div className="card mistakes-list">
          <h2>Per game</h2>
          {x.lines.map((l) => (
            <button
              key={l.kind}
              data-kind={l.kind}
              aria-pressed={l === w}
              onClick={() => set({ kind: l.kind })}
            >
              <span>{l.name}</span>
              <Trend way={l.trend} />
              <Slices values={l.slices} most={most} />
              <b>{each(l.cases.length / x.games.length)}</b>
            </button>
          ))}
          {x.rest.count > 0 && (
            <div className="mistakes-rest">
              <span>Other mistakes</span>
              <Trend way={x.rest.trend} />
              <Slices values={x.rest.slices} most={most} />
              <b>{each(x.rest.count / x.games.length)}</b>
            </div>
          )}
        </div>
        <div className="mistakes-side">
          {w && (
            <div className="card mistakes-one">
              <h3>{w.name}</h3>
              <p>
                {w.cases.length} {w.cases.length === 1 ? "time" : "times"} in{" "}
                {hit} of {x.games.length} games
              </p>
              <div className="mistakes-boards" key={w.kind}>
                {examples(w).map((c) => {
                  const g = x.games.find((g) => g.id === c.game)!;
                  return (
                    <button
                      key={c.id}
                      aria-label={written(g, c.i) + " against " + g.foe}
                      onClick={() => open(g.id, c.i + 1)}
                    >
                      <Diagram
                        p={c.p}
                        theme={theme}
                        flip={!c.white}
                        last={c.last}
                        marks={c.marks}
                      />
                      <span>
                        <b>{written(g, c.i)}</b> {g.foe}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="row">
                <button className="primary" onClick={() => go(practice(w))}>
                  {invite(w)} <Icon name="arrow" />
                </button>
                <button className="outline" onClick={() => go(more!.go)}>
                  <RoomIcon name={more!.icon} />
                  {more!.name}
                </button>
              </div>
            </div>
          )}
          {x.never.length > 0 && (
            <div className="card mistakes-never">
              <h2>Not seen</h2>
              <div>
                {x.never.map((k) => (
                  <span key={k}>{kinds[k]}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
