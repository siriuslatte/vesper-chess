// The Mistakes page of the Progress room: every kind of mistake, how often it
// comes up, and the positions of the chosen one on the board.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Beginning, Board } from "./board";
import { Columns, Spark, Squares } from "./chart";
import { Guide } from "./coach";
import type { Mine, PageProps } from "./games";
import { Rest, Row, Say, Seg, Stage } from "./kit";
import { judged, ledger, sliced, study, type Line as Kept } from "./ledger";
import { written } from "./pace";
import { below } from "./scales";
import { each, kept, Onward, Turn, useArrows, Views } from "./trend-page";
import { fitting, ranges, stretch, type Range } from "./trends";
import {
  examples,
  invite,
  kinds,
  practice,
  said,
  training,
  type Kind,
} from "./weakness";
type View = {
  range?: Range;
  kind?: Kind;
  /** The position on the board, by its id. */
  at?: string;
  /** Columns over time in the place of the board. */
  look?: "" | "time";
};
// Kept while the app runs, so a look at a game leads back to the same view.
let last: View = {};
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
const Trend = ({ way }: { way: Kept["trend"] }) =>
  way && (
    <span className={way === "better" ? "good" : "bad"}>
      {way === "better" ? "Better" : "Worse"}
    </span>
  );
export function MistakePage({ games, theme, go, open, topics }: PageProps) {
  const [view, setView] = useState(last),
    set = (patch: View) => {
      last = { ...view, ...patch };
      setView(last);
    };
  const range = view.range || fitting(games),
    list = useMemo(() => {
      const { from } = stretch(range);
      return judged(games).filter((g) => g.date >= from);
    }, [games, range]),
    ready = useStudied(list),
    x = useMemo(() => (ready ? ledger(list) : undefined), [ready, list]),
    lines = x?.lines || [],
    w = lines.find((l) => l.kind === view.kind) || lines[0],
    cases = useMemo(() => (w ? examples(w, w.cases.length) : []), [w]),
    at = Math.max(
      0,
      cases.findIndex((c) => c.id === view.at),
    ),
    c = cases[at],
    over = useMemo(() => {
      const n = w?.counts.length || 0;
      // Two, four or eight columns fill the board.
      return w && n > 3 ? sliced(w.counts, n > 15 ? 8 : n > 7 ? 4 : 2) : [];
    }, [w]),
    time = view.look === "time" && over.length > 1;
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    box.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "nearest" });
  }, [w]);
  useArrows(["ArrowUp", "ArrowDown"], lines.indexOf(w), lines.length, (i) =>
    set({ kind: lines[i].kind, at: undefined }),
  );
  const top = (
    <>
      {topics}
      <Seg
        label="Range"
        value={range}
        options={ranges}
        choose={(range) => set({ range })}
      />
    </>
  );
  const { from } = stretch(range),
    // Only a game of this stretch can change what the page says.
    waiting = games.findLast((g) => !g.rows.length && g.date >= from),
    days =
      x &&
      "from " + kept(day(x.games[0])) + " to " + kept(day(x.games.at(-1)!));
  if (!ready)
    return (
      <Stage name="trends mistakes" field={<Squares />}>
        {top}
        <Say title="Looking through your games…" least={4} />
        <Rest label="Mistakes">{null}</Rest>
      </Stage>
    );
  if (!x || !(lines.length + x.rest.count))
    return (
      <Stage name="trends mistakes" field={<Beginning theme={theme} />}>
        {top}
        <Say
          who={<Guide mood={x ? "happy" : "calm"} />}
          title={
            x
              ? "Not one costly mistake"
              : waiting
                ? "Too few reviews"
                : "Too few games"
          }
        >
          {x
            ? "In " + x.games.length + " games, " + days + "."
            : waiting
              ? "Review a few games and I’ll sort your mistakes."
              : "A few more games and I’ll sort your mistakes."}
        </Say>
        <div className="acts">
          <Onward waiting={waiting} go={go} />
        </div>
      </Stage>
    );
  const g = c && x.games.find((g) => g.id === c.game)!,
    count = x.games.length,
    rate = (n: number) => each(n / count) + " a game",
    hit = w ? w.counts.filter(Boolean).length : 0,
    often =
      w &&
      (w.cases.length === 1
        ? "Once in " + count + " games"
        : w.cases.length + " times in " + hit + " of " + count + " games"),
    more = w && training(w);
  return (
    <Stage
      name="trends mistakes"
      field={
        !w ? (
          <Squares />
        ) : time ? (
          <Columns
            name={w.name + " per game"}
            list={over.map((value, i) => ({
              name: day(x.games[Math.round((i * count) / over.length)]),
              value,
            }))}
            most={below(over)}
            show={each}
          />
        ) : (
          <Board
            key={c.id}
            grid={c.p.board}
            pos={c.p}
            theme={theme}
            flip={!c.white}
            last={c.last}
            marks={c.marks}
            // A missed chance shows the move before it, which was not theirs.
            badge={
              (c.p.turn === "white") === c.white
                ? undefined
                : g.rows.find((r) => r.i === c.i)?.label
            }
          />
        )
      }
    >
      {top}
      <Say
        who={<Guide mood={w?.trend === "better" ? "happy" : "calm"} />}
        title={w ? "You " + said[w.kind] : "No clear pattern"}
        least={4}
        foot={
          w && (
            <>
              {over.length > 0 && (
                <Views
                  label="Picture"
                  value={time ? "time" : ""}
                  options={[
                    ["", "Positions"],
                    ["time", "Over time"],
                  ]}
                  choose={(look) => set({ look: look as View["look"] })}
                />
              )}
              {!time && cases.length > 1 && (
                <Turn
                  at={at}
                  count={cases.length}
                  to={(i) => set({ at: cases[i].id })}
                >
                  {at + 1} of {cases.length}
                </Turn>
              )}
            </>
          )
        }
      >
        {w
          ? often +
            (time
              ? ", " + days + "."
              : ". Here with " +
                kept(written(g, c.i)) +
                " against " +
                g.foe +
                ".")
          : x.rest.count +
            (x.rest.count === 1 ? " mistake in " : " mistakes in ") +
            count +
            " games, and none of the usual ones."}
      </Say>
      <Rest label="Mistakes" ref={box}>
        {lines.map((l) => (
          <Row
            key={l.kind}
            data-kind={l.kind}
            on={l === w}
            lead={l.cases.length}
            note={l.trend ? <Trend way={l.trend} /> : rate(l.cases.length)}
            title={l.trend && rate(l.cases.length)}
            press={() => set({ kind: l.kind, at: undefined })}
          >
            {l.name}
          </Row>
        ))}
        {/* Nothing to choose, so its line over time is in the row. */}
        {x.rest.count > 0 && (
          <Row
            lead={x.rest.count}
            title={rate(x.rest.count)}
            note={
              <>
                <Spark values={x.rest.slices} />
                {x.rest.trend ? (
                  <Trend way={x.rest.trend} />
                ) : (
                  rate(x.rest.count)
                )}
              </>
            }
          >
            Other mistakes
          </Row>
        )}
        {x.never.map((k) => (
          <div key={k} className="entry soft">
            <span className="lead">0</span>
            {kinds[k]}
          </div>
        ))}
      </Rest>
      <div className="acts">
        {w ? (
          <>
            <button
              title={written(g, c.i) + " against " + g.foe}
              onClick={() => open(c.game, c.i + 1)}
            >
              Open game
            </button>
            <button onClick={() => go(more!.go)}>{more!.name}</button>
            <button className="go" onClick={() => go(practice(w))}>
              {invite(w)}
            </button>
          </>
        ) : (
          <Onward waiting={waiting} go={go} />
        )}
      </div>
    </Stage>
  );
}
