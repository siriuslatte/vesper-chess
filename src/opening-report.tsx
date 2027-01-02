// The Openings page of the Progress room: what the student plays, how it goes,
// where the known moves end, and the positions that keep costing points.
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import replyData from "../assets/replies.json";
import often from "../assets/theory.json";
import { Badge } from "./badge";
import { Board } from "./board";
import { Columns } from "./chart";
import { Guide } from "./coach";
import { courses } from "./courses";
import { exercisesIn, type PageProps } from "./games";
import { Rest, Say, Seg, Stage, Switch, Wall } from "./kit";
import { Scene } from "./lesson-art";
import {
  better,
  branchOf,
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
  type Other,
} from "./repertoire";
import { MoveLine } from "./score";
import { knownPositions, type Tree } from "./theory";
import { below } from "./scales";
import { spelled, walk, type Replies, type Side } from "./training";
import { moodOf } from "./voice";
import "./reports.css";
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
type Who = "you" | "foe";
/** What was looked at last, so a visit to a game does not lose the place. */
const place: {
  side?: Side;
  family?: string;
  branch?: string;
  /** The weak spots: whether they are shown, of which games, and which one. */
  weak?: boolean;
  only?: boolean;
  spot?: string;
} = {};
type Shared = PageProps & {
  side: Side;
  /** What every view has on top: the other pages and the two colors. */
  head: ReactNode;
};
export function OpeningReport(props: PageProps) {
  const { games, book, topics } = props;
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
  const head = (
    <>
      {topics}
      <Seg
        label="Color"
        value={side}
        options={(["white", "black"] as const).map(
          (s) =>
            [
              s,
              <>
                {s === "white" ? "White" : "Black"}
                {!!count[s] && <i>{count[s]}</i>}
              </>,
            ] as const,
        )}
        choose={(s) => {
          if (s === side) return;
          for (const k of ["family", "branch", "only", "spot"] as const)
            delete place[k];
          setSide((place.side = s));
        }}
      />
    </>
  );
  return list.length ? (
    <Report key={side} {...{ ...props, side, head, list }} />
  ) : (
    <Nothing {...{ ...props, side, head }} />
  );
}
/** Before the first game: a way to get one, and openings to begin with. */
const Nothing = ({ side, head, go, train }: Shared) => (
  <Stage
    name="reports repertoire"
    field={
      <Wall across={4} label="Openings to begin with">
        {courses
          .filter((c) => c.side === side)
          .map((c) => (
            <button
              key={c.id}
              onClick={() => train({ sans: c.root.split(" "), side })}
            >
              <Scene id={c.id} />
              <span className="name">
                <b>{spelled(c.name)}</b>
              </span>
            </button>
          ))}
      </Wall>
    }
  >
    {head}
    <Say title={"Play a game with " + (side === "white" ? "White" : "Black")}>
      Then we’ll look at how you open.
    </Say>
    <div className="acts">
      <button className="go" onClick={() => go({ room: "bots" })}>
        Play a bot
      </button>
    </div>
  </Stage>
);
function Report(props: Shared & { list: Look[] }) {
  const all = useMemo(() => families(props.list), [props.list]),
    [name, setName] = useState(place.family),
    [branch, setBranch] = useState(place.branch),
    [weak, turn] = useState(!!place.weak);
  const found = all.find((f) => f.name === name),
    family = found || all[0],
    chosen: Group = found?.branches.find((b) => b.name === branch) || family;
  return weak ? (
    <Spots
      {...{ ...props, family, chosen }}
      back={() => turn((place.weak = false))}
    />
  ) : (
    <Repertoire
      {...{ ...props, all, family, chosen }}
      choose={(f, b) => {
        setName((place.family = f.name));
        setBranch((place.branch = b?.name));
      }}
      spots={() => turn((place.weak = true))}
    />
  );
}
type Chosen = Shared & { family: Family; chosen: Group };
/** A turn at which the known moves ended, and what to play there instead. */
type Turn = Exit & { other?: Other };
/** The openings of one color, and where the chosen one leaves the book. */
function Repertoire({
  side,
  head,
  all,
  family,
  chosen,
  choose,
  spots,
  theme,
  book,
  open,
  train,
}: Chosen & {
  all: Family[];
  choose: (f: Family, b?: Group) => void;
  spots: () => void;
}) {
  const [wide, expand] = useState(true),
    rows = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = rows.current!;
    // After a visit to a game the opening may be far down the list.
    box.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
    // The variations of an opening must not push the other openings away.
    if (chosen === family && box.scrollHeight > box.clientHeight) expand(false);
  }, []);
  const { list } = chosen;
  const x = useMemo(() => {
    const top = (who: Who): Turn[] =>
        exits(list, who)
          .slice(0, 4)
          .map((e) => ({
            ...e,
            // A good move needs no better one beside it.
            other:
              e.row && !wrong.includes(e.row.label)
                ? undefined
                : instead(e, book, replies),
          })),
      left = (who: Who) => list.filter((l) => l.left === who).length;
    return {
      you: top("you"),
      foe: top("foe"),
      left: { you: left("you"), foe: left("foe") },
      depth: depths(list, 8),
      /** Whether the last column stands for more than its own move. */
      later: list.some((l) => l.left && l.known >> 1 > 7),
    };
  }, [list, book]);
  // What is picked belongs to one opening. Another one begins anew.
  const key = family.name + ":" + chosen.name,
    [picked, pick] = useState<{ of: string; who: Who; at?: number }>(),
    here = picked?.of === key ? picked : undefined,
    who =
      here?.who ??
      // An opponent who left and never saw an answer leaves nothing to show.
      (x.you.length && (x.left.you >= x.left.foe || !x.foe.length)
        ? "you"
        : "foe"),
    /** The moves on which the book ended are counted instead of one shown. */
    counts = !!here && here.at === undefined,
    // A review that ends meanwhile can make the list shorter.
    at = x[who][here?.at ?? 0] ? (here?.at ?? 0) : 0,
    // Games that ended inside the known moves were left by nobody.
    now: Turn | undefined = x[who][at],
    { g, ply } = now || { g: list.at(-1)!.g, ply: list.at(-1)!.known },
    line = useMemo(() => walk(g.sans.slice(0, ply)), [g, ply]),
    p = line.history.at(-1)!,
    own = g.ucis[ply],
    // Without a review the accuracy takes no room.
    judged = all.some((f) => f.accuracy !== undefined);
  return (
    <Stage
      name="reports repertoire"
      field={
        counts ? (
          <Columns
            name="Moves on which the book ended"
            // A game is a square high as long as there are few.
            most={Math.max(7, below(x.depth.map((d) => d[who])))}
            list={x.depth.map((d) => ({
              name: "Move " + d.move + (d.move === 8 && x.later ? "+" : ""),
              value: d[who] || undefined,
              title: `Move ${d.move}: you ${d.you}, opponent ${d.foe}`,
            }))}
          />
        ) : (
          <Board
            key={key}
            grid={p.board}
            pos={p}
            theme={theme}
            flip={side === "black"}
            last={line.ucis.at(-1)}
            arrows={
              now ? [now.other?.uci || own, ...(now.other ? [own] : [])] : []
            }
          />
        )
      }
    >
      {head}
      <Say
        who={
          <Guide mood={now?.row && !counts ? moodOf(now.row.label) : "calm"} />
        }
        title={spelled(chosen.name === "Main line" ? family.name : chosen.name)}
        least={4}
        news={key + who + at + counts}
      >
        {!counts && (
          <MoveLine
            className="strip soft"
            first={{ turn: "white", fullmoves: 1 }}
            count={line.sans.length}
            cell={(i) =>
              now && who === "foe" && i === ply - 1 ? (
                <b>{line.sans[i]}</b>
              ) : (
                <span>{line.sans[i]}</span>
              )
            }
          />
        )}
        <p>
          {counts
            ? counted(who, x.depth, x.later)
            : now
              ? told(who, now, line.sans.at(-1)!)
              : x.left.foe
                ? "They left book and the game was over."
                : (list.length > 1 ? "These games" : "This game") +
                  " never left book."}
        </p>
      </Say>
      {(["you", "foe"] as const).map((w) => (
        <div key={w} className="choice exits" role="group">
          <button
            title={(w === "you" ? "You" : "They") + " left book"}
            aria-pressed={counts && w === who}
            disabled={!x.left[w]}
            onClick={() => pick({ of: key, who: w })}
          >
            {w === "you" ? "You" : "They"}
            <i>{x.left[w]}</i>
          </button>
          {x[w].map((e, i) => (
            <button
              key={e.epd}
              title={
                numbered(e.ply, e.played) +
                (e.other ? `, ${e.other.kind} ${e.other.san}` : "") +
                (e.games > 1 ? ", " + share(e.times, e.games) : "")
              }
              aria-pressed={!counts && w === who && i === at}
              onClick={() => pick({ of: key, who: w, at: i })}
            >
              {e.row && <Badge name={e.row.label} />}
              <span>
                <i>{numbered(e.ply, "")}</i>
                {e.played}
              </span>
              {e.games > 1 && <small>{share(e.times, e.games)}</small>}
            </button>
          ))}
        </div>
      ))}
      <Rest ref={rows} label="Openings">
        {all.flatMap((f) => [
          <Line
            key={f.name}
            x={f}
            judged={judged}
            on={chosen === f}
            wide={f === family && wide}
            press={() => {
              // A second click on an opening closes it.
              expand(f !== family || chosen !== family || !wide);
              choose(f);
            }}
          />,
          ...(f === family && wide ? f.branches : []).map((b) => (
            <Line
              key={f.name + ":" + b.name}
              x={b}
              judged={judged}
              on={chosen === b}
              press={() => choose(f, b)}
            />
          )),
        ])}
      </Rest>
      <div className="acts">
        <button
          disabled={counts}
          onClick={() => open(g.id, now ? ply + 1 : ply)}
        >
          Open game
        </button>
        <button onClick={spots}>Weak spots</button>
        <button
          className="go"
          onClick={() =>
            train({
              sans: [...line.sans, ...(now?.other ? [now.other.san] : [])],
              side,
            })
          }
        >
          Train line
        </button>
      </div>
    </Stage>
  );
}
/** "2 of 3", or "3 times" for every time. */
const share = (n: number, all: number) =>
  n < all ? n + " of " + all : all + " times";
/** One turn at which the book ended, in words. */
function told(
  who: Who,
  { games, times, ply, played, other, row }: Turn,
  theirs: string,
) {
  const move = <b className="kept">{numbered(ply, played)}</b>;
  return (
    <>
      {who === "foe" ? (
        <>
          They left book {games > 1 && games + " times "}with{" "}
          <b className="kept">{numbered(ply - 1, theirs)}</b>, and you played{" "}
          {move}
          {times < games && " in " + times + " of them"}.
        </>
      ) : times < games ? (
        <>
          You left book here {games} times, {times} of them with {move}.
        </>
      ) : (
        <>
          You left book {games > 1 && games + " times "}with {move}.
        </>
      )}{" "}
      {other ? (
        <>
          <b>{other.san}</b> is{" "}
          {other.kind === "better" ? "better" : "the usual move"}.
        </>
      ) : (
        row && !wrong.includes(row.label) && "Nothing wrong with it."
      )}
    </>
  );
}
/** On which moves it ended, in words. */
function counted(who: Who, depth: ReturnType<typeof depths>, later: boolean) {
  const there = depth.filter((d) => d[who]),
    all = there.reduce((s, d) => s + d[who], 0),
    most = Math.max(...there.map((d) => d[who])),
    [usual, second] = there.filter((d) => d[who] === most),
    last = there.at(-1)!.move;
  return (
    (who === "you" ? "You" : "They") +
    " left book " +
    (all > 1 ? all + " times" : "once") +
    (!second
      ? (there.length > 1 ? ", most often" : ",") +
        " on move " +
        usual.move +
        (usual.move === 8 && later ? " or later" : "")
      : ", between moves " +
        there[0].move +
        " and " +
        last +
        (last === 8 && later ? " or later" : "")) +
    "."
  );
}
/** One opening, or without `wide` one variation of it. */
function Line({
  x,
  judged,
  on,
  wide,
  press,
}: {
  x: Group;
  judged: boolean;
  on: boolean;
  wide?: boolean;
  press: () => void;
}) {
  const ends = (["won", "drawn", "lost"] as const).filter((k) => x[k]),
    results = ends.map((k) => x[k] + " " + k).join(", ");
  return (
    <button
      className={"entry" + (wide === undefined ? " part" : "")}
      aria-expanded={wide}
      aria-current={on || undefined}
      onClick={press}
    >
      {x.score !== undefined && (
        <span className="lead" title={results}>
          {ends.map((k) => (
            <i key={k} className={k} style={{ flexGrow: x[k] }} />
          ))}
          <b>{Math.round(x.score)}%</b>
        </span>
      )}
      <b>{spelled(x.name)}</b>
      <span className="note">
        {/* One or two games are told by how they ended. */}
        {x.score === undefined && x.won + x.drawn + x.lost === x.games
          ? results
          : x.games + (x.games > 1 ? " games" : " game")}
        {judged && (
          <b
            title={
              x.accuracy === undefined
                ? undefined
                : "Accuracy in " + x.judged + " reviewed games"
            }
          >
            {x.accuracy?.toFixed(1)}
          </b>
        )}
      </span>
    </button>
  );
}
const PAGE = 12;
/** The positions that cost the most points, one of them on the board. */
function Spots({
  games,
  list,
  side,
  head,
  family,
  chosen,
  theme,
  go,
  open,
  train,
  back,
}: Chosen & { list: Look[]; back: () => void }) {
  const exercises = useMemo(() => exercisesIn(games), [games]),
    [only, setOnly] = useState(!!place.only),
    [spot, pick] = useState(place.spot),
    [shown, show] = useState(PAGE);
  const from = only ? chosen.list : list,
    spots = useMemo(() => weakSpots(from, exercises), [from, exercises]),
    // One session of the mistake room holds forty exercises.
    ids = spots.flatMap((x) => x.exercise || []).slice(0, 40),
    x = spots.find((s) => s.epd === spot) || spots[0];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".modal")) back();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const end = chosen.list.at(-1)!,
    { g, ply } = x || { g: end.g, ply: end.known },
    line = useMemo(() => walk(g.sans.slice(0, ply)), [g, ply]),
    p = line.history.at(-1)!,
    best = useMemo(() => x && better(x), [x]),
    learn = () => train({ sans: [...line.sans, best!], side }),
    practice = (only: string[]) => () =>
      go({ room: "puzzles", mode: "mistakes", only });
  // No review yet, or nothing in it to work on.
  const next = from.findLast(({ g }) => !g.rows.length)?.g,
    reviewed = from.some(({ g }) => g.rows.length);
  return (
    <Stage
      name="reports repertoire"
      field={
        <Board
          key={x?.epd}
          grid={p.board}
          pos={p}
          theme={theme}
          flip={side === "black"}
          last={line.ucis.at(-1)}
          arrows={x ? [x.row.best.pv[0], g.ucis[ply]] : []}
        />
      }
    >
      {head}
      {x ? (
        <Say
          who={<Guide mood={moodOf(x.row.label)} />}
          badge={x.row.label}
          title={
            <>
              {numbered(ply, x.played)} <small>{spelled(g.family)}</small>
            </>
          }
          least={4}
          news={x.epd}
          foot={
            <div className="steps">
              <button onClick={learn}>Train line</button>
              {x.exercise && (
                <button onClick={practice([x.exercise])}>
                  Practice this one
                </button>
              )}
            </div>
          }
        >
          <p>
            <b>{best}</b> is better.
            {x.reached > 1 &&
              " You went wrong here in " +
                (x.wrong < x.reached
                  ? x.wrong + " of " + x.reached
                  : "all " + x.reached) +
                " games."}
          </p>
        </Say>
      ) : (
        <Say
          who={<Guide mood={reviewed ? "happy" : "calm"} />}
          title="Weak spots"
        >
          {reviewed
            ? "Your opening moves hold up well here."
            : "Let’s review one of these games and see where your opening goes wrong."}
        </Say>
      )}
      {(x || only) && (
        <Switch
          on={only}
          turn={(on) => {
            setOnly((place.only = on));
            show(PAGE);
          }}
        >
          Only{" "}
          {spelled(
            // "Main line" says nothing without its opening.
            chosen.name === "Main line"
              ? family.name + ": " + chosen.name
              : chosen.name,
          )}
        </Switch>
      )}
      {x && (
        <Rest label="Weak spots">
          {spots.slice(0, shown).map((s) => {
            const played = numbered(s.ply, s.played);
            return (
              <button
                key={s.epd}
                className="entry"
                aria-label={played + ", better " + better(s)}
                aria-current={s === x || undefined}
                onClick={() => pick((place.spot = s.epd))}
              >
                <span className="lead">
                  <Badge name={s.row.label} />
                </span>
                <b>{played}</b>
                <span className="flow">
                  {spelled(
                    !only
                      ? s.g.family
                      : chosen === family
                        ? branchOf(s.g.opening)
                        : "",
                  )}
                </span>
                {s.reached > 1 && (
                  <span className="note">{share(s.wrong, s.reached)}</span>
                )}
              </button>
            );
          })}
          {spots.length > shown && (
            <button className="entry" onClick={() => show(shown + PAGE)}>
              <b>Show more</b>
            </button>
          )}
        </Rest>
      )}
      <div className="acts">
        {x && <button onClick={() => open(g.id, ply + 1)}>Open game</button>}
        <button onClick={back}>Openings</button>
        {ids.length ? (
          <button className="go" onClick={practice(ids)}>
            Practice {ids.length}
          </button>
        ) : x ? (
          <button className="go" onClick={learn}>
            Train line
          </button>
        ) : next ? (
          <button
            className="go"
            onClick={() => go({ room: "review", id: next.id })}
          >
            Review a game
          </button>
        ) : (
          <button className="go" onClick={() => go({ room: "openings" })}>
            Learn a line
          </button>
        )}
      </div>
    </Stage>
  );
}
