// What stands beside an exercise: where the student is, the results so far and
// the last days, and what there is to say once it is over. Nothing here says
// anything about a puzzle that is not solved yet.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Board as Grid } from "chessops/board";
import type { Chess } from "chessops/chess";
import { Icon, type Theme as Skin } from "./art";
import { Badge } from "./badge";
import { Board } from "./board";
import { Delta, Spark } from "./chart";
import { Face } from "./figures";
import { tagIn } from "./game";
import { Rest, Row, Rows, Say, Stage, Track, type Mark } from "./kit";
import { statedRating, type Slip } from "./mistakes";
import type { Puzzle } from "./online";
import { phases, readLog } from "./progress";
import type { Study } from "./store";
import {
  groups,
  lastDays,
  lately,
  levels,
  score,
  themeOf,
  themeRating,
  today,
  unfold,
  type Kept,
} from "./tactics";
/** What is on the board when nobody has to move. */
export type Picture = { grid: Grid; pos?: Chess; last?: string; flip: boolean };
export const Still = ({
  skin,
  of = { grid: Grid.empty(), flip: false },
}: {
  skin: Skin;
  of?: Picture;
}) => <Board theme={skin} {...of} />;
/** A session in tens: how each exercise went, and the one on the board. */
function Results({
  marks,
  at,
  size,
}: {
  marks: boolean[];
  /** The place of the exercise on the board. */
  at: number;
  /** Exercises in the session. */
  size: number;
}) {
  const from = 10 * Math.floor(Math.max(0, Math.min(at, size - 1)) / 10),
    list = Array.from({ length: Math.min(10, size - from) }, (_, i): Mark => {
      const ok = marks[from + i];
      return ok
        ? "right"
        : ok === false
          ? "wrong"
          : from + i === at
            ? "now"
            : "";
    });
  return (
    <Track
      marks={list}
      label={
        marks.length
          ? marks.filter(Boolean).length + " of " + marks.length + " right"
          : "No results yet"
      }
    >
      {(i) =>
        list[i] === "right" ? (
          <Icon name="check" />
        ) : (
          list[i] === "wrong" && <Icon name="close" />
        )
      }
    </Track>
  );
}
/**
 * The part that stays while one exercise follows the other. Its first row
 * opens the numbers behind it, in the place of what is below.
 */
export function Beside({
  standing,
  title,
  numbers,
  marks,
  at,
  size,
  children,
}: {
  /** Where the student is, as the inside of a row. */
  standing: ReactNode;
  title?: string;
  numbers: ReactNode;
  children: ReactNode;
} & Parameters<typeof Results>[0]) {
  const [deep, look] = useState(false);
  useEffect(() => {
    if (!deep) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".modal")) return;
      e.stopPropagation();
      look(false);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [deep]);
  return (
    <>
      <button
        className="entry standing"
        title={title}
        aria-pressed={deep}
        onClick={() => look(!deep)}
      >
        {standing}
      </button>
      <Results {...{ marks, at, size }} />
      <div className="below">{deep ? numbers : children}</div>
    </>
  );
}
/** The rating, how far it has moved, and its way there. */
export function Level({
  kept,
  climb,
  delta,
}: {
  kept: Kept;
  /** The rating when the session began and after each of its puzzles. */
  climb: number[];
  /** What the puzzle on the board changed, once it is over. */
  delta?: number;
}) {
  const day = today(kept)?.change,
    by = delta ?? day;
  return (
    <>
      <span className="lead">{kept.rating}</span>
      <b>Rating</b>
      {!!by && (
        <span>
          <Delta now={kept.rating} was={kept.rating - by} good="up" />
          {delta === undefined && <span className="soft"> today</span>}
        </span>
      )}
      <span className="note">
        {kept.played ? (
          <Spark values={[...levels(kept), ...climb]} />
        ) : (
          "From easy to master level"
        )}
      </span>
    </>
  );
}
/**
 * How often a missed puzzle was solved on the day it came back. Solving it
 * right away does not count as one of the three.
 */
export function Repeats({
  kept,
  puzzle,
  comes,
}: {
  kept: Kept;
  puzzle: Puzzle;
  comes?: string;
}) {
  const box =
    comes === "Learned" ? 4 : kept.again[puzzle.id]?.progress.box || 1;
  return (
    <>
      <span className="lead">{box - 1} of 3</span>
      <b>Repeats</b>
      <span className="note">{comes}</span>
    </>
  );
}
/** Mistakes from own games that were practiced on each of the last days. */
const fixed = () => {
  const log = readLog(localStorage.getItem("activity"));
  return lastDays().map((key) => ({
    key,
    solved: log[key]?.fixes || 0,
    missed: 0,
  }));
};
/** Who the mistake was made against. */
export function Against({
  slip,
  game,
  comes,
}: {
  slip: Slip;
  game?: Study;
  comes?: string;
}) {
  const done = fixed().at(-1)!.solved;
  return (
    <>
      {game && (
        <Face
          id={game.match?.bot}
          name={tagIn(game.pgn, slip.white ? "Black" : "White")}
          rating={statedRating(game, slip.white ? "black" : "white")}
        />
      )}
      <b>{slip.title}</b>
      <span className="note">{comes || (!!done && done + " done today")}</span>
    </>
  );
}
/** Exercises solved and missed, or just done, on each of the last seven days. */
function Week({
  list,
  what,
  full,
}: {
  list: ReturnType<typeof lately>;
  what: "solved" | "done";
  /** The rows above leave no space for a sentence. */
  full?: boolean;
}) {
  const names = list.map((d) =>
      new Date(d.key + "T12:00").toLocaleDateString("en", { weekday: "short" }),
    ),
    says = list.map(
      (d) =>
        d.solved + " " + what + (d.missed ? ", " + d.missed + " missed" : ""),
    );
  return (
    <>
      {!full && !list.some((d) => d.solved + d.missed) && (
        <p>Your week starts here.</p>
      )}
      <Track
        marks={list.map((_, i) => (i === list.length - 1 ? "now" : ""))}
        label={names.map((name, i) => name + ": " + says[i]).join("; ")}
      >
        {(i) => (
          <span title={says[i]}>
            <b>{list[i].solved + list[i].missed || ""}</b>
            <small>{names[i]}</small>
          </span>
        )}
      </Track>
    </>
  );
}
const InARow = ({ kept }: { kept: Kept }) => (
  <Row lead={kept.run} note={"Best " + kept.longest}>
    In a row
  </Row>
);
function SolvedToday({ kept }: { kept: Kept }) {
  const day = today(kept);
  return (
    day && (
      <Row
        lead={day.solved}
        note={day.missed ? day.missed + " missed" : undefined}
      >
        Solved today
      </Row>
    )
  );
}
/** What is behind the rating. */
export function Numbers({ kept, climb }: { kept: Kept; climb: number[] }) {
  const curve = [...levels(kept), ...climb],
    [low, high] = [Math.min(...curve), Math.max(...curve)];
  return (
    <>
      <Rows label="Your puzzles">
        {low < high && <Row lead={high}>Highest</Row>}
        {low < high && <Row lead={low}>Lowest</Row>}
        {!!kept.longest && <InARow kept={kept} />}
        <SolvedToday kept={kept} />
        {!!kept.played && <Row lead={kept.played}>Played so far</Row>}
      </Rows>
      <Week list={lately(kept)} what="solved" />
    </>
  );
}
/** What went wrong in the games of this session, and in which part of them. */
export function Faults({ list }: { list: Slip[] }) {
  const count = (names: readonly string[], of: (s: Slip) => string) =>
    names
      .map((name) => ({ name, n: list.filter((s) => of(s) === name).length }))
      .filter((x) => x.n);
  const kinds = count(["Blunder", "Mistake", "Miss"], (s) => s.row.label),
    parts = count(phases, (s) => s.row.phase);
  return (
    <>
      <Rows label="Your mistakes">
        {kinds.map(({ name, n }) => (
          <Row key={name} lead={n} note={<Badge name={name} />}>
            {name + (n === 1 ? "" : name === "Miss" ? "es" : "s")}
          </Row>
        ))}
        {parts.map(({ name, n }) => (
          <Row key={name} lead={n}>
            In the {name.toLowerCase()}
          </Row>
        ))}
      </Rows>
      <Week list={fixed()} what="done" full={kinds.length + parts.length > 5} />
    </>
  );
}
/** How the student does in a theme. A few tries say nothing yet. */
function Grade({
  kept,
  theme,
  none,
}: {
  kept: Kept;
  theme: string;
  /** What stands there until then. */
  none?: ReactNode;
}) {
  const rating = themeRating(kept, theme),
    share = score(kept, theme);
  if (rating) {
    // Next to the rating in everything, not to the best themes.
    const off = rating - kept.rating;
    return (
      <span
        className={off <= -70 ? "bad" : off >= 70 ? "good" : undefined}
        title="Your rating in this theme"
      >
        {rating}
      </span>
    );
  }
  if (share === undefined) return none;
  return (
    <span
      className={share < 0.5 ? "bad" : share >= 0.75 ? "good" : undefined}
      title="Share of these puzzles you solved"
    >
      {Math.round(share * 100)}%
    </span>
  );
}
/** What a puzzle is about, without its part of the game and its length. */
export const ideasOf = (puzzle: Puzzle) =>
  puzzle.themes
    .map(themeOf)
    .filter((t) => t && !/game$|^opening$|long$/i.test(t.id));
/** A puzzle that is over: how hard it was, and its ideas. */
export function After({
  puzzle,
  kept,
  rated,
  theme,
  train,
}: {
  puzzle: Puzzle;
  kept: Kept;
  rated: boolean;
  /** The theme of the session, if it has one. */
  theme?: string;
  train: (theme: string) => void;
}) {
  const ideas = ideasOf(puzzle)
      .slice(0, 4)
      // The one that is trained here is only to read, like what is above it.
      .sort((a, b) => +(b!.id === theme) - +(a!.id === theme)),
    streak = rated && kept.run > 1,
    rows = 1 + +streak + ideas.length;
  return (
    <Rows tall={rows <= 4} label="This puzzle">
      <Row lead={puzzle.rating}>Puzzle</Row>
      {streak && <InARow kept={kept} />}
      {/* With few ideas there is room for the day as well. */}
      {rows < 4 && <SolvedToday kept={kept} />}
      {ideas.map((t) => (
        <Row
          key={t!.id}
          lead={<Grade {...{ kept }} theme={t!.id} />}
          title={t!.about}
          press={t!.id === theme ? undefined : () => train(t!.id)}
        >
          {t!.name}
        </Row>
      ))}
    </Rows>
  );
}
/** A mistake that is done: why it was one, and what both moves were worth. */
export const Story = ({
  slip,
  best,
  text,
}: {
  slip: Slip;
  best: string;
  text: string;
}) => (
  <>
    <div className="story">
      <h3>In the game: {slip.played}</h3>
      <p>{text}</p>
    </div>
    <Rows tall label="Your winning chances">
      {(
        [
          [best, slip.row.b, "good"],
          [slip.played, slip.row.a, "bad"],
        ] as const
      ).map(([san, chance, tone]) => (
        <Row
          key={tone}
          lead={<span className={tone}>{Math.round(chance * 100)}%</span>}
          title="Your winning chances"
        >
          Chances after {san}
        </Row>
      ))}
    </Rows>
  </>
);
/** The theme with the smallest share of solved puzzles, once that says much. */
const weakest = (kept: Kept) =>
  Object.entries(kept.themes)
    .map(([id, [won, lost]]) => ({ id, won, all: won + lost }))
    .filter((t) => t.all >= 6 && themeOf(t.id))
    .sort((a, b) => a.won / a.all - b.won / b.all)[0];
/** All themes. The board shows a puzzle with the chosen one that went wrong. */
export function Themes({
  kept,
  skin,
  at,
  board,
  leave,
  begin,
}: {
  kept: Kept;
  skin: Skin;
  /** The theme that was trained last. */
  at?: string;
  /** What was on the board before. */
  board?: Picture;
  leave: () => void;
  begin: (theme: string) => void;
}) {
  const low = weakest(kept),
    [id, choose] = useState(at || low?.id || groups[0].list[0].id),
    { name, about } = themeOf(id)!,
    list = useRef<HTMLDivElement>(null),
    missed = Object.values(kept.again)
      .filter((p) => p.themes.includes(id))
      .at(-1),
    line = missed && unfold(missed),
    // A gap between numbers needs a sign, a column without any does not.
    none = Object.keys(kept.themes).some(
      (t) => themeOf(t) && score(kept, t) !== undefined,
    ) && <span className="soft">–</span>;
  useEffect(() => {
    list.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "center" });
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".modal")) leave();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <Stage
      name="puzzles themes"
      field={
        <Still
          skin={skin}
          of={
            line
              ? {
                  grid: line.history[1].board,
                  pos: line.history[1],
                  last: missed.moves[0],
                  flip: !line.white,
                }
              : board
          }
        />
      }
    >
      <Say title="By theme">
        {id === low?.id
          ? `${name} is where you score lowest. You solved ${low.won} of ${low.all}. ${about}`
          : name + ": " + about}
      </Say>
      <Rest label="Themes" ref={list}>
        {groups.flatMap((g) => [
          <h3 key={g.title}>{g.title}</h3>,
          ...g.list.map((t) => (
            <Row
              key={t.id}
              lead={<Grade {...{ kept, none }} theme={t.id} />}
              title={t.about}
              on={t.id === id}
              // Pressing the chosen one again begins.
              press={() => (t.id === id ? begin(id) : choose(t.id))}
            >
              {t.name}
            </Row>
          )),
        ])}
      </Rest>
      <div className="acts">
        <button onClick={leave}>Puzzles</button>
        <button className="go" autoFocus onClick={() => begin(id)}>
          {name}
        </button>
      </div>
    </Stage>
  );
}
