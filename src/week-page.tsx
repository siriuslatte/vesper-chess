// One week of the Progress room: its days, its games, the best of them, the
// move that cost the most, the training and one thing to work on.
import {
  Fragment,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Icon } from "./art";
import { Badge } from "./badge";
import { Board } from "./board";
import { Columns, Delta, Spark, Squares } from "./chart";
import { Guide } from "./coach";
import { INITIAL_FEN, mainTrace, position, sans } from "./game";
import type { Mine, PageProps } from "./games";
import { Row, Rows, Say, Stage } from "./kit";
import { written } from "./pace";
import { activeDays, readLog, streak, type Day, type Target } from "./progress";
import { describe } from "./shelf";
import { read } from "./tactics";
import { below } from "./scales";
import { against, few, levelOf } from "./trends";
import { spelled } from "./training";
import { moodOf } from "./voice";
import {
  beginning,
  focus,
  lately,
  recap,
  spanOf,
  weekOf,
  type Week,
  type WeekDay,
} from "./week";
import "./reports.css";
/** What the log counts, in one word and two, and where there is more of it. */
const work: [kind: keyof Day, name: string, one: string, go: Target][] = [
  ["puzzles", "Puzzles", "puzzle", { room: "puzzles", mode: "rated" }],
  ["fixes", "Mistakes", "own mistake", { room: "puzzles", mode: "mistakes" }],
  ["endgames", "Endgames", "endgame", { room: "endgames" }],
  ["openings", "Openings", "opening", { room: "openings" }],
  ["reviews", "Reviews", "review", { room: "library", tab: "all" }],
  ["drills", "Exercises", "exercise", { room: "puzzles", mode: "vision" }],
];
/** The rows that show something on the left. */
type Topic =
  "games" | "accuracy" | "level" | "best" | "worst" | "puzzles" | "work";
/** What was looked at last, so a visit to a game does not lose the place. */
const place: { away: number; topic: Topic } = { away: 0, topic: "games" };
const word = (g: Mine) =>
  g.score === 1 ? "won" : g.score === 0 ? "lost" : g.score ? "drawn" : "";
/** "Won against Gale" */
const result = (g: Mine) =>
  ({ won: "Won", drawn: "Drew", lost: "Lost", "": "Played" })[word(g)] +
  " against " +
  g.foe;
const day = (at: number) =>
  new Date(at).toLocaleDateString("en", { weekday: "long" });
const count = (n: number, one: string) => n + " " + one + (n > 1 ? "s" : "");
/** "a, b and c" */
const listed = (list: string[]) =>
  list.slice(0, -1).join(", ") + (list.length > 1 ? " and " : "") + list.at(-1);
/** A level is no more exact than this. */
const round = (level: number) => Math.round(level / 10) * 10;
const start = position(INITIAL_FEN);
export function WeekPage({
  games,
  items,
  me,
  theme,
  book,
  topics,
  go,
  open,
}: PageProps) {
  const [away, setAway] = useState(place.away),
    [topic, setTopic] = useState(place.topic),
    /** A day of the week the coach tells more about. */
    [one, tell] = useState<number>();
  const turn = (to: number) => {
      setAway((place.away = to));
      tell(undefined);
    },
    show = (to: Topic) => {
      setTopic((place.topic = to));
      tell(undefined);
    };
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
      trend,
      // Both averages stand side by side below, so the same few games do.
      was: against(trend.at(-1)!.sum, trend.at(-2)!.sum, few),
      level: levelOf(trend.at(-1)!.games),
      rated: trend.at(-1)!.games.filter((g) => g.rating !== undefined),
      span: spanOf(week, now),
      run: streak(activeDays(saved.log, items), now),
      tip: focus(all, week),
      more: first !== undefined && first < week.from,
      /** Whether a week lies before everything there is. */
      early: (w: Week) => first === undefined || first >= w.to,
    };
  }, [games, items, me, saved, away]);
  const { sum, puzzles, best, worst, tip } = x,
    // Until the reviews say more, the columns count the games.
    judged = x.trend.some((w) => w.sum.accuracy !== undefined),
    bot = { cta: "Play a bot", go: { room: "bots" } as Target },
    review = x.open && {
      cta: "Review a game",
      go: { room: "review", id: x.open.id } as Target,
    };
  /** What the week needs before there is anything to say about it. */
  const ask = !sum.games
    ? {
        ...bot,
        ...(away
          ? { title: "No games that week", text: "Everybody needs a break." }
          : {
              title: "No games yet this week",
              text: "Got time for one now?",
            }),
      }
    : best || worst
      ? undefined
      : review
        ? {
            ...review,
            title: sum.reviewed
              ? "I haven’t seen all of these games yet"
              : sum.games > 1
                ? "I haven’t seen these games yet"
                : "I haven’t seen this game yet",
            text: sum.games > 1 ? "Show me one?" : "Show me?",
          }
        : {
            ...bot,
            title: "Only short games " + (away ? "that" : "this") + " week",
            text: "Give me a longer one.",
          };
  const advice = (
    <p>
      <b>{tip.title}.</b> {tip.text}
    </p>
  );
  const there: Record<Topic, boolean> = {
      games: true,
      accuracy: x.trend.some((w) => w.sum.games),
      level: x.level !== undefined,
      best: !!(best || worst),
      worst: !!(best || worst),
      puzzles: puzzles.solved + puzzles.failed > 0,
      work: true,
    },
    // Another week may have less to show.
    now = there[topic] ? topic : "games",
    // A position stands for the week as long as it has nothing to draw.
    blank = now === "games" && !x.days.some((d) => d.games.length || d.trained),
    game = now === "best" ? best : now === "worst" ? worst?.g : undefined;
  const shown = useMemo(() => {
    const g = game || x.open || x.games.at(-1);
    if (!g || (now !== "best" && now !== "worst")) return;
    const card = describe(g.s, book, me);
    if (now === "best" || !worst)
      return { g, p: card.p, last: card.last, arrows: [] };
    const { i, best } = worst.row,
      p = mainTrace(card.g).history[i];
    return {
      g,
      p,
      last: g.ucis[i - 1],
      arrows: [best.pv[0], g.ucis[i]],
      better: sans(p, [best.pv[0]])[0],
    };
  }, [x, now, book, me]);
  const words = (): {
    mood?: ComponentProps<typeof Guide>["mood"];
    badge?: string;
    title: ReactNode;
    text?: ReactNode;
    /** What to do about it, when that is not the advice for the week. */
    need?: { cta: string; go: Target };
  } => {
    const d = x.days[one!];
    if (now === "games" && d) {
      const done = work.flatMap(([k, , name]) =>
          d.done[k] ? [count(d.done[k], name)] : [],
        ),
        ends = (["won", "drawn", "lost"] as const).flatMap((k) => {
          const n = d.games.filter((g) => word(g) === k).length;
          return n ? [n + " " + k] : [];
        });
      return {
        title: new Date(d.day + "T12:00").toLocaleDateString("en", {
          weekday: "long",
          month: "long",
          day: "numeric",
        }),
        text:
          [
            d.games.length &&
              (ends.length
                ? "Games: " + listed(ends)
                : count(d.games.length, "game")) + ".",
            done.length && "Training: " + listed(done) + ".",
          ]
            .filter(Boolean)
            .join(" ") ||
          (d.trained ? "A game was added." : "Nothing that day."),
        need: ask,
      };
    }
    if (now === "games")
      return ask
        ? {
            ...ask,
            text: (
              <>
                <p>{ask.text}</p>
                {advice}
              </>
            ),
            need: ask,
          }
        : tip;
    if (now === "accuracy") {
      if (sum.accuracy === undefined)
        return judged
          ? ask && !sum.reviewed
            ? { ...ask, need: ask }
            : {
                title: sum.reviewed
                  ? count(sum.reviewed, "reviewed game")
                  : "Too few reviews",
                text: "An average takes three of them.",
                need: ask || review,
              }
          : {
              title: sum.games ? count(sum.games, "game") : ask!.title,
              text:
                x.trend.reduce((n, w) => n + w.sum.games, 0) + " in six weeks.",
              need: ask,
            };
      const by =
        x.was.accuracy !== undefined &&
        Number((sum.accuracy - x.was.accuracy).toFixed(1));
      return {
        mood: by !== false && by > 0 ? "happy" : "calm",
        title:
          by === false
            ? sum.accuracy.toFixed(1) + " accuracy"
            : by
              ? (by > 0 ? "Up " : "Down ") +
                Math.abs(by).toFixed(1) +
                " in a week"
              : "As good as the week before",
        text:
          (by === false ? "" : sum.accuracy.toFixed(1) + " on average in ") +
          count(sum.reviewed, "reviewed game") +
          ".",
        need: ask,
      };
    }
    if (now === "level") {
      const top = x.rated.reduce((a, g) => (g.rating! > a.rating! ? g : a));
      return {
        title: "You played like " + round(x.level!),
        text:
          x.rated.length > 1
            ? `Best against ${top.foe}, with ${round(top.rating!)}.`
            : "Against " + top.foe + ".",
        need: ask,
      };
    }
    if (now === "best")
      return best
        ? {
            mood: "happy",
            title: result(best),
            text:
              best.accuracy!.toFixed(1) +
              " accuracy" +
              (best.family ? " in the " + spelled(best.family) : "") +
              ", on " +
              day(best.date) +
              ".",
          }
        : review
          ? {
              title: "No best game so far",
              text: "Show me another one?",
              need: review,
            }
          : {
              title: "Too short to have a best game",
              text: "Give me a longer one.",
              need: bot,
            };
    if (now === "worst")
      return worst
        ? {
            mood: moodOf(worst.row.label),
            badge: worst.row.label,
            title: (
              <>
                {written(worst.g, worst.row.i)}{" "}
                <small>against {worst.g.foe}</small>
              </>
            ),
            text: (
              <p>
                <b>{shown!.better}</b> is better. Played on {day(worst.g.date)}.
              </p>
            ),
          }
        : review
          ? {
              title: "No big mistake so far",
              text: "Show me another game?",
              need: review,
            }
          : {
              mood: "happy",
              title: "Not one big mistake",
              text: "That is how you climb.",
            };
    if (now === "puzzles")
      return {
        title: puzzles.solved + " solved, " + puzzles.failed + " failed",
        text:
          puzzles.was === undefined
            ? "Your puzzle rating is " + puzzles.rating + "."
            : puzzles.was === puzzles.rating
              ? "Your puzzle rating stayed at " + puzzles.rating + "."
              : `Your puzzle rating went from ${puzzles.was} to ${puzzles.rating}.`,
        need: ask,
      };
    const done = Object.values(x.total).some(Boolean);
    return {
      mood: x.trained > 6 ? "happy" : "calm",
      title: x.trained
        ? "Trained on " + x.trained + " of 7 days"
        : "No training " + (away ? "that week" : "yet this week"),
      text: (
        <>
          {x.trained > 6 && <p>Not one day without chess.</p>}
          {x.trained > 0 && !done && <p>Only games, no exercises.</p>}
          {advice}
        </>
      ),
    };
  };
  const { mood, badge, title, text, need } = words(),
    main = need || tip,
    /** What the colors on the board stand for. */
    key =
      now === "puzzles"
        ? puzzles.failed
          ? ["Failed"]
          : []
        : now !== "games" || blank
          ? []
          : [
              ...(x.days.some((d) => trainedOn(d)) ? ["Training"] : []),
              ...(["Won", "Drawn", "Lost"] as const).filter(
                (k) => sum[k.toLowerCase() as "won"],
              ),
            ];
  return (
    <Stage
      name="reports week-page"
      field={
        shown || blank ? (
          <Board
            key={now}
            grid={(shown?.p || start).board}
            pos={shown?.p || start}
            theme={theme}
            flip={!!shown && !shown.g.white}
            last={shown?.last}
            arrows={shown?.arrows || []}
          />
        ) : now === "games" ? (
          <Days days={x.days} {...{ one, tell, open }} />
        ) : now === "accuracy" ? (
          <Columns
            name={judged ? "Accuracy by week" : "Games by week"}
            // A game is a square high as long as there are few.
            most={
              judged ? 100 : Math.max(7, below(x.trend.map((w) => w.sum.games)))
            }
            show={(v) => String(Math.round(v))}
            list={x.trend.map((w, i) => {
              const value = judged ? w.sum.accuracy : w.sum.games || undefined;
              return {
                name: new Date(w.week.from).toLocaleDateString("en", {
                  day: "numeric",
                  month: "short",
                }),
                value,
                title:
                  spanOf(w.week) +
                  (value === undefined
                    ? ""
                    : (judged ? ", accuracy " : ", games ") +
                      Math.round(value)),
                tone: i === x.trend.length - 1 ? undefined : "off",
              };
            })}
            press={(i) => {
              if (!x.early(x.trend[i].week)) turn(away + x.trend[i].away);
            }}
          />
        ) : now === "level" ? (
          <Columns
            name="Game rating by game"
            most={below(x.rated.map((g) => g.rating))}
            show={(v) => String(round(v))}
            list={x.rated.map((g) => ({
              name: g.foe,
              value: g.rating,
              title: result(g) + ", rating " + round(g.rating!),
            }))}
            press={(i) => open(x.rated[i].id)}
          />
        ) : now === "puzzles" ? (
          <Columns
            name="Puzzles by day"
            most={below(x.days.flatMap((d) => [d.solved, d.failed]))}
            list={x.days.map((d) => ({
              name: d.when === "today" ? "Today" : d.name,
              value: d.solved || undefined,
              other: d.failed || undefined,
              title: `${d.name}: ${d.solved} solved, ${d.failed} failed`,
            }))}
          />
        ) : (
          <Columns
            name="Training"
            most={below(Object.values(x.total))}
            list={work.map(([k, name]) => ({
              name,
              value: x.total[k] || undefined,
              title: name + " " + x.total[k],
            }))}
            press={(i) => go(work[i][3])}
          />
        )
      }
    >
      {topics}
      <div className="head weeks">
        <button
          className="icon"
          title="Week before"
          disabled={!x.more}
          onClick={() => turn(away - 1)}
        >
          <Icon name="back" />
        </button>
        <h2 aria-live="polite">{x.span}</h2>
        <button
          className="icon"
          title="Week after"
          disabled={!away}
          onClick={() => turn(away + 1)}
        >
          <Icon name="next" />
        </button>
      </div>
      <Say
        who={<Guide mood={mood} />}
        badge={badge}
        title={title}
        news={away + now + (one ?? "")}
        foot={
          now === "games" && ask ? (
            <div className="steps">
              <button onClick={() => go(tip.go)}>{tip.cta}</button>
            </div>
          ) : (
            key.length > 0 && (
              <div className="key">
                {key.map((k) => (
                  <Fragment key={k}>
                    <i className={k === "Failed" ? "line" : k.toLowerCase()} />
                    {k}
                  </Fragment>
                ))}
              </div>
            )
          )
        }
      >
        {text}
      </Say>
      <Rows label={x.span}>
        <Row
          lead={sum.games}
          note={
            (["won", "drawn", "lost"] as const)
              .flatMap((k) => (sum[k] ? [sum[k] + " " + k] : []))
              .join(", ") || undefined
          }
          on={now === "games"}
          press={() => show("games")}
        >
          {sum.games === 1 ? "Game" : "Games"}
        </Row>
        <Row
          lead={judged ? sum.accuracy?.toFixed(1) : undefined}
          note={
            <Delta
              now={sum.accuracy}
              was={x.was.accuracy}
              good="up"
              digits={1}
            />
          }
          on={now === "accuracy"}
          disabled={!there.accuracy}
          press={() => show("accuracy")}
        >
          {judged ? "Accuracy" : "Games by week"}
        </Row>
        <Row
          lead={there.level ? round(x.level!) : undefined}
          on={now === "level"}
          disabled={!there.level}
          press={() => show("level")}
        >
          Game rating
        </Row>
        <Row
          lead={best?.accuracy!.toFixed(1)}
          note={best?.foe}
          on={now === "best"}
          disabled={!there.best}
          press={() => show("best")}
        >
          {best && sum.reviewed === 1 ? "Your game" : "Best game"}
        </Row>
        <Row
          lead={worst && <Badge name={worst.row.label} />}
          note={worst && written(worst.g, worst.row.i)}
          on={now === "worst"}
          disabled={!there.worst}
          press={() => show("worst")}
        >
          Most expensive move
        </Row>
        <Row
          lead={there.puzzles ? puzzles.solved : undefined}
          note={
            there.puzzles ? (
              <>
                {puzzles.was !== undefined && <Spark values={puzzles.line} />}
                <span>
                  {puzzles.rating}{" "}
                  <Delta now={puzzles.rating} was={puzzles.was} good="up" />
                </span>
              </>
            ) : puzzles.ever ? (
              "Solve puzzles"
            ) : (
              "Solve your first"
            )
          }
          on={now === "puzzles"}
          press={() =>
            there.puzzles
              ? show("puzzles")
              : go({ room: "puzzles", mode: "rated" })
          }
        >
          {there.puzzles ? "Puzzles solved" : "Puzzles"}
        </Row>
        <Row
          lead={x.trained + " of 7"}
          note={!away && x.run > 1 ? x.run + " in a row" : undefined}
          on={now === "work"}
          press={() => show("work")}
        >
          Days trained
        </Row>
      </Rows>
      <div className="acts">
        {away < 0 && <button onClick={() => turn(0)}>This week</button>}
        {game && (
          <button
            onClick={() =>
              open(game.id, now === "worst" ? worst!.row.i + 1 : undefined)
            }
          >
            Open game
          </button>
        )}
        <button className="go" onClick={() => go(main.go)}>
          {main.cta}
        </button>
      </div>
    </Stage>
  );
}
/** What was trained on a day, and a check when nobody counted it. */
function trainedOn(d: WeekDay) {
  const done = Object.values(d.done).reduce((s, n) => s + n, 0);
  return done || (d.trained && !d.games.length ? "✓" : 0);
}
/** So many games of a day are whole squares, and twice as many halves. */
const SHOWN = 6;
/**
 * The days of the week on the files of the board: the date, above it what was
 * trained, and then a square for each game.
 */
const Days = ({
  days,
  one,
  tell,
  open,
}: {
  days: WeekDay[];
  /** The day the coach tells about. */
  one?: number;
  tell: (day?: number) => void;
  open: PageProps["open"];
}) => {
  // Without any training the games stand right on the dates.
  const low = !days.some(trainedOn);
  return (
    <Squares>
      {days.map((d, i) => {
        const trained = trainedOn(d),
          flat = d.games.length > SHOWN,
          // The last place says how many there are beyond it.
          room = d.games.length > 2 * SHOWN ? 2 * SHOWN - 1 : 2 * SHOWN;
        return (
          <div
            key={d.day}
            className={"day " + d.when + (low ? " low" : "")}
            data-day={d.day}
            style={{ left: i * 12.5 + "%" }}
          >
            <button
              aria-pressed={i === one}
              title={work
                .flatMap(([k, , name]) =>
                  d.done[k] ? [count(d.done[k], name)] : [],
                )
                .join(", ")}
              disabled={d.when === "ahead"}
              onClick={() => tell(i === one ? undefined : i)}
            >
              {trained !== 0 && <i>{trained}</i>}
              <span>
                <b>{d.date}</b>
                {d.when === "today" ? "Today" : d.name}
              </span>
            </button>
            {d.games.slice(0, room).map((g) => {
              const name =
                result(g) +
                (g.accuracy === undefined
                  ? ""
                  : ", accuracy " + g.accuracy.toFixed(1));
              return (
                <button
                  key={g.id}
                  className={"game " + word(g) + (flat ? " flat" : "")}
                  title={name}
                  aria-label={name}
                  onClick={() => open(g.id)}
                >
                  {g.accuracy === undefined ? "–" : Math.round(g.accuracy)}
                </button>
              );
            })}
            {d.games.length > room && (
              <span className="game flat">+{d.games.length - room}</span>
            )}
          </div>
        );
      })}
    </Squares>
  );
};
