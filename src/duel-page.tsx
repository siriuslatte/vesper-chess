// The Opponents page of the Progress room: the student next to the people they
// played, the games that turned around, and what a loss or a late hour does.
import { useMemo, useState, type ReactNode } from "react";
import { Beginning, Board } from "./board";
import { Columns } from "./chart";
import { Guide } from "./coach";
import { duel, turns, type Pair, type Turn as Turned } from "./duel";
import { INITIAL_FEN, replay } from "./game";
import type { PageProps } from "./games";
import { Row, Rows, Say, Stage } from "./kit";
import { flagged, written } from "./pace";
import { inWords, rhythm, type Contrast } from "./rhythm";
import { below } from "./scales";
import { speedName } from "./sync";
import {
  each,
  GOOD,
  kept,
  Moves,
  one,
  Onward,
  Select,
  Turn,
  useArrows,
  Views,
} from "./trend-page";
import {
  fitting,
  narrow,
  options,
  ranges,
  stretch,
  whole,
  type Choice,
  type Range,
} from "./trends";
type Topic =
  "accuracy" | "spent" | "left" | "moves" | "won" | "lost" | "loss" | "late";
type View = {
  range?: Range;
  foe: Choice["foe"];
  topic: Topic;
  /** All moves in the place of the mistakes. */
  all?: boolean;
  /** The games on the board, one of the won positions and one of the lost. */
  won?: string;
  lost?: string;
};
/** A row: the number of the student, what it is about, and the other one. */
type Item = {
  id: Topic;
  name: string;
  lead: string;
  note: string;
  title?: string;
};
// Kept while the app runs, so a look at a game leads back to the same view.
let last: View = { foe: "", topic: "accuracy" };
const took = (s: number) => (s < 9.95 ? s.toFixed(1) : Math.round(s)) + " s";
const percent = (x: number) => Math.round(100 * x) + "%";
/** What came of a position that was as good as won, or as lost. */
const fate = (x: Turned, won: boolean) =>
  x.good
    ? won
      ? "Won"
      : "Saved"
    : flagged(x.g)
      ? "Lost on time"
      : won
        ? "Got away"
        : "Lost";
/** The last games in a row, green for those that went well. */
const Strip = ({
  list,
  at,
  name,
  to,
}: {
  list: Turned[];
  at: number;
  name: (x: Turned) => string;
  to: (i: number) => void;
}) => (
  <Turn at={at} count={list.length} to={to}>
    <div className="outcomes">
      {list.map((x, i) => (
        <button
          key={x.g.id}
          className={x.good ? "good" : "bad"}
          aria-current={i === at || undefined}
          title={name(x)}
          aria-label={name(x) + ", " + written(x.g, x.i)}
          onClick={() => to(i)}
        />
      ))}
    </div>
  </Turn>
);
/** The student in one column and the others in the next. */
const Two = ({
  name,
  pair: { me, foe },
  most = below([me, foe]),
  show,
}: {
  name: string;
  pair: Pair;
  most?: number;
  show: (n: number) => string;
}) => (
  <Columns
    {...{ name, most, show }}
    list={[
      { name: "You", value: me },
      { name: "Opponents", value: foe, tone: "off" },
    ]}
  />
);
/** The same for a habit: the games it is about, and all others like them. */
const Habit = ({
  name,
  names,
  c,
}: {
  name: string;
  /** Short below the columns, and the second one in full. */
  names: [string, string, string?];
  c: Contrast;
}) => (
  <Columns
    name={name}
    most={100}
    show={one}
    list={[c.here, c.there].map((value, i) => ({
      name: names[i] + "\n" + c.games[i] + " games",
      value,
      tone: i ? "off" : undefined,
      title:
        ((i && names[2]) || names[i]) +
        ": " +
        one(value) +
        ", " +
        c.games[i] +
        " games",
    }))}
  />
);
export function DuelPage({ games, theme, go, open, topics }: PageProps) {
  const [view, setView] = useState(last),
    set = (patch: Partial<View>) => {
      last = { ...view, ...patch };
      setView(last);
    };
  const offered = useMemo(() => options(games).foe, [games]),
    range = view.range || fitting(games),
    foe = offered.some(([v]) => v === view.foe) ? view.foe : "";
  const { d, won, lost, waiting } = useMemo(() => {
    const { from } = stretch(range),
      list = narrow(games, { ...whole, foe }).filter((g) => g.date >= from);
    return {
      d: duel(list),
      ...turns(list),
      // Only a game of this stretch can change what the page says.
      waiting: list.findLast((g) => !g.rows.length),
    };
  }, [games, range, foe]);
  // Habits take all the games there are, or there would never be enough.
  const habits = useMemo(() => rhythm(games), [games]);
  const wrong = (of: "me" | "foe") =>
    d!.labels.slice(GOOD).reduce((s, l) => s + l[of], 0);
  const against = (
      id: Topic,
      name: string,
      show: (n: number) => string,
      pair?: Pair,
    ): Item[] =>
      pair
        ? [
            {
              id,
              name,
              lead: show(pair.me),
              note: "they " + show(pair.foe),
              title: pair.games + " games",
            },
          ]
        : [],
    turned = (id: Topic, name: string, list: Turned[], end: string): Item => ({
      id,
      name,
      lead: String(list.filter((x) => x.good).length),
      note: list.length ? "of " + list.length + " " + end : "",
    }),
    habit = (id: Topic, name: string, end: string, c?: Contrast): Item[] =>
      c
        ? [{ id, name, lead: one(c.here), note: one(c.there) + " " + end }]
        : [];
  const rows = d
    ? [
        ...against("accuracy", "Accuracy", one, d.accuracy),
        ...against("spent", "Time per move", took, d.spent),
        ...against("left", "Clock left", percent, d.left),
        ...against("moves", "Mistakes per game", each, {
          me: wrong("me"),
          foe: wrong("foe"),
          games: d.games,
        }),
        turned("won", "Won positions", won, "won"),
        turned("lost", "Lost positions", lost, "saved"),
        ...habit("loss", "After a loss", "otherwise", habits.loss),
        ...habit("late", "Late in the evening", "earlier", habits.late),
      ]
    : [];
  const at = Math.max(
      0,
      rows.findIndex((r) => r.id === view.topic),
    ),
    topic = rows[at]?.id;
  useArrows(["ArrowUp", "ArrowDown"], at, rows.length, (i) =>
    set({ topic: rows[i].id }),
  );
  // Wins that got away are worth a look first, and losses that did not come.
  const sort = topic === "won" || topic === "lost" ? topic : undefined,
    list = (sort === "won" ? won : sort === "lost" ? lost : []).slice(-40),
    pick =
      list.find((x) => x.g.id === view[sort!]) ||
      list.findLast((x) => x.good === (sort === "lost")) ||
      list.at(-1);
  const p = useMemo(
    () =>
      pick &&
      replay({
        fen: pick.g.s.pgn.match(/\[FEN "([^"]+)"\]/)?.[1] || INITIAL_FEN,
        moves: pick.g.ucis.slice(0, pick.i),
      }).p,
    [pick],
  );
  /** The picture of the chosen row, the coach's words and the line below. */
  function show(): {
    field: ReactNode;
    title: ReactNode;
    text: string;
    foot?: ReactNode;
    happy?: boolean;
  } {
    if (!d)
      return {
        field: <Beginning theme={theme} />,
        title: waiting ? "Too few reviews" : "Too few games",
        text: waiting
          ? "Review a few games and I’ll hold you against your opponents."
          : "A few more games and I’ll hold you against your opponents.",
      };
    if (sort) {
      const won = sort === "won";
      if (!pick)
        return {
          field: <Beginning theme={theme} />,
          title: won ? "No won positions" : "No lost positions",
          text: won
            ? "You were never clearly winning in these games."
            : "You were never clearly lost in these games.",
          happy: !won,
        };
      const move = kept(written(pick.g, pick.i));
      return {
        field: (
          <Board
            key={pick.g.id}
            grid={p!.board}
            pos={p}
            theme={theme}
            flip={!pick.g.white}
            last={pick.g.ucis[pick.i - 1]}
          />
        ),
        title: (
          <>
            {fate(pick, won)} <small>against {pick.g.foe}</small>
          </>
        ),
        text: won
          ? "Before " +
            move +
            " you were " +
            (pick.good ? "" : "still ") +
            "clearly winning."
          : "Before " +
            move +
            " you were clearly lost" +
            (pick.good
              ? ", and you still " + (pick.g.score === 1 ? "won." : "drew.")
              : "."),
        foot: (
          <Strip
            list={list}
            at={list.indexOf(pick)}
            name={(x) => x.g.foe + " · " + fate(x, won)}
            to={(i) => set({ [sort]: list[i].g.id })}
          />
        ),
        happy: pick.good,
      };
    }
    if (topic === "loss" || topic === "late") {
      const c = habits[topic]!,
        loss = topic === "loss",
        // Never two kinds of games mixed, so it says which one it is.
        kind = c.speed && speedName[c.speed];
      return {
        field: (
          <Habit
            name={loss ? "The next game" : "Late in the evening"}
            names={
              loss
                ? ["After a loss", "Otherwise", "After a win or draw"]
                : ["After ten", "Earlier"]
            }
            c={c}
          />
        ),
        title: loss
          ? "The next " +
            (kind ? kind.toLowerCase() + " " : "") +
            "game" +
            (c.bots ? " against a bot" : "")
          : (kind || "Games") +
            (c.bots ? " against bots" : "") +
            " late in the evening",
        text: inWords(topic, c),
        happy: c.way === "up",
      };
    }
    if (topic === "moves") {
      const [most, least] = ends(
        d.labels
          .slice(GOOD)
          .map((l) => ({ name: plural[l.name], by: l.me - l.foe })),
        0.1,
      );
      const by = wrong("me") - wrong("foe");
      return {
        field: <Moves list={d.labels} bad={!view.all} />,
        title:
          "You go wrong " +
          (Math.abs(by) < 0.25
            ? "just as often"
            : by < 0
              ? "less often"
              : "more often"),
        text:
          most && least
            ? "You have more " +
              most +
              " than they do, and fewer " +
              least +
              "."
            : most
              ? "You have more " + most + " than they do."
              : least
                ? "You have fewer " + least + " than they do."
                : "It is the same with every kind.",
        foot: (
          <Views
            label="Moves per game"
            value={view.all ? "all" : ""}
            options={[
              ["", "Mistakes"],
              ["all", "All moves"],
            ]}
            choose={(v) => set({ all: !!v })}
          />
        ),
        happy: by < -0.25,
      };
    }
    if (topic === "spent" || topic === "left") {
      const pair = d[topic]!,
        by = topic === "spent" ? pair.me / pair.foe - 1 : pair.me - pair.foe,
        level = Math.abs(by) < (topic === "spent" ? 0.1 : 0.04);
      return {
        field: (
          <Two
            name={topic === "spent" ? "Time per move" : "Clock left"}
            pair={pair}
            most={topic === "left" ? 1 : undefined}
            show={topic === "left" ? percent : took}
          />
        ),
        title:
          topic === "spent"
            ? level
              ? "As fast as your opponents"
              : by < 0
                ? "Faster than your opponents"
                : "Slower than your opponents"
            : level
              ? "As much time left as they have"
              : by < 0
                ? "Less time left than they have"
                : "More time left than they have",
        text: "In " + pair.games + " games against people.",
      };
    }
    const by = d.accuracy.me - d.accuracy.foe,
      [best, worst] = ends(
        d.phases.map((p) => ({ name: p.name.toLowerCase(), by: p.me - p.foe })),
        1,
      );
    return {
      field: d.phases.length ? (
        <Columns
          name="Accuracy by phase"
          list={d.phases.map((p) => ({
            name: p.name + "\nthey " + one(p.foe),
            value: p.me,
            other: p.foe,
            title:
              p.name +
              ": you " +
              one(p.me) +
              ", opponents " +
              one(p.foe) +
              ", " +
              p.games +
              (p.games === 1 ? " game" : " games"),
          }))}
          most={100}
          show={one}
        />
      ) : (
        <Two name="Accuracy" pair={d.accuracy} most={100} show={one} />
      ),
      title:
        Math.abs(by) < 1
          ? "Level with your opponents"
          : by > 0
            ? "Ahead of your opponents"
            : "Behind your opponents",
      text:
        best && worst
          ? "You gain in the " + best + " and lose in the " + worst + "."
          : best
            ? "You gain the most in the " + best + "."
            : worst
              ? "You lose the most in the " + worst + "."
              : d.phases.length
                ? "It is the same in every phase."
                : "",
      happy: by >= 1,
    };
  }
  const { field, title, text, foot, happy } = show();
  return (
    <Stage name="trends duel" field={field}>
      {topics}
      <div className="seg" role="group" aria-label="Range">
        {ranges.map(([id, name]) => (
          <button
            key={id}
            aria-pressed={id === range}
            onClick={() => set({ range: id })}
          >
            {name}
          </button>
        ))}
        {offered.length > 0 && (
          <Select
            label="Opponent"
            any="People and bots"
            value={foe}
            options={offered}
            choose={(v) => set({ foe: v as Choice["foe"] })}
          />
        )}
      </div>
      <Say who={<Guide mood={happy ? "happy" : "calm"} />} {...{ title, foot }}>
        {text}
      </Say>
      <Rows label="Numbers">
        {rows.map((r) => (
          <Row
            key={r.id}
            data-row={r.id}
            data-turns={r.id === "won" || r.id === "lost" ? r.id : undefined}
            data-habit={r.id === "loss" || r.id === "late" ? r.id : undefined}
            on={r.id === topic}
            lead={r.lead}
            note={r.note}
            title={r.title}
            press={() => set({ topic: r.id })}
          >
            {r.name}
          </Row>
        ))}
      </Rows>
      <div className="acts">
        {pick ? (
          <button
            className="go"
            title={written(pick.g, pick.i) + " against " + pick.g.foe}
            onClick={() => open(pick.g.id, pick.i)}
          >
            Open game
          </button>
        ) : (
          <Onward waiting={waiting} go={go} />
        )}
      </div>
    </Stage>
  );
}
const plural: Record<string, string> = {
  Inaccuracy: "inaccuracies",
  Mistake: "mistakes",
  Miss: "misses",
  Blunder: "blunders",
};
/** Where the student is furthest ahead and furthest behind, if clearly. */
function ends(list: { name: string; by: number }[], least: number) {
  const sorted = [...list].sort((a, b) => b.by - a.by),
    [high] = sorted,
    low = sorted.at(-1);
  return [
    high?.by >= least ? high.name : undefined,
    low && low.by <= -least ? low.name : undefined,
  ];
}
