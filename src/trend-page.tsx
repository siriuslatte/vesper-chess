// The overview of the Progress room: accuracy and rating from game to game,
// and where the points of a stretch of games went. The list has the numbers,
// and the chosen one is drawn on the squares beside it.
import {
  Fragment,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Icon } from "./art";
import { Beginning, Diagram } from "./board";
import { Chart, Columns, Delta, Squares, type Dot } from "./chart";
import { Guide } from "./coach";
import type { Mine, PageProps } from "./games";
import { Row, Rows, Say, Seg, Stage } from "./kit";
import { below, steady } from "./scales";
import { describe } from "./shelf";
import { speedName } from "./sync";
import { spelled } from "./training";
import {
  compared,
  enough,
  few,
  fitting,
  frame,
  labelled,
  levelOf,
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
  stretch,
  sum as summed,
  whole,
  type Choice,
  type Metric,
  type Part,
  type Range,
  type Spot,
} from "./trends";
import "./trends.css";
/** What a row of the list shows on the left. */
type Topic = Metric | "score" | "games" | "blunders" | "moves";
type View = {
  range?: Range;
  topic?: Topic;
  /** Which of its pictures each of them shows, when it has several. */
  look: Partial<Record<Topic, string>>;
  choice: Choice;
};
// Kept while the app runs, so a look at a game leads back to the same view.
let last: View = { look: {}, choice: whole };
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
export const one = (n: number) => n.toFixed(1);
const shown = (metric: Metric, value: number) =>
  metric === "accuracy" ? one(value) : String(Math.round(value));
/** A move or a day in a sentence, which stays on one line. */
export const kept = (words: string) => words.replace(" ", "\u00a0");
/** How often something comes up in a game, as short as it can be said. */
export const each = (n: number) =>
  n >= 9.95 || !n ? String(Math.round(n)) : n < 0.05 ? "<0.1" : one(n);
/** "since October", or with the year when that is another one. */
function since(at: number) {
  const then = new Date(at),
    now = new Date(),
    months =
      12 * (now.getFullYear() - then.getFullYear()) +
      now.getMonth() -
      then.getMonth();
  return months < 1
    ? "this month"
    : "since " +
        then.toLocaleDateString("en", {
          month: "long",
          year: months > 11 ? "numeric" : undefined,
        });
}
/**
 * The last game of each thirtieth of the time. A line through all of many games
 * is a scribble, and through these it still goes from one rating to another.
 */
function thinned(list: Spot[]) {
  const from = list[0].at,
    span = list.at(-1)!.at - from || 1;
  return [
    ...new Map(
      list.map((p) => [Math.ceil((30 * (p.at - from)) / span), p]),
    ).values(),
  ];
}
const filters: [keyof Choice, string, string][] = [
  ["side", "Color", "Both colors"],
  ["speed", "Speed", "Any speed"],
  ["family", "Opening", "Any opening"],
  ["foe", "Opponent", "People and bots"],
];
/** What the games, or each of them, are divided into. */
const division = ([p]: Part[]) =>
  p.id === "white" ? "Colors" : p.id in speedName ? "Speeds" : "Phases";
const blundersIn = (g: Mine) =>
  g.rows.filter((r) => r.white === g.white && r.label === "Blunder").length;
export function TrendPage({
  games,
  theme,
  book,
  me,
  go,
  open,
  topics,
}: PageProps) {
  const [view, setView] = useState(last),
    set = (patch: Partial<View>) => {
      last = { ...view, ...patch };
      setView(last);
    };
  const offered = useMemo(() => options(games), [games]),
    known = useMemo(() => measured(games).reverse(), [games]),
    choice = settle(view.choice, offered),
    range = view.range || fitting(games),
    there: Topic[] = [
      ...known,
      "score",
      "games",
      ...(known.includes("accuracy") ? (["blunders", "moves"] as const) : []),
    ];
  const picked = useMemo(
    () => narrow(games, choice),
    [games, choice.side, choice.speed, choice.family, choice.foe],
  );
  const x = useMemo(() => {
    const now = Date.now(),
      { list, sum, was } = compared(picked, range, now, games[0]?.date),
      { from, to } = frame(list, range, now),
      { from: start, before = start } = stretch(range, now),
      old = picked.filter((g) => g.date >= before && g.date < start),
      // Single games lie hundreds of points apart, so it takes twice as many.
      rated = (l: Mine[]) =>
        l.filter((g) => g.rating !== undefined).length >= 2 * enough,
      // No game is measured closer than to ten points.
      level = (l: Mine[]) => {
        const n = levelOf(l);
        return n && Math.round(n / 10) * 10;
      };
    /** One number for each eighth of the time. */
    const cut = (value: (l: Mine[]) => number) =>
      slices(list, from, to, 8, value).map((value, i) => ({
        name: date(from + (i * (to - from)) / 8),
        value: Number.isNaN(value) ? undefined : value,
      }));
    return {
      list,
      sum,
      was,
      from,
      to,
      level: level(list),
      before: rated(list) && rated(old) ? level(old) : undefined,
      played: cut((l) => l.length),
      blunders: cut((l) => {
        // A game too short to judge is no game without a blunder.
        const done = l.filter((g) => g.accuracy !== undefined);
        return done.reduce((s, g) => s + blundersIn(g), 0) / done.length;
      }),
      labels: labelled(list),
      kinds: pools(list),
      rating: ratingName(pools(games)),
    };
  }, [games, picked, range]);
  // Until one is chosen, it is the first curve that has a few games, or any.
  // Without one, the last says what is missing.
  const has = (least: number) =>
      known.find((m) => spots(x.list, m, x.kinds[0]?.id).length >= least),
    topic =
      there.find((t) => t === view.topic) ??
      has(few) ??
      has(1) ??
      known.at(-1) ??
      there[0],
    metric = known.find((m) => m === topic);
  // Asked for only when it is shown, and the page does not wait for it.
  const wanted = topic === "accuracy" && view.look.accuracy ? x.list : none,
    seen = useDeferredValue(wanted, none),
    split = useMemo(() => parts(x.list, seen === x.list), [x.list, seen]);
  const pool = x.kinds.find((p) => p.id === view.look.elo) || x.kinds[0];
  const { dots, line, exact, drawn, top } = useMemo(() => {
    const list: Spot[] = metric ? spots(x.list, metric, pool?.id) : [],
      // A rating is a running average already. Single games are not.
      exact = metric === "elo" && list.length <= 40;
    return {
      exact,
      dots: list.map((p): Dot => ({
        id: p.g.id,
        at: p.at,
        value: p.value,
        tone: word(p.g),
        name: [
          date(p.at),
          [word(p.g), "against", p.g.foe].filter(Boolean).join(" "),
          shown(metric!, p.value),
        ].join(", "),
      })),
      line: exact
        ? list
        : metric === "elo"
          ? thinned(list)
          : list.length > 5
            ? steady(list)
            : [],
      /** The games in the picture. */
      drawn: metric ? list.map((p) => p.g) : x.list,
      top:
        list.length > 2
          ? list.reduce((a, b) => (b.value > a.value ? b : a))
          : undefined,
    };
  }, [x.list, metric, pool?.id]);
  useArrows(
    ["ArrowUp", "ArrowDown"],
    there.indexOf(topic),
    known.length && there.length,
    (i) => set({ topic: there[i] }),
  );
  // A game that has its review already would show nothing new here.
  const unread = games.findLast((g) => !g.rows.length);
  if (!games.length || !known.length)
    return (
      <Stage name="trends" field={<Someday />}>
        {topics}
        <Say
          title={
            unread
              ? "Your games are here"
              : games.length
                ? "Only short games so far"
                : "No games yet"
          }
        >
          {unread
            ? "Let’s look at one together."
            : games.length
              ? "Give me a longer one."
              : "Play me a game and I’ll start drawing your curve."}
        </Say>
        <div className="acts">
          <button onClick={() => go({ room: "library", tab: "all" })}>
            Open the library
          </button>
          <Onward waiting={unread} go={go} />
        </div>
      </Stage>
    );
  const { sum, was, labels } = x,
    all = labels.reduce((s, l) => s + l.each, 0),
    waiting = x.list.findLast((g) => !g.rows.length),
    /** Nothing of the kind is known about any of these games. */
    bare = metric
      ? !dots.length
      : (topic === "blunders" || topic === "moves") && !sum.reviewed,
    // These games are there, and nobody has looked at them yet.
    unseen = bare && metric !== "elo" && !!waiting,
    nothing = !sum.games
      ? "No games of yours in here"
      : !bare
        ? ""
        : metric === "elo"
          ? "No rating in these games"
          : unseen
            ? "I haven’t looked at these games yet"
            : "These games are too short to judge";
  /** The number of every row, and the one it is held against. */
  const figures: Record<
    Topic,
    {
      name: string;
      now?: number;
      was?: number;
      digits?: number;
      unit?: string;
      good?: "up" | "down";
    }
  > = {
    accuracy: {
      name: "Accuracy",
      now: sum.accuracy,
      was: was.accuracy,
      digits: 1,
      good: "up",
    },
    rating: { name: "Game rating", now: x.level, was: x.before, good: "up" },
    elo: {
      name: x.rating,
      now: pool?.last,
      was: pool?.games > 1 ? pool.first : undefined,
      good: "up",
    },
    score: {
      name: "Score",
      now: sum.score,
      was: was.score,
      unit: "%",
      good: "up",
    },
    games: {
      name: sum.games === 1 ? "Game" : "Games",
      now: sum.games,
      was: was.games,
    },
    blunders: {
      name: "Blunders per game",
      now: sum.blunders,
      was: was.blunders,
      digits: 1,
      good: "down",
    },
    moves: { name: "Moves per game", now: labels.length ? all : undefined },
  };
  const looks: [string, string][] =
      topic === "accuracy" && labels.length
        ? [
            ["", "Games"],
            ...split.map((l): [string, string] => [division(l), division(l)]),
          ]
        : topic === "elo"
          ? x.kinds.map((p) => [p.id, p.name + " " + p.last])
          : topic === "moves" && labels.length
            ? [
                ["", "All moves"],
                ["bad", "Mistakes"],
              ]
            : [],
    look = looks.find(([id]) => id === view.look[topic])?.[0] ?? looks[0]?.[0],
    part = metric === "accuracy" && split.find((l) => division(l) === look);
  /** One thing worth knowing about the picture. */
  function remark() {
    if (!labels.length)
      return waiting
        ? "Review a few of these and I’ll show you where the points go."
        : "A few more games and I’ll show you where the points go.";
    if (part) return compare(part);
    if (top && metric)
      return {
        accuracy:
          "The best was against " +
          top.g.foe +
          ", with " +
          one(top.value) +
          ".",
        rating:
          "The best was against " +
          top.g.foe +
          ", played like " +
          top.value +
          ".",
        elo:
          "The highest was " + top.value + ", on " + kept(date(top.at)) + ".",
      }[metric];
    if (topic === "score") return bySide(x.list);
    if (topic === "blunders") return clean(x.list);
    if (topic !== "moves") return "";
    const share = (names: string[]) =>
      Math.round(
        (100 *
          labels.reduce(
            (s, l) => s + (names.includes(l.name) ? l.each : 0),
            0,
          )) /
          all,
      ) + "% of your moves ";
    return look
      ? share(["Inaccuracy", "Mistake", "Miss", "Blunder"]) +
          "cost you something."
      : share(["Brilliant", "Great", "Best"]) + "are the best there are.";
  }
  const f = figures[topic],
    by = Number(((f.now ?? 0) - (f.was ?? f.now ?? 0)).toFixed(f.digits));
  function picture() {
    if (nothing || (!labels.length && ["blunders", "moves"].includes(topic)))
      return <Beginning theme={theme} />;
    if (part)
      return (
        <Columns
          name={"Accuracy, " + look!.toLowerCase()}
          list={part.map((p) => ({
            name: p.name,
            value: p.value,
            title:
              p.name +
              " " +
              (p.value === undefined ? "—" : one(p.value)) +
              ", " +
              p.games +
              (p.games === 1 ? " game" : " games"),
          }))}
          most={100}
          show={one}
        />
      );
    if (metric)
      return (
        <Chart
          {...{ dots, line, exact, tip }}
          from={x.from}
          to={x.to}
          bounds={metric === "accuracy" ? [0, 100] : [0, 4000]}
          // A rating that hardly moves fits into ranks of 25 points.
          least={metric === "accuracy" ? 30 : 175}
          name={f.name + " by game"}
          open={(id) => open(id)}
        />
      );
    if (topic === "score")
      return (
        <Columns
          name="Score"
          list={[
            { name: "Won", value: sum.won, tone: "good" },
            { name: "Drawn", value: sum.drawn, tone: "off" },
            { name: "Lost", value: sum.lost, tone: "bad" },
          ]}
          most={below([sum.won, sum.drawn, sum.lost])}
        />
      );
    if (topic === "moves")
      return (
        <Moves
          bad={look === "bad"}
          list={labels.map((l) => ({ name: l.name, me: l.each }))}
        />
      );
    const list = topic === "games" ? x.played : x.blunders;
    return (
      <Columns
        name={f.name}
        list={list}
        most={below(list.map((l) => l.value))}
        show={topic === "games" ? String : each}
      />
    );
  }
  function tip(id: string) {
    const g = x.list.find((g) => g.id === id)!,
      card = describe(g.s, book, me);
    return (
      <>
        <Diagram p={card.p} theme={theme} flip={!g.white} last={card.last} />
        <div>
          <h2>{shown(metric!, metric === "elo" ? g.elo! : g[metric!]!)}</h2>
          <p>
            {word(g) && <b className={word(g)}>{said[word(g)]} </b>}
            against {g.foe} {g.foeElo}
          </p>
          {g.opening && <p>{spelled(g.opening)}</p>}
          <p>
            {date(g.date, true)}
            {g.speed && " · " + speedName[g.speed]}
          </p>
        </div>
      </>
    );
  }
  return (
    <Stage name="trends" field={picture()}>
      {topics}
      <Seg
        label="Range"
        value={range}
        options={ranges}
        choose={(range) => set({ range })}
      />
      <Say
        who={
          <Guide
            mood={
              by && f.good && by > 0 === (f.good === "up") ? "happy" : "calm"
            }
          />
        }
        title={
          nothing ||
          (by
            ? (by > 0 ? "Up " : "Down ") + Math.abs(by).toFixed(f.digits)
            : drawn.length + (drawn.length === 1 ? " game" : " games")) +
            " " +
            (range === "all" ? since(drawn[0].date) : "in " + range + " days")
        }
        foot={
          looks.length > 1 && (
            <Views
              label={f.name}
              value={look}
              options={looks}
              choose={(id) => set({ look: { ...view.look, [topic]: id } })}
            />
          )
        }
      >
        {!nothing && (
          <p>
            {((metric && !part) || topic === "games") && <Went games={drawn} />}
            {remark()}
          </p>
        )}
      </Say>
      <Rows label="Numbers">
        {there.map((id) => {
          const { name, now, was, digits, unit = "", good } = figures[id];
          return (
            <Row
              key={id}
              data-metric={known.find((m) => m === id)}
              data-tile={id}
              on={id === topic}
              lead={now === undefined ? "—" : now.toFixed(digits) + unit}
              note={
                <>
                  {id === "elo" &&
                    x.kinds.length > 1 &&
                    pool.name.split(" · ")[0] + " "}
                  <Delta {...{ now, was, good, digits }} />
                </>
              }
              press={() => set({ topic: id })}
            >
              {name}
            </Row>
          );
        })}
      </Rows>
      {filters.some(([k]) => offered[k].length) && (
        <div className="seg filters">
          {filters.map(
            ([k, label, any]) =>
              offered[k].length > 0 && (
                <Select
                  key={k}
                  {...{ label, any }}
                  value={choice[k]}
                  options={offered[k]}
                  choose={(v) => set({ choice: { ...choice, [k]: v } })}
                />
              ),
          )}
          {Object.values(choice).some(Boolean) && (
            <button onClick={() => set({ choice: whole })}>Clear</button>
          )}
        </div>
      )}
      <div className="acts">
        {nothing && !unseen ? (
          <button
            className="go"
            onClick={() => set({ range: "all", choice: whole })}
          >
            Show all games
          </button>
        ) : (
          <Onward waiting={waiting} go={go} />
        )}
      </div>
    </Stage>
  );
}
const said: Record<string, string> = {
  won: "Won",
  drawn: "Drew",
  lost: "Lost",
};
/** The part that stands out, when one is far enough from the others. */
function compare(list: Part[]) {
  const sure = list
      .filter((p) => p.value !== undefined)
      .sort((a, b) => a.value! - b.value!),
    [low, next] = sure,
    high = sure.at(-1);
  if (sure.length < 2) return "";
  if (high!.value! - low.value! < 2) return "There is little between them.";
  const kind = division(list),
    gap = high!.value! - sure.at(-2)!.value!;
  if (kind === "Colors") return "You play better with " + high!.name + ".";
  return next.value! - low.value! >= gap
    ? kind === "Phases"
      ? "The " + low.name.toLowerCase() + " costs you the most."
      : "You have the most trouble in " + low.name.toLowerCase() + " games."
    : kind === "Phases"
      ? "The " + high!.name.toLowerCase() + " is your best part."
      : "You play best in " + high!.name.toLowerCase() + " games.";
}
/** What the games with White brought, and those with Black. */
function bySide(list: Mine[]) {
  const [white, black] = (["white", "black"] as const).map(
    (side) => summed(narrow(list, { ...whole, side })).score,
  );
  return white === undefined || black === undefined
    ? ""
    : Math.round(white) +
        "% with White, " +
        Math.round(black) +
        "% with Black.";
}
function clean(list: Mine[]) {
  const done = list.filter((g) => g.accuracy !== undefined),
    none = done.filter((g) => !blundersIn(g)).length;
  return none
    ? none + " of " + done.length + " games without a single one."
    : "There was one in every game.";
}
/** How the games went, in the colors of their points. */
function Went({ games }: { games: Mine[] }) {
  const sum = summed(games),
    list = (
      [
        ["won", "good"],
        ["drawn", "soft"],
        ["lost", "bad"],
      ] as const
    ).filter(([k]) => sum[k]);
  return (
    list.length > 0 && (
      <>
        {list.map(([k, tone], i) => (
          <Fragment key={k}>
            {i > 0 && ", "}
            <b className={tone}>
              {sum[k]} {k}
            </b>
          </Fragment>
        ))}
        .{" "}
      </>
    )
  );
}
/** The chart as it will look one day, faint and without a number. */
function Someday() {
  const d =
    "M115 640C190 620 220 560 300 580S400 660 480 620 600 500 650 400 720 250 785 130";
  return (
    <Squares>
      <div className="plot">
        <svg viewBox="0 0 800 800" opacity={0.45} aria-hidden>
          <g className="trend">
            <path d={d} />
            <path d={d} />
          </g>
        </svg>
      </div>
    </Squares>
  );
}
/** As many of the labels of moves are good ones. The others are mistakes. */
export const GOOD = 7;
/** The moves of a game by their labels, all mistakes as one or only these. */
export function Moves({
  list,
  bad,
}: {
  list: { name: string; me: number; foe?: number }[];
  bad: boolean;
}) {
  const wrong = list.slice(GOOD),
    all = (of: "me" | "foe") => wrong.reduce((s, l) => s + (l[of] ?? NaN), 0),
    shown = bad
      ? wrong
      : [
          ...list.slice(0, GOOD),
          { name: "Mistakes", me: all("me"), foe: all("foe") || undefined },
        ];
  return (
    <Columns
      name="Moves per game"
      list={shown.map(({ name, me, foe }, i) => ({
        name: foe === undefined ? name : name + "\nthey " + each(foe),
        value: me,
        other: foe,
        tone: bad || i === GOOD ? "bad" : undefined,
        title:
          foe === undefined
            ? undefined
            : name + ": you " + each(me) + ", opponents " + each(foe),
      }))}
      most={below(shown.flatMap((l) => [l.me, l.foe]))}
      show={each}
    />
  );
}
/** The yellow field: a look at a game nobody looked at, or one more game. */
export const Onward = ({
  waiting,
  go,
}: { waiting?: Mine } & Pick<PageProps, "go">) => (
  <button
    className="go"
    onClick={() =>
      go(waiting ? { room: "review", id: waiting.id } : { room: "bots" })
    }
  >
    {waiting ? "Review a game" : "Play a bot"}
  </button>
);
/** What the picture can show as well, in words on the coach's line. */
export const Views = ({
  label,
  value,
  options,
  choose,
}: {
  label: string;
  value?: string;
  options: [string, string][];
  choose: (id: string) => void;
}) =>
  // The ratings of two sites do not fit on the line.
  options.reduce((n, [, name]) => n + name.length + 2, 0) > 40 ? (
    <Select {...{ label, value, options, choose }} />
  ) : (
    <div className="views" role="group" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={id} aria-pressed={id === value} onClick={() => choose(id)}>
          {name}
        </button>
      ))}
    </div>
  );
/** A list that opens. It says what it is about until something is chosen. */
export function Select({
  label,
  any,
  value,
  options,
  choose,
}: {
  label: string;
  /** The first of the list, when one may choose nothing. */
  any?: string;
  value?: string;
  options: [string, string][];
  choose: (value: string) => void;
}) {
  const name = options.find(([v]) => v === value)?.[1];
  return (
    <select
      aria-label={label}
      aria-current={!!name || undefined}
      value={value}
      onChange={({ target }) => {
        choose(target.value);
        // It takes the keyboard back as it closes. The arrows are for the rows.
        setTimeout(() => target.blur());
      }}
    >
      <button>
        {/* In a narrow place "Sicilian Defense" is the Sicilian. */}
        <span>
          {name ? spelled(name).replace(/ (Defense|Game|System)$/, "") : label}
        </span>
      </button>
      {any && <option value="">{any}</option>}
      {options.map(([value, name]) => (
        <option key={value} value={value}>
          {spelled(name)}
        </option>
      ))}
    </select>
  );
}
/** Two arrow keys that lead from one thing of a list to the next. */
export function useArrows(
  [back, on]: [string, string],
  at: number,
  count: number,
  to: (i: number) => void,
) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const next = at + (e.key === back ? -1 : e.key === on ? 1 : 0);
      if (
        next === at ||
        (e.target as HTMLElement).closest("select, .plot") ||
        document.querySelector(".modal")
      )
        return;
      e.preventDefault();
      if (next < 0 || next >= count) return;
      // Enter is for the yellow field, not for the row that was pressed last.
      (document.activeElement as HTMLElement).blur();
      to(next);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
}
/** Goes through the examples of a page, also with the arrow keys. */
export function Turn({
  at,
  count,
  to,
  children,
}: {
  at: number;
  count: number;
  to: (i: number) => void;
  /** What stands between the arrows. */
  children: ReactNode;
}) {
  useArrows(["ArrowLeft", "ArrowRight"], at, count, to);
  return (
    <div className="walk">
      <button title="Previous" disabled={at < 1} onClick={() => to(at - 1)}>
        <Icon name="back" />
      </button>
      {children}
      <button title="Next" disabled={at > count - 2} onClick={() => to(at + 1)}>
        <Icon name="next" />
      </button>
    </div>
  );
}
