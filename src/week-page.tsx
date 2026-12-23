// One week of the Progress room: its days, its games, the best of them, the
// move that cost the most, the training and one thing to work on.
import { useMemo, useState } from "react";
import { parseSquare } from "chessops/util";
import { arrow } from "./arrow";
import { Icon, type Theme } from "./art";
import { Badge } from "./badge";
import { Ring, Spark } from "./bits";
import { Diagram } from "./board";
import { Delta, Tally } from "./chart";
import { Guide } from "./coach";
import { mainTrace, sans } from "./game";
import type { Mine, PageProps } from "./games";
import { readLog, type Day, type Target } from "./progress";
import type { Row } from "./review";
import { RoomIcon } from "./rooms";
import { describe } from "./shelf";
import { read } from "./tactics";
import { against, levelOf, type Sum } from "./trends";
import {
  beginning,
  focus,
  lately,
  recap,
  spanOf,
  weekOf,
  type WeekDay,
} from "./week";
import "./week.css";
/** What the log counts, and the room where there is more of it. */
const work: [
  keyof Day,
  string,
  React.ComponentProps<typeof RoomIcon>["name"],
  Target,
][] = [
  ["puzzles", "Puzzles", "puzzles", { room: "puzzles", mode: "rated" }],
  ["fixes", "Mistakes", "mistakes", { room: "puzzles", mode: "mistakes" }],
  ["endgames", "Endgames", "endgames", { room: "endgames" }],
  ["openings", "Openings", "openings", { room: "openings" }],
  ["reviews", "Reviews", "review", { room: "library", tab: "all" }],
  ["drills", "Exercises", "analysis", { room: "puzzles", mode: "vision" }],
];
const word = (g: Mine) =>
  g.score === 1 ? "won" : g.score === 0 ? "lost" : g.score ? "drawn" : "";
const day = (at: number) =>
  new Date(at).toLocaleDateString("en", { weekday: "long" });
/** More games than this on one day are counted and not drawn. */
const SHOWN = 8;
export function WeekPage({
  games,
  items,
  me,
  theme,
  book,
  go,
  open,
}: PageProps) {
  const [away, turn] = useState(0);
  const saved = useMemo(
    () => ({
      log: readLog(localStorage.getItem("activity")),
      kept: read(localStorage.getItem("puzzles")),
    }),
    [items],
  );
  const x = useMemo(() => {
    const now = Date.now(),
      week = weekOf(now, away),
      first = beginning(games, saved.log, saved.kept),
      all = { games, items, me, ...saved },
      trend = lately(games, week);
    return {
      ...recap(all, week, now),
      week,
      trend,
      was: against(trend.at(-1)!.sum, trend.at(-2)!.sum),
      level: levelOf(trend.at(-1)!.games),
      span: spanOf(week, now),
      tip: focus(all, week),
      more: first !== undefined && first < week.from,
    };
  }, [games, items, me, saved, away]);
  const { sum, puzzles } = x,
    // No game in this week and nothing to compare it with.
    bare = !sum.games && x.trend.every((w) => !w.sum.games),
    // Until the reviews say more, the columns count the games.
    judged = x.trend.some((w) => w.sum.accuracy !== undefined),
    most = Math.max(...x.trend.map((w) => w.sum.games)),
    column = (s: Sum) =>
      judged
        ? { value: s.accuracy, part: s.accuracy || 0 }
        : { value: s.games || undefined, part: (100 * s.games) / (most || 1) };
  return (
    <div className="week-page">
      <div className="week-head">
        <div className="week-turn">
          <button
            title="Week before"
            disabled={!x.more}
            onClick={() => turn(away - 1)}
          >
            <Icon name="back" />
          </button>
          <button
            title="Week after"
            disabled={!away}
            onClick={() => turn(away + 1)}
          >
            <Icon name="next" />
          </button>
        </div>
        <h2 aria-live="polite">{x.span}</h2>
        {away < 0 && (
          <button className="outline" onClick={() => turn(0)}>
            This week
          </button>
        )}
        <div className="week-trained">
          <Ring done={x.trained} goal={7} />
          Days trained
        </div>
      </div>
      <div className="week-days card">
        {x.days.map((d) => (
          <DayCell key={d.day} d={d} open={open} />
        ))}
      </div>
      <div className="week-cards">
        {!bare && (
          <div className="card week-games">
            <h2>Games</h2>
            <div className="week-figures">
              <div>
                <b>{sum.games}</b>
                <small>Played</small>
              </div>
              {sum.accuracy !== undefined && (
                <div>
                  <b>
                    {sum.accuracy.toFixed(1)}
                    <Delta
                      now={sum.accuracy}
                      was={x.was.accuracy}
                      good="up"
                      digits={1}
                    />
                  </b>
                  <small>Accuracy</small>
                </div>
              )}
              {x.level !== undefined && (
                <div>
                  <b>{Math.round(x.level / 10) * 10}</b>
                  <small>Game rating</small>
                </div>
              )}
            </div>
            <Tally sum={sum} />
            <div className="week-trend">
              {x.trend.map((w, i) => {
                const { value, part } = column(w.sum);
                return (
                  <button
                    key={w.week.from}
                    className={i === x.trend.length - 1 ? "now" : ""}
                    aria-label={
                      spanOf(w.week) +
                      (value === undefined
                        ? ""
                        : (judged ? ", accuracy " : ", games ") +
                          Math.round(value))
                    }
                    onClick={() => turn(away + w.away)}
                  >
                    <b>{value === undefined ? "" : Math.round(value)}</b>
                    <span>
                      <i style={{ height: part + "%" }} />
                    </span>
                    <small>
                      {new Date(w.week.from).toLocaleDateString("en", {
                        day: "numeric",
                        month: "short",
                      })}
                    </small>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {!sum.games ? (
          <Say
            alone={bare}
            text={
              away
                ? "No games that week. Everybody needs a break."
                : "No games yet this week. Got time for one now?"
            }
            cta="Play a bot"
            act={() => go({ room: "bots" })}
          />
        ) : !sum.reviewed && x.open ? (
          <Say
            text="I haven’t seen these games yet. Show me one?"
            cta="Review a game"
            act={() => go({ room: "review", id: x.open!.id })}
          />
        ) : (
          <>
            {x.best ? (
              <Best
                g={x.best}
                only={sum.reviewed < 2}
                {...{ theme, book, me }}
                open={() => open(x.best!.id)}
              />
            ) : (
              <Say text="Short games this week. Give me a longer one." />
            )}
            {x.worst ? (
              <Moment
                {...x.worst}
                {...{ theme, book, me }}
                open={() => open(x.worst!.g.id, x.worst!.row.i + 1)}
              />
            ) : (
              <Say happy text="Not one big mistake. That is how you climb." />
            )}
          </>
        )}
        <div className="card week-puzzles">
          <h2>Puzzles</h2>
          {!puzzles.ever ? (
            <div className="week-none">
              <RoomIcon name="puzzles" />
              <button
                className="outline"
                onClick={() => go({ room: "puzzles", mode: "rated" })}
              >
                Solve your first
              </button>
            </div>
          ) : (
            <>
              <div className="week-figures">
                <div>
                  <b>{puzzles.solved}</b>
                  <small>Solved</small>
                </div>
                <div>
                  <b>{puzzles.failed}</b>
                  <small>Failed</small>
                </div>
                {puzzles.rating !== undefined && (
                  <div>
                    <b>
                      {puzzles.rating}
                      <Delta now={puzzles.rating} was={puzzles.was} good="up" />
                    </b>
                    <small>Rating</small>
                  </div>
                )}
                {puzzles.was !== undefined && <Spark values={puzzles.line} />}
              </div>
              <PuzzleDays days={x.days} />
            </>
          )}
        </div>
        <div className="card week-work">
          <h2>Training</h2>
          <div>
            {work.slice(1).map(([k, name, icon, to]) => (
              <button
                key={k}
                className={x.total[k] ? "" : "none"}
                onClick={() => go(to)}
              >
                <RoomIcon name={icon} />
                <b>{x.total[k]}</b>
                <small>{name}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="card week-tip">
          <h2>Work on this</h2>
          <div>
            <Guide />
            <div>
              <b>{x.tip.title}</b>
              <button className="primary" onClick={() => go(x.tip.go)}>
                {x.tip.cta} <Icon name="arrow" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
/** A day with its games, one mark each, and what else was done on it. */
function DayCell({ d, open }: { d: WeekDay; open: PageProps["open"] }) {
  const more = d.games.length - SHOWN;
  return (
    <div
      className={"week-day " + d.when + (d.trained ? " trained" : "")}
      data-day={d.day}
    >
      <p>
        {d.name} <b>{d.date}</b>
      </p>
      <div className="week-marks">
        {d.games.slice(0, SHOWN).map((g) => {
          const name =
            { won: "Won", drawn: "Drew", lost: "Lost", "": "Played" }[word(g)] +
            " against " +
            g.foe +
            (g.accuracy === undefined
              ? ""
              : ", accuracy " + g.accuracy.toFixed(1));
          return (
            <button
              key={g.id}
              className={word(g)}
              title={name}
              aria-label={name}
              onClick={() => open(g.id)}
            >
              {g.accuracy === undefined ? "–" : Math.round(g.accuracy)}
            </button>
          );
        })}
        {more > 0 && <small>+{more}</small>}
      </div>
      <div className="week-done">
        {work.map(
          ([k, name, icon]) =>
            d.done[k] > 0 && (
              <span key={k} title={name}>
                <RoomIcon name={icon} />
                {d.done[k]}
              </span>
            ),
        )}
      </div>
    </div>
  );
}
/** Puzzles solved and failed on each day of the week. */
function PuzzleDays({ days }: { days: WeekDay[] }) {
  const most = Math.max(4, ...days.map((d) => d.solved + d.failed));
  return (
    <div className="week-solved">
      {days.map((d) => (
        <div
          key={d.day}
          title={d.name + ": " + d.solved + " solved, " + d.failed + " failed"}
        >
          <span>
            {d.failed > 0 && (
              <i
                className="lost"
                style={{ height: (100 * d.failed) / most + "%" }}
              />
            )}
            {d.solved > 0 && (
              <i
                className="won"
                style={{ height: (100 * d.solved) / most + "%" }}
              />
            )}
          </span>
          <small>{d.name[0]}</small>
        </div>
      ))}
    </div>
  );
}
type Look = { theme: Theme; book: string; me: string; open: () => void };
const Foe = ({ g }: { g: Mine }) => (
  <span className="week-foe">
    {word(g) && <i className={word(g)} />}
    {g.foe}
  </span>
);
function Best({
  g,
  only,
  theme,
  book,
  me,
  open,
}: Look & { g: Mine; only: boolean }) {
  const card = describe(g.s, book, me);
  return (
    <button className="card week-look" data-look="best" onClick={open}>
      <h2>{only ? "Your game" : "Best game"}</h2>
      <div>
        <div className="week-board">
          <Diagram p={card.p} theme={theme} flip={!g.white} last={card.last} />
        </div>
        <div className="week-facts">
          <strong>{g.accuracy!.toFixed(1)}</strong>
          <small>Accuracy</small>
          <Foe g={g} />
          <small>{g.family}</small>
          <small>{day(g.date)}</small>
        </div>
      </div>
    </button>
  );
}
function Moment({
  g,
  row,
  theme,
  book,
  me,
  open,
}: Look & { g: Mine; row: Row }) {
  const x = useMemo(() => {
    const before = mainTrace(describe(g.s, book, me).g).history[row.i],
      better = row.best.pv[0];
    return { before, better, san: sans(before, [better])[0] };
  }, [g, row]);
  const at = (s: string): [number, number] => {
    const n = parseSquare(s)!;
    return [
      (g.white ? n % 8 : 7 - (n % 8)) + 0.5,
      (g.white ? 7 - (n >> 3) : n >> 3) + 0.5,
    ];
  };
  const line = (m: string) => arrow(at(m.slice(0, 2)), at(m.slice(2, 4)));
  return (
    <button className="card week-look" data-look="worst" onClick={open}>
      <h2>Most expensive move</h2>
      <div>
        <div className="week-board">
          <Diagram p={x.before} theme={theme} flip={!g.white} />
          <svg viewBox="0 0 8 8" aria-hidden>
            <path className="week-played" d={line(g.ucis[row.i])} />
            <path className="week-better" d={line(x.better)} />
          </svg>
        </div>
        <div className="week-facts">
          <span className="week-move">
            <Badge name={row.label} />
            {g.sans[row.i]}
          </span>
          <span className="week-move week-better">
            <Badge name="Best" />
            {x.san}
          </span>
          <Foe g={g} />
          <small>{"Move " + x.before.fullmoves + " · " + day(g.date)}</small>
        </div>
      </div>
    </button>
  );
}
/** The coach where there is nothing to show. */
function Say({
  text,
  happy,
  alone,
  cta,
  act,
}: {
  text: string;
  /** The whole row is free. */
  alone?: boolean;
  happy?: boolean;
  cta?: string;
  act?: () => void;
}) {
  return (
    <div
      className={
        "card week-say" + (alone ? " week-alone" : act ? " week-wide" : "")
      }
    >
      <Guide mood={happy ? "happy" : "calm"} />
      <b>{text}</b>
      {act && (
        <button className="primary" onClick={act}>
          {cta} <Icon name="arrow" />
        </button>
      )}
    </div>
  );
}
