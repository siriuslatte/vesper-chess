// The Time page of the Progress room: where the clock goes, and which mistakes
// came from rushing.
import { useMemo, useState, type ReactNode } from "react";
import { Badge } from "./badge";
import { Beginning, Board } from "./board";
import { Columns, Squares, Tip } from "./chart";
import { Guide } from "./coach";
import { mainTrace, sans } from "./game";
import type { Mine, PageProps } from "./games";
import { Over, Rest, Row, Rows, Say, Seg, Stage } from "./kit";
import { formatTime } from "./match";
import type { Speed } from "./online";
import {
  byPace,
  byPhase,
  course,
  FEW,
  kinds,
  longest,
  lows,
  people,
  rushed,
  thinks,
  timed,
  TROUBLE,
  written,
  type Low,
  type Point,
  type Think,
} from "./pace";
import { below, curve } from "./scales";
import { describe } from "./shelf";
import { speedName } from "./sync";
import { moodOf } from "./voice";
import "./reports.css";
type Kind = Speed | "all";
/** The rows of the page. What they say is beside them on the board. */
type Topic = "left" | "phase" | "pace" | "low" | "rush" | "long";
/** What was looked at last, so a visit to a game does not lose the place. */
const place: { speed?: Kind; topic?: Topic; at?: number; move?: string } = {};
/** One move of one game. A review that ends puts the lists in another order. */
const idOf = (m: Think | Low) => m.g.id + ":" + m.i;
const names = { ...speedName, all: "All" };
const paceNames = { fast: "Fast", normal: "Normal", slow: "Slow" };
/** The labels of a move that cost something. */
const wrong = ["Inaccuracy", "Mistake", "Miss", "Blunder"];
const percent = (x: number) => Math.round(x * 100) + "%";
const clock = (s: number) => formatTime(s * 1000);
/** How long a think took: "4.2 s", "38 s" or "1:27". No move takes no time. */
const took = (s: number) =>
  s >= 59.5
    ? clock(Math.round(s))
    : s < 0.05
      ? "<1 s"
      : (s < 9.95 && s % 1 ? s.toFixed(1) : Math.round(s)) + " s";
/** How little was left in a game, "Gale, 0:12 left". */
const lowName = (l: Low) =>
  l.g.foe + ", " + (l.flagged ? "lost on time" : clock(l.seconds) + " left");
const mean = (list: Think[]) =>
  list.reduce((s, t) => s + t.spent, 0) / list.length;
/** A short list shows four of them, the long one a hundred at most. */
const SOME = 4,
  MOST = 100;
export function TimeReport(props: PageProps) {
  const { games, topics, theme, go } = props;
  const all = useMemo(() => timed(games), [games]),
    speeds = useMemo(() => kinds(all), [all]);
  // Seconds mean little across speeds, so the page starts with the usual one.
  const [picked, pick] = useState(place.speed);
  const speed: Kind | undefined = (
    picked === "all" ? speeds.length > 1 : speeds.some(([k]) => k === picked)
  )
    ? picked
    : [...speeds].sort((a, b) => b[1] - a[1])[0]?.[0];
  const list = useMemo(
    () => (speed === "all" ? all : all.filter((g) => g.speed === speed)),
    [all, speed],
  );
  if (!speed)
    return (
      <Stage name="reports time" field={<Beginning theme={theme} />}>
        {topics}
        <Say who={<Guide mood="happy" />} title="Play a game with a clock">
          I’ll show you where your time goes.
        </Say>
        <div className="acts">
          <button onClick={() => go({ room: "library", tab: "all" })}>
            Library
          </button>
          <button className="go" onClick={() => go({ room: "bots" })}>
            Play a bot
          </button>
        </div>
      </Stage>
    );
  const kept: [Kind, number][] =
    speeds.length > 1 ? [...speeds, ["all", all.length]] : speeds;
  return (
    <Report
      key={speed}
      {...props}
      list={list}
      head={
        <>
          {topics}
          {kept.length > 1 ? (
            <Seg
              label="Speed"
              value={speed}
              options={kept.map(
                ([k, n]) =>
                  [
                    k,
                    <>
                      {names[k]}
                      <i>{n}</i>
                    </>,
                  ] as const,
              )}
              choose={(k) => {
                place.at = place.move = undefined;
                pick((place.speed = k));
              }}
            />
          ) : (
            <div className="head">
              <h2>
                {all.length} {names[speed].toLowerCase()}{" "}
                {all.length > 1 ? "games" : "game"}
              </h2>
            </div>
          )}
        </>
      }
    />
  );
}
function Report({
  list,
  head,
  me,
  theme,
  book,
  go,
  open,
}: PageProps & { list: Mine[]; head: ReactNode }) {
  const x = useMemo(() => {
    const own = list.flatMap((g) => thinks(g).filter((t) => t.mine)),
      foes = people(list).flatMap((g) => thinks(g).filter((t) => !t.mine)),
      low = lows(list);
    return {
      line: course(list),
      own: mean(own),
      foes: foes.length ? mean(foes) : undefined,
      phases: byPhase(list),
      paces: byPace(list),
      lows: low.slice(-30),
      low: low.filter((l) => l.share < TROUBLE).length,
      lost: low.filter((l) => l.flagged).length,
      rush: rushed(list, me),
      long: longest(list, 6),
      // A quiet word about rushing takes a few reviews, or all there are.
      reviewed: list.filter((g) => g.rows.length).length,
      next: list.findLast((g) => !g.rows.length),
    };
  }, [list, me]);
  const end = x.line.at(-1),
    missing = FEW - list.length,
    goal = Math.min(FEW, list.length),
    calm = x.reviewed >= goal,
    judged = x.paces.filter((p) => p.me.rate !== undefined),
    there: Record<Topic, boolean> = {
      left: missing <= 0 && x.line.length > 1,
      phase: missing <= 0,
      pace: judged.length > 0,
      low: true,
      rush: true,
      long: x.long.length > 0,
    };
  const first = (Object.keys(there) as Topic[]).find((t) => there[t])!,
    [chosen, turn] = useState(place.topic || first),
    // With other games a row can lose its answer.
    topic = there[chosen] ? chosen : first,
    [at, look] = useState(place.at),
    [held, hold] = useState(place.move),
    [all, showAll] = useState(false);
  const pick = (i?: number) => {
      const m = moments[i ?? -1];
      hold((place.move = m && idOf(m)));
      look((place.at = i));
    },
    show = (t: Topic) => {
      turn((place.topic = t));
      pick();
    };
  // The part of the game with the most time, and the pace that fails the most.
  const top = (values: number[]) => values.indexOf(Math.max(...values)),
    phase = x.phases[at ?? -1] ?? x.phases[top(x.phases.map((p) => p.share))],
    pace =
      x.paces[at ?? -1] ?? x.paces[top(x.paces.map((p) => p.me.rate ?? -1))];
  /** What the board can show: a few moves, or two games too few for a chart. */
  const moments: (Think | Low)[] =
      topic === "rush"
        ? x.rush
        : topic === "long"
          ? x.long
          : topic === "low" && missing > 0
            ? x.lows
            : [],
    found = moments.findIndex((m) => idOf(m) === held),
    i = found >= 0 ? found : moments[at ?? 0] ? (at ?? 0) : 0,
    moment: Think | Low | undefined = moments[i],
    think = moment && "spent" in moment ? moment : undefined,
    low = moment && "share" in moment ? moment : undefined;
  const shown = useMemo(() => {
    const g = moment?.g || x.next || list.at(-1)!,
      { history } = mainTrace(describe(g.s, book, me).g),
      // A thought is shown before the move that came of it.
      ply = think ? think.i : low ? low.i + 1 : history.length - 1,
      p = history[ply],
      best =
        think && wrong.includes(think.row!.label)
          ? think.row!.best.pv[0]
          : undefined;
    return {
      g,
      p,
      last: g.ucis[ply - 1],
      arrows: think ? [...(best ? [best] : []), g.ucis[ply]] : [],
      better: best && sans(p, [best])[0],
    };
  }, [moment, x, list, book, me]);
  const words = (): {
    mood?: React.ComponentProps<typeof Guide>["mood"];
    title: ReactNode;
    text: ReactNode;
    foot?: ReactNode;
  } => {
    if (topic === "left") {
      const { move, me, foe } = end!,
        by = foe === undefined ? undefined : me - foe;
      return {
        title:
          by === undefined
            ? me < TROUBLE
              ? "You run out of time"
              : me < 1 / 3
                ? "You use most of your time"
                : "You have time to spare"
            : "You are " +
              (by > 0.05 ? "ahead" : by < -0.05 ? "behind" : "level") +
              " on the clock",
        text:
          "At move " +
          move +
          " you have " +
          percent(me) +
          " left on average" +
          (foe === undefined ? "." : ", your opponents " + percent(foe) + "."),
      };
    }
    if (topic === "phase") {
      const { phase: name, share, moves, me, foe } = phase;
      return {
        title: (
          <>
            {name}{" "}
            {moves > 0 && (
              <small>
                {share < 0.005 ? "<1%" : percent(share)} of your time
              </small>
            )}
          </>
        ),
        text: !moves
          ? "None of these games got there."
          : (me === undefined
              ? "Only " + moves + (moves > 1 ? " moves" : " move") + " so far."
              : moves + " moves, " + took(me) + " for each.") +
            (foe === undefined
              ? ""
              : " Your opponents take " + took(foe) + "."),
      };
    }
    if (topic === "pace") {
      const { me, foe, seconds } = pace,
        name = paceNames[pace.pace];
      return {
        title: (
          <>
            {name} moves{" "}
            {me.rate !== undefined && (
              <small>{percent(me.rate)} go wrong</small>
            )}
          </>
        ),
        text: !me.moves
          ? "None so far."
          : (me.rate === undefined
              ? "Only " + me.moves + " so far"
              : me.wrong + " of " + me.moves) +
            ", with " +
            took(seconds!) +
            " for each." +
            (foe.rate === undefined
              ? ""
              : " Your opponents: " + percent(foe.rate) + "."),
      };
    }
    if (low)
      return {
        title: (
          <>
            {low.flagged ? "Lost on time" : clock(low.seconds) + " left"}{" "}
            <small>against {low.g.foe}</small>
          </>
        ),
        text:
          (missing > 1 ? "Two more games" : "One more game") +
          " like this and I can draw your clock.",
      };
    if (topic === "low")
      return {
        mood: x.low ? "calm" : "happy",
        title: x.low
          ? `Under ${percent(TROUBLE)} in ${x.low} of ${list.length} games`
          : "Never under " + percent(TROUBLE),
        text: x.lost
          ? (x.lost > 1 ? x.lost + " were" : "One was") + " lost on time."
          : x.low
            ? "None was lost on time."
            : "You always keep enough for the end.",
      };
    if (!think)
      return {
        mood: calm ? "happy" : "calm",
        title: "Rushed mistakes",
        text: calm
          ? "I looked for rushed mistakes here and found none. Nice."
          : "Review these games and I’ll look for moves you rushed.",
      };
    return {
      mood: moodOf(think.row!.label),
      title: (
        <>
          {written(think.g, think.i)} <small>against {think.g.foe}</small>
        </>
      ),
      text: (
        <p>
          {topic === "rush" ? "You took " : "You thought for "}
          <b className="kept">{took(think.spent)}</b> with {clock(think.before)}{" "}
          on your clock.
          {shown.better && (
            <>
              {" "}
              <b>{shown.better}</b> is better.
            </>
          )}
        </p>
      ),
    };
  };
  const { mood, title, text } = words(),
    practice = () =>
      go({
        room: "puzzles",
        mode: "mistakes",
        // One session holds forty of them.
        only: x.rush.slice(0, 40).map((r) => r.slip.id),
      }),
    bot = (
      <button className="go" onClick={() => go({ room: "bots" })}>
        Play a bot
      </button>
    ),
    act =
      missing > 0 && topic !== "rush" ? (
        bot
      ) : x.rush.length ? (
        <button className="go" onClick={practice}>
          Practice {Math.min(40, x.rush.length)}
        </button>
      ) : !calm && x.next ? (
        <button
          className="go"
          onClick={() => go({ room: "review", id: x.next!.id })}
        >
          Review
        </button>
      ) : (
        bot
      ),
    // Four examples at a time, and the chosen one is always among them.
    from = topic === "rush" ? Math.max(0, i - SOME + 1) : 0,
    against =
      topic === "left"
        ? end!.foe !== undefined
        : topic === "phase"
          ? x.phases.some((p) => p.foe !== undefined)
          : topic === "pace" && x.paces.some((p) => p.foe.rate !== undefined);
  return (
    <Stage
      name="reports time"
      field={
        topic === "left" ? (
          <Course points={x.line} />
        ) : topic === "phase" ? (
          <Columns
            name="Time per move"
            most={below(x.phases.flatMap((p) => [p.me, p.foe]))}
            show={took}
            list={x.phases.map((p) => ({
              name: p.phase,
              value: p.me,
              other: p.foe,
              title: p.phase + ", " + p.moves + " moves",
              tone: p === phase ? undefined : "off",
            }))}
            press={pick}
          />
        ) : topic === "pace" ? (
          <Columns
            name="Mistakes by thinking time"
            most={below(x.paces.flatMap((p) => [p.me.rate, p.foe.rate]))}
            show={percent}
            list={x.paces.map((p) => ({
              name: paceNames[p.pace],
              value: p.me.rate,
              other: p.foe.rate,
              title:
                `${paceNames[p.pace]}, you ${p.me.wrong} of ${p.me.moves} moves` +
                (p.foe.moves
                  ? `, opponents ${p.foe.wrong} of ${p.foe.moves}`
                  : ""),
              tone: p === pace ? undefined : "off",
            }))}
            press={pick}
          />
        ) : topic === "low" && !low ? (
          <>
            <Columns
              name="Lowest clock"
              most={1}
              show={percent}
              list={x.lows.map((l) => ({
                name: l.flagged ? "Lost on time" : clock(l.seconds),
                value: Math.min(1, l.share),
                title: lowName(l),
              }))}
              press={(n) => open(x.lows[n].g.id, x.lows[n].i + 1)}
            />
            <Tenth at={12.5 + 87.5 * TROUBLE} />
            {x.lows.length > 8 &&
              x.lows.map(
                (l, n) =>
                  l.flagged && (
                    <i
                      key={l.g.id}
                      className="flag"
                      style={{
                        left: 12.5 + ((n + 0.15) * 87.5) / x.lows.length + "%",
                        width: 61.25 / x.lows.length + "%",
                      }}
                    />
                  ),
              )}
          </>
        ) : (
          <Board
            key={topic + (moment ? idOf(moment) : "")}
            grid={shown.p.board}
            pos={shown.p}
            theme={theme}
            flip={!shown.g.white}
            last={shown.last}
            arrows={shown.arrows}
          />
        )
      }
      over={
        all && (
          <Over name="Rushed mistakes" close={() => showAll(false)}>
            <Rest label="Rushed mistakes">
              {x.rush.slice(0, MOST).map((r, n) => (
                <button
                  key={r.slip.id}
                  className="entry"
                  aria-label={written(r.g, r.i) + " against " + r.g.foe}
                  aria-current={n === i || undefined}
                  onClick={() => pick(n)}
                >
                  <span className="lead">{took(r.spent)}</span>
                  <Badge name={r.slip.row.label} />
                  <b>{written(r.g, r.i)}</b>
                  <span className="flow">{r.g.foe}</span>
                  <span className="note" title="On your clock">
                    {clock(r.before)}
                  </span>
                </button>
              ))}
            </Rest>
            <div className="acts">
              <button onClick={() => open(moment!.g.id, moment!.i + 1)}>
                Open game
              </button>
              {act}
            </div>
          </Over>
        )
      }
    >
      {head}
      <Say
        who={<Guide mood={mood} />}
        badge={think?.row!.label}
        title={title}
        news={topic + (at ?? "")}
        foot={
          (against ||
            (topic === "low" && !low && x.lost > 0 && x.lows.length > 8)) && (
            <div className="key">
              {topic === "left" && (
                <>
                  <i className="you" />
                  You
                </>
              )}
              <i
                className={
                  topic === "low" ? "lost" : topic === "left" ? "foe" : "line"
                }
              />
              {topic === "low" ? "Lost on time" : "Opponents"}
            </div>
          )
        }
      >
        {text}
      </Say>
      {moments.length > 1 && (
        <div
          className="seg examples"
          role="group"
          aria-label={
            topic === "rush"
              ? "Rushed mistakes"
              : topic === "long"
                ? "Longest thinks"
                : "Lowest clock"
          }
        >
          {moments
            .slice(from, topic === "rush" ? from + SOME : undefined)
            .map((m, n) => (
              <button
                key={m.g.id + ":" + m.i}
                aria-label={
                  "spent" in m
                    ? written(m.g, m.i) + " against " + m.g.foe
                    : lowName(m)
                }
                aria-pressed={from + n === i}
                onClick={() => pick(from + n)}
              >
                {"spent" in m && <Badge name={m.row!.label} />}
                {topic === "rush" ? (
                  <span>
                    <i>{written(m.g, m.i).split(" ")[0]} </i>
                    {m.g.sans[m.i]}
                  </span>
                ) : "spent" in m ? (
                  took(m.spent)
                ) : (
                  <span>{m.g.foe}</span>
                )}
              </button>
            ))}
          {topic === "rush" && moments.length > SOME && (
            <button onClick={() => showAll(true)}>
              {moments.length > MOST ? "Show more" : "Show all"}
            </button>
          )}
        </div>
      )}
      {/* All rows stay where they are. Those without an answer are grey. */}
      <Rows label="Your clock">
        {(
          [
            [
              "left",
              "Time left",
              there.left && percent(end!.me),
              there.left
                ? "Move " + end!.move
                : missing > 0 && list.length + " of " + FEW + " games",
            ],
            [
              "phase",
              "Time per move",
              there.phase && took(x.own),
              there.phase &&
                x.foes !== undefined &&
                "Opponents " + took(x.foes),
            ],
            [
              "pace",
              "Mistakes by thinking time",
              there.pace &&
                percent(
                  judged.reduce((s, p) => s + p.me.wrong, 0) /
                    judged.reduce((s, p) => s + p.me.moves, 0),
                ),
            ],
            [
              "low",
              (x.low === 1 ? "Game" : "Games") + " under " + percent(TROUBLE),
              x.low,
              x.lost > 0 && x.lost + " lost on time",
            ],
            [
              "rush",
              x.rush.length === 1 ? "Rushed mistake" : "Rushed mistakes",
              (calm || x.rush.length > 0) && x.rush.length,
              !calm && x.reviewed + " of " + goal + " reviewed",
            ],
            ["long", "Longest thinks", there.long && took(x.long[0].spent)],
          ] as [Topic, string, ReactNode, ReactNode?][]
        ).map(([t, name, lead, note]) => (
          <Row
            key={t}
            lead={lead}
            note={note || undefined}
            on={topic === t}
            disabled={!there[t]}
            press={() => show(t)}
          >
            {name}
          </Row>
        ))}
      </Rows>
      <div className="acts">
        {moment && (
          <button onClick={() => open(moment.g.id, moment.i + 1)}>
            Open game
          </button>
        )}
        {act}
      </div>
    </Stage>
  );
}
/** The line below which the clock decides the moves. */
const Tenth = ({ at }: { at: number }) => (
  <span className="tenth" style={{ bottom: at + "%" }}>
    <small>{percent(TROUBLE)}</small>
  </span>
);
/** The two clocks through the game, and the numbers of one move. */
function Course({ points }: { points: Point[] }) {
  const [at, look] = useState<number>(),
    last = points.length - 1,
    // The line may be shorter than it was when somebody pointed at it.
    spot = Math.min(at ?? last, last),
    now = at === undefined ? undefined : points[spot],
    // An increment can lift a clock above where it began.
    high = Math.max(1, ...points.flatMap((p) => [p.me, p.foe ?? 0])),
    top =
      [1, 1.2, 1.6, 2, 4, 8].find((t) => t * 1.03 >= high) ?? Math.ceil(high),
    // The first file belongs to the numbers, the seven others to the moves.
    per = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50].find(
      (n) => n * 7 > points.length,
    )!,
    x = (move: number) => 100 + (move * 100) / per,
    // A full clock leaves room for half of the line.
    y = (share: number) => 800 - Math.min(1, share / top) * 792;
  const path = (key: "me" | "foe") =>
    curve([
      // Every clock is full before the first move.
      [x(0), y(1)],
      ...points.flatMap((p): [number, number][] =>
        p[key] === undefined ? [] : [[x(p.move), y(p[key])]],
      ),
    ]);
  const lines = useMemo(
    () =>
      (["foe", "me"] as const)
        .filter((k) => k === "me" || points.some((p) => p.foe !== undefined))
        .map((k) => [k, path(k)]),
    [points],
  );
  const find = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect(),
      far = ((e.clientX - box.left) * 800) / box.width;
    look(
      Math.max(0, Math.min(last, Math.round(((far - 100) * per) / 100) - 1)),
    );
  };
  return (
    <Squares
      ranks={Array.from({ length: 8 }, (_, i) =>
        i % 2 ? undefined : percent(top * (1 - i / 8)),
      )}
      files={Array.from({ length: 8 }, (_, i) => (i ? i * per : "Move"))}
    >
      <Tenth at={(TROUBLE / top) * 99} />
      <div
        className="plot"
        tabIndex={0}
        role="slider"
        aria-label="Move"
        aria-valuemin={1}
        aria-valuemax={last + 1}
        aria-valuenow={points[spot].move}
        aria-valuetext={(({ move, me, foe }) =>
          "Move " +
          move +
          ", you " +
          percent(me) +
          (foe === undefined ? "" : ", opponents " + percent(foe)))(
          points[spot],
        )}
        onPointerMove={find}
        onPointerLeave={() => look(undefined)}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) look((i) => i ?? last);
        }}
        onBlur={() => look(undefined)}
        onKeyDown={(e) => {
          const step = {
            ArrowLeft: -1,
            ArrowDown: -1,
            ArrowRight: 1,
            ArrowUp: 1,
            Home: -last,
            End: last,
          }[e.key];
          if (!step) return;
          e.preventDefault();
          look(Math.max(0, Math.min(last, spot + step)));
        }}
      >
        <svg viewBox="0 0 800 800" aria-hidden>
          {lines.map(([k, d]) => (
            <g key={k} className={"trend " + k}>
              <path d={d} />
              <path d={d} />
            </g>
          ))}
          {now && (
            <g className="dots here">
              {now.foe !== undefined && (
                <circle cx={x(now.move)} cy={y(now.foe)} r="13" />
              )}
              <circle className="me" cx={x(now.move)} cy={y(now.me)} r="13" />
            </g>
          )}
        </svg>
        {now && (
          <Tip x={x(now.move) / 8} y={y(now.me) / 8}>
            <b>Move {now.move}</b>
            <p>You {percent(now.me)}</p>
            {now.foe !== undefined && <p>Opponents {percent(now.foe)}</p>}
            <small>
              {now.games} {now.games > 1 ? "games" : "game"}
            </small>
          </Tip>
        )}
      </div>
    </Squares>
  );
}
