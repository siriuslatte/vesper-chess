// The Openings page of the Progress room: what the student plays, how it goes,
// where the known moves end, and the positions that keep costing points.
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import replyData from "../assets/replies.json";
import often from "../assets/theory.json";
import { arrow } from "./arrow";
import { Icon, Piece, type Theme } from "./art";
import { Badge } from "./badge";
import { Board, Diagram } from "./board";
import { Guide } from "./coach";
import { courses } from "./courses";
import type { Mine, PageProps } from "./games";
import { slips } from "./mistakes";
import {
  better,
  depths,
  exits,
  families,
  instead,
  looks,
  numbered,
  opened,
  weakSpots,
  type Exit,
  type Family,
  type Group,
  type Look,
  type Spot,
  type Tally,
} from "./repertoire";
import { knownPositions, type Tree } from "./theory";
import { walk, type Replies, type Side } from "./training";
import "./opening-report.css";
const replies = replyData as unknown as Replies;
/** The labels of a move that cost something. */
const wrong = ["Inaccuracy", "Mistake", "Miss", "Blunder"];
let shelf: { book: string; all: Set<string> } | undefined;
/** The positions of the opening book. Working them out takes a moment. */
function positions(book: string) {
  if (shelf?.book !== book)
    shelf = { book, all: knownPositions(book, often as Tree) };
  return shelf.all;
}
/** What was looked at last, so a visit to a game does not lose the place. */
const place: { side?: Side; family?: string; branch?: string } = {};
export function OpeningReport(props: PageProps) {
  const { games, items, me, theme, book, go, train } = props;
  const count = useMemo(() => {
    const mine = games.filter(opened),
      white = mine.filter((g) => g.white).length;
    return { white, black: mine.length - white };
  }, [games]);
  const [side, setSide] = useState<Side>(
    place.side || (count.white || !count.black ? "white" : "black"),
  );
  const list = useMemo(
    () => looks(games, side, positions(book)),
    [games, side, book],
  );
  const exercises = useMemo(
    () => new Set(slips(items, me).map((x) => x.id)),
    [items, me],
  );
  const sides = (
    <div className="sides">
      {(["white", "black"] as const).map((s) => (
        <button
          key={s}
          aria-pressed={s === side}
          onClick={() => {
            if (s === side) return;
            Object.assign(place, {
              side: s,
              family: undefined,
              branch: undefined,
            });
            setSide(s);
          }}
        >
          <Piece k={s === "white" ? "K" : "k"} />
          {s === "white" ? "White" : "Black"}
          {!!count[s] && <small>{count[s]}</small>}
        </button>
      ))}
    </div>
  );
  return list.length ? (
    <Report key={side} {...{ ...props, side, sides, list, exercises }} />
  ) : (
    <Nothing {...{ side, sides, theme, go, train }} />
  );
}
/** Before the first game: a way to get one, and openings to begin with. */
function Nothing({
  side,
  sides,
  theme,
  go,
  train,
}: Pick<PageProps, "theme" | "go" | "train"> & {
  side: Side;
  sides: React.ReactNode;
}) {
  return (
    <div className="repertoire-none">
      {sides}
      <div className="card repertoire-hello">
        <Guide />
        <b>
          Play a game with {side === "white" ? "White" : "Black"}. Then we’ll
          look at how you open.
        </b>
        <button className="primary" onClick={() => go({ room: "bots" })}>
          Play a bot <Icon name="arrow" />
        </button>
      </div>
      <div className="courses">
        {courses
          .filter((c) => c.side === side)
          .map((c) => {
            const sans = c.root.split(" ");
            return (
              <button key={c.id} onClick={() => train({ sans, side })}>
                <Diagram
                  p={walk(sans).history.at(-1)!}
                  theme={theme}
                  flip={side === "black"}
                />
                <span>
                  <b>{c.name}</b>
                </span>
              </button>
            );
          })}
      </div>
    </div>
  );
}
function Report({
  side,
  sides,
  list,
  exercises,
  theme,
  book,
  go,
  open,
  train,
}: PageProps & {
  side: Side;
  sides: React.ReactNode;
  list: Look[];
  exercises: Set<string>;
}) {
  const all = useMemo(() => families(list), [list]);
  const [name, setName] = useState(place.family),
    [branch, setBranch] = useState(place.branch),
    [wide, expand] = useState(true);
  const found = all.find((f) => f.name === name),
    family = found || all[0],
    chosen: Group = found?.branches.find((b) => b.name === branch) || family,
    // "Main line" says nothing without the opening it belongs to.
    title =
      chosen.name === "Main line"
        ? family.name + ": " + chosen.name
        : chosen.name;
  function choose(f: Family, b?: Group) {
    // A second click on an opening closes it.
    expand(f !== family || !!b || chosen !== family || !wide);
    setName(f.name);
    setBranch(b?.name);
    Object.assign(place, { family: f.name, branch: b?.name });
  }
  const top = all[0].games;
  const rows = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = rows.current!;
    // After a visit to a game the opening may be far down the list.
    box.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
    // The variations of an opening must not push the other openings away.
    if (chosen === family && box.scrollHeight > box.clientHeight) expand(false);
  }, []);
  return (
    <div className="repertoire">
      <div className="card repertoire-list">
        {sides}
        <div className="repertoire-columns" aria-hidden>
          <small>Games</small>
          <small>Score</small>
          <small>Accuracy</small>
        </div>
        <div className="repertoire-rows" ref={rows}>
          {all.map((f) => {
            const on = f === family;
            return (
              <div key={f.name}>
                <Line
                  x={f}
                  top={top}
                  on={chosen === f}
                  wide={on && wide}
                  click={() => choose(f)}
                />
                {on &&
                  wide &&
                  f.branches.map((b) => (
                    <Line
                      key={b.name}
                      x={b}
                      top={top}
                      on={chosen === b}
                      click={() => choose(f, b)}
                    />
                  ))}
              </div>
            );
          })}
        </div>
      </div>
      <Leaving
        key={family.name + ":" + chosen.name}
        title={chosen.name === "Main line" ? family.name : chosen.name}
        list={chosen.list}
        {...{ side, theme, book, open, train }}
      />
      <Spots
        list={list}
        name={title}
        chosen={chosen.list}
        {...{ side, theme, exercises, go, open, train }}
      />
    </div>
  );
}
const percent = (n?: number) => (n === undefined ? "" : Math.round(n) + "%");
/** One opening, or without a chevron one variation of it. */
function Line({
  x,
  top,
  on,
  wide,
  click,
}: {
  x: Group;
  /** Games of the most played opening, whose bar is the longest. */
  top: number;
  on: boolean;
  wide?: boolean;
  click: () => void;
}) {
  return (
    <button
      className={"repertoire-line" + (wide === undefined ? " part" : "")}
      aria-expanded={wide}
      aria-current={on || undefined}
      onClick={click}
    >
      {wide !== undefined && <Icon name="down" size={16} />}
      <span>
        <b title={x.name}>{x.name}</b>
        <Results x={x} top={top} />
      </span>
      <b title="Games">{x.games}</b>
      <span title="Score">
        {x.score !== undefined && (
          <em className={x.score < 45 ? "low" : x.score < 55 ? "mid" : "high"}>
            {percent(x.score)}
          </em>
        )}
      </span>
      {x.accuracy === undefined ? (
        <b />
      ) : (
        <b title={"Accuracy in " + x.judged + " reviewed games"}>
          {x.accuracy.toFixed(1)}
        </b>
      )}
    </button>
  );
}
/**
 * Wins, draws and losses. The bar is as long as the opening is popular. Games
 * without a result are missing from it.
 */
function Results({ x, top }: { x: Tally; top: number }) {
  const parts = (["won", "drawn", "lost"] as const).filter((k) => x[k]),
    text = parts.map((k) => x[k] + " " + k).join(", "),
    ended = x.won + x.drawn + x.lost;
  if (!parts.length) return null;
  return (
    <i
      className="repertoire-bar"
      role="img"
      aria-label={text}
      title={text}
      style={{ width: Math.max(8, (100 * ended) / top) + "%" }}
    >
      {parts.map((k) => (
        <i key={k} className={k} style={{ flexGrow: x[k] }} />
      ))}
    </i>
  );
}
/** Where the known moves of an opening end, on the board. */
function Leaving({
  title,
  list,
  side,
  theme,
  book,
  open,
  train,
}: {
  title: string;
  list: Look[];
  side: Side;
} & Pick<PageProps, "theme" | "book" | "open" | "train">) {
  const x = useMemo(() => {
    const top = (who: "you" | "foe") =>
      exits(list, who)
        .slice(0, 4)
        .map((e) => ({
          ...e,
          // A good move needs no better one beside it.
          other:
            e.row && !wrong.includes(e.row.label)
              ? undefined
              : instead(e, book, replies),
        }));
    return {
      you: top("you"),
      foe: top("foe"),
      depth: depths(list),
      left: (who: string) => list.filter((l) => l.left === who).length,
    };
  }, [list, book]);
  const [who, setWho] = useState<"you" | "foe">(
      // An opponent who left and never saw an answer leaves nothing to show.
      x.you.length && (x.left("you") >= x.left("foe") || !x.foe.length)
        ? "you"
        : "foe",
    ),
    [picked, pick] = useState(0);
  const rows = x[who],
    // A review that ends meanwhile can make the list shorter.
    at = rows[picked] ? picked : 0,
    // Games that ended inside the known moves were left by nobody.
    now: ((typeof rows)[number] & Exit) | undefined = rows[at],
    { g, ply } = now || { g: list.at(-1)!.g, ply: list.at(-1)!.known },
    line = useMemo(() => walk(g.sans.slice(0, ply)), [g, ply]),
    p = line.history.at(-1)!,
    own = g.ucis[ply],
    used = x.depth.findLastIndex((d) => d.you || d.foe) + 1,
    depth = x.depth.slice(0, Math.max(8, used)),
    most = Math.max(1, ...depth.map((d) => d.you + d.foe));
  return (
    <div className="card repertoire-leaving">
      <div className="repertoire-board">
        <Board
          grid={p.board}
          pos={p}
          theme={theme}
          flip={side === "black"}
          last={line.ucis.at(-1)}
          arrows={
            now ? [now.other?.uci || own, ...(now.other ? [own] : [])] : []
          }
        />
      </div>
      <div className="repertoire-side">
        <h3 title={title}>{title}</h3>
        <div className="repertoire-moves">
          {line.sans.map((san, i) => (
            <span
              key={i}
              className={who === "foe" && i === ply - 1 && now ? "left" : ""}
            >
              {i % 2 ? "" : i / 2 + 1 + ". "}
              {san}
            </span>
          ))}
        </div>
        <div className="sides repertoire-who">
          {(["you", "foe"] as const).map((w) => (
            <button
              key={w}
              title={(w === "you" ? "You" : "They") + " left book"}
              aria-pressed={w === who && !!now}
              disabled={!x[w].length}
              onClick={() => {
                setWho(w);
                pick(0);
              }}
            >
              <i className={w} />
              <span>
                {w === "you" ? "You" : "They"} left<span> book</span>
              </span>
              <b>{x.left(w)}</b>
            </button>
          ))}
        </div>
        <div className="repertoire-exits">
          {rows.map((e, i) => (
            <button key={e.epd} aria-pressed={i === at} onClick={() => pick(i)}>
              <span className={e.other ? "played" : "other"}>
                {e.row && <Badge name={e.row.label} />}
                {numbered(e.ply, e.played)}
              </span>
              <span className="other">
                {e.other && (
                  <>
                    <Badge name={e.other.kind === "better" ? "Best" : "Book"} />
                    {e.other.san}
                  </>
                )}
              </span>
              <b>
                {e.games > 1 &&
                  (e.times < e.games
                    ? e.times + " of " + e.games
                    : e.games + "×")}
              </b>
            </button>
          ))}
        </div>
        <div className="repertoire-depth" hidden={!used}>
          {depth.map((d) => (
            <div
              key={d.move}
              title={
                "Move " + d.move + ": you " + d.you + ", opponent " + d.foe
              }
            >
              <span>
                {(["foe", "you"] as const).map(
                  (w) =>
                    !!d[w] && (
                      <i
                        key={w}
                        className={w}
                        style={{ height: (100 * d[w]) / most + "%" }}
                      />
                    ),
                )}
              </span>
              <small>{d.move}</small>
            </div>
          ))}
        </div>
        <div className="repertoire-actions">
          <button
            className="primary"
            onClick={() =>
              train({
                sans: [...line.sans, ...(now?.other ? [now.other.san] : [])],
                side,
              })
            }
          >
            Train line
          </button>
          <button
            className="outline"
            onClick={() => open(g.id, now ? ply + 1 : ply)}
          >
            Open game
          </button>
        </div>
      </div>
    </div>
  );
}
const PAGE = 12;
/** The positions that cost the most points. */
function Spots({
  list,
  name,
  chosen,
  side,
  theme,
  exercises,
  go,
  open,
  train,
}: {
  list: Look[];
  /** The opening chosen in the list, and its games. */
  name: string;
  chosen: Look[];
  side: Side;
  exercises: Set<string>;
} & Pick<PageProps, "theme" | "go" | "open" | "train">) {
  const [only, setOnly] = useState(false),
    [shown, show] = useState(PAGE);
  const from = only ? chosen : list,
    spots = useMemo(() => weakSpots(from, exercises), [from, exercises]),
    // One session of the mistake room holds forty exercises.
    ids = spots.flatMap((x) => x.exercise || []).slice(0, 40);
  return (
    <section className="repertoire-weak">
      <div className="repertoire-weak-head">
        <h2>Weak spots</h2>
        <div className="sides" hidden={!list.some((x) => x.turns.length)}>
          {[false, true].map((o) => (
            <button
              key={String(o)}
              aria-pressed={o === only}
              onClick={() => {
                setOnly(o);
                show(PAGE);
              }}
            >
              {o ? name : "All openings"}
            </button>
          ))}
        </div>
        <div className="spacer" />
        {!!ids.length && (
          <button
            className="primary"
            onClick={() => go({ room: "puzzles", mode: "mistakes", only: ids })}
          >
            <Icon name="target" />
            Practice {ids.length}
          </button>
        )}
      </div>
      {spots.length ? (
        <div className="repertoire-spots">
          {spots.slice(0, shown).map((x) => (
            <Weak
              key={x.epd}
              x={x}
              {...{ side, theme }}
              look={() => open(x.g.id, x.ply + 1)}
              practice={
                x.exercise
                  ? () =>
                      go({
                        room: "puzzles",
                        mode: "mistakes",
                        only: [x.exercise!],
                      })
                  : undefined
              }
              train={train}
            />
          ))}
        </div>
      ) : (
        <NoSpots games={from.map((x) => x.g)} go={go} />
      )}
      {spots.length > shown && (
        <button
          className="outline repertoire-more"
          onClick={() => show(shown + PAGE)}
        >
          Show more <Icon name="down" />
        </button>
      )}
    </section>
  );
}
/** No review yet, or nothing in it to work on. */
function NoSpots({ games, go }: { games: Mine[] } & Pick<PageProps, "go">) {
  const next = games.findLast((g) => !g.rows.length),
    reviewed = games.some((g) => g.rows.length);
  return (
    <div className="card repertoire-hello">
      <Guide mood={reviewed ? "happy" : "calm"} />
      <b>
        {reviewed
          ? "Your opening moves hold up well here."
          : "Let’s review one of these games and see where your opening goes wrong."}
      </b>
      {next ? (
        <button
          className="primary"
          onClick={() => go({ room: "review", id: next.id })}
        >
          Review a game <Icon name="arrow" />
        </button>
      ) : (
        <button className="primary" onClick={() => go({ room: "openings" })}>
          Learn a line <Icon name="arrow" />
        </button>
      )}
    </div>
  );
}
/** The middle of a square on a board seen from one side. */
const middle = (s: string, side: Side): [number, number] => {
  const x = s.charCodeAt(0) - 96.5,
    y = +s[1] - 0.5;
  return side === "white" ? [x, 8 - y] : [8 - x, y];
};
function Weak({
  x,
  side,
  theme,
  look,
  practice,
  train,
}: {
  x: Spot;
  side: Side;
  theme: Theme;
  look: () => void;
  practice?: () => void;
} & Pick<PageProps, "train">) {
  const line = useMemo(() => walk(x.g.sans.slice(0, x.ply)), [x]),
    best = useMemo(() => better(x), [x]),
    played = numbered(x.ply, x.played);
  return (
    <article className="repertoire-spot">
      <button
        className="repertoire-look"
        aria-label={played + ", better " + best + ", open the game"}
        onClick={look}
      >
        <span className="repertoire-mini">
          <Diagram
            p={line.history.at(-1)!}
            theme={theme}
            flip={side === "black"}
            last={line.ucis.at(-1)}
          />
          <svg viewBox="0 0 8 8" aria-hidden>
            {[x.row.best.pv[0], x.g.ucis[x.ply]].map((m, i) => (
              <path
                key={i}
                fill={i ? "#ba5a39" : "#2c8fc2"}
                stroke="#ffffff73"
                strokeWidth=".04"
                d={arrow(
                  middle(m.slice(0, 2), side),
                  middle(m.slice(2, 4), side),
                )}
              />
            ))}
          </svg>
        </span>
        <span className="repertoire-facts">
          <small>{x.g.family}</small>
          <span className="played">
            <Badge name={x.row.label} />
            {played}
          </span>
          <span className="other">
            <Badge name="Best" />
            {best}
          </span>
          {x.reached > 1 && (
            <small className="often">
              {x.wrong < x.reached && x.wrong + " of "}
              {x.reached} games
            </small>
          )}
        </span>
      </button>
      <div className="repertoire-do">
        {practice && (
          <button className="outline" onClick={practice}>
            <Icon name="target" size={16} />
            Practice
          </button>
        )}
        <button
          className="outline"
          onClick={() => train({ sans: [...line.sans, best], side })}
        >
          <Icon name="books" size={16} />
          Train line
        </button>
      </div>
    </article>
  );
}
