// The openings: a wall with the courses, one variation on the board, and the
// lesson that is learned or played from memory.
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import replyData from "../assets/replies.json";
import { Icon, type Theme } from "./art";
import { Board } from "./board";
import { Guide } from "./coach";
import { courses, type Course } from "./courses";
import {
  Detour,
  Moves,
  Steps,
  surprises,
  useLast,
  Verdict,
  type Known,
  type Word,
} from "./detour-room";
import { Man, put } from "./figures";
import { INITIAL_FEN, sans as write } from "./game";
import { mine, type Mine } from "./games";
import {
  Rest,
  Row,
  Rows,
  Say,
  Seg,
  Stage,
  useKeys,
  Wall,
  type Mark,
} from "./kit";
import { Scene } from "./lesson-art";
import { brief, nexts, outlook, reason, type Next } from "./lessons";
import { lines, played, type Line as Learned } from "./my-openings";
import type { Node } from "./online";
import "./openings.css";
import { note } from "./progress";
import { inLine } from "./repertoire";
import { compare, quality, type Row as Judged } from "./review";
import { MoveLine } from "./score";
import { after } from "./sense";
import { defaults, type Query } from "./shared";
import { sound } from "./sound";
import type { Study } from "./store";
import { plain, talk } from "./talk";
import {
  another,
  catalog,
  courseFor,
  courseOf,
  covers,
  drillOf,
  familyOf,
  fresh,
  gaps,
  grade,
  isDue,
  named,
  popularity,
  prepare,
  reach,
  spelled,
  upgradeSaved,
  walk,
  when,
  type Drill,
  type Lesson,
  type Named,
  type Progress,
  type Replies,
  type Saved,
  type Side,
} from "./training";
const replies = replyData as unknown as Replies;
export type Entry = { sans: string[]; side: Side };
const source = {
  moves: (ucis: string[]) => window.desk.openingMoves(ucis),
  notes: (sans: string[]) => window.desk.openingNotes(sans),
  search: (q: Query) => window.desk.search(q, { ...defaults, threads: 4 }),
};
function load(all: Named[]): Saved {
  try {
    const s = JSON.parse(localStorage.getItem("openings") || "{}");
    return upgradeSaved(
      { progress: s.progress || {}, extra: s.extra || {} },
      all,
    );
  } catch {
    return { progress: {}, extra: {} };
  }
}
/**
 * Fetches one lesson. It lives in this component's memory, so it is gone as
 * soon as the student picks another line or leaves.
 */
function useLesson(drill: Drill, wait = 0) {
  const [state, set] = useState<{
    drill: Drill;
    lesson?: Lesson;
    node?: Node;
    failed?: boolean;
  }>({ drill });
  const [turn, again] = useState(0);
  useEffect(() => {
    let live = true;
    set({ drill });
    const t = setTimeout(
      () =>
        prepare(
          drill,
          source,
          () => live,
          (node) => live && set({ drill, node }),
        )
          .then((lesson) => {
            if (live && lesson)
              set({ drill, lesson, node: lesson.nodes[drill.sans.length] });
          })
          .catch(() => live && set({ drill, failed: true })),
      wait,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [drill.id, turn]);
  const now = state.drill.id === drill.id ? state : { drill };
  return {
    lesson: undefined,
    node: undefined,
    failed: false,
    ...now,
    retry: () => again(turn + 1),
  } as typeof state & { retry: () => void };
}
type Props = {
  theme: Theme;
  book: string;
  entry?: Entry;
  /** To the endgames. */
  turn: () => void;
  analyze: (sans: string[]) => void;
  spar: (ucis: string[], side: "White" | "Black") => void;
  items: Study[];
  /** The student's name in imported games, if known. */
  me: string;
  /** A learned line to review right away. */
  today?: string;
};
/** An opening with every named variation in it. */
type Shelf = { title: string; course?: Course; list: Named[] };
/** What the library shows. It outlives a lesson, so coming back changes nothing. */
type View = {
  side: Side;
  query: string;
  /** The chosen square. Without one it is the course that matters most. */
  tile?: string;
  /** An opening from the list of all of them. */
  family?: string;
  /** Whether every variation of the course is listed. */
  full?: boolean;
  /** The moves of the variation that was opened last. */
  at?: string;
};
const sideOf = (side: Side) => (side === "white" ? "White" : "Black");
const day = (p?: Progress) => (!p ? "New" : isDue(p) ? "Today" : when(p));
const many = (n: number, one: string) =>
  n.toLocaleString("en") + " " + one + (n === 1 ? "" : "s");
/** The end of a name, without the opening it belongs to. */
const without = (name: string) =>
  name
    .slice(familyOf(name).length)
    .replace(/^(?:[:,]| ·) /, "")
    .replace(/^with /, "With ");
/** What stands large for a line, and the opening behind it. */
function titled(name: string) {
  const [line, move] = spelled(name).split(" · "),
    family = familyOf(line),
    own = [without(line), move].filter(Boolean).join(", ");
  return own ? { own, family } : { own: family, family: "" };
}
/** A name for a small square: what every defense has goes first. */
const short = (name: string) =>
  (name.length > 16 ? name.replace(/ Defense$/, "") : spelled(name))
    // No break after a hyphen, as in "Caro-Kann".
    .replaceAll("-", "-\u2060")
    .replaceAll("'", "’");
/** The first sentence. The point after the number of a move ends none. */
const sentence = (text: string) =>
  text.match(/^.*?(?<!(?:^|\s)\d+\.*)[.!?]+(?=\s|$)/s)?.[0] || text;
/** As much of it as says something alone. It may end at a comma. */
const gist = (text: string) => {
  const all = sentence(text).replace(/\.$/, "");
  return /^(If|When|Once|After|As|With|Without|In|On|At|From|By|For)\b/.test(
    all,
  )
    ? all
    : all.replace(
        /^(.{14,}?)[,:;] (?!(but|yet|though|if|unless|not|or) |\S+( and |, )).*/s,
        "$1",
      );
};
/** The move that gives a line its name, "3... Bc5". */
const last = (sans: string[]) => inLine(sans.slice(-1), sans.length - 1);
// People reach some lines far more often than others. It takes a moment to
// count, so every line is counted once.
const counted = new WeakMap<Named, number>();
function weight(o: Named) {
  if (!counted.has(o)) counted.set(o, reach(replies, o.sans));
  return counted.get(o)!;
}
/** The squares behind the courses, made of the same pieces. */
const pictures = {
  all:
    put("bN", 215, 300, 1.3) +
    put("wB", 575, 300, 1.3) +
    put("wR", 215, 595, 1.3) +
    put("bQ", 575, 595, 1.3),
  white: put("wK", 400, 480, 2.4),
  black: put("bK", 400, 480, 2.4),
  lines:
    put("wP", 130, 615, 1.15) +
    put("wN", 325, 540, 1.55) +
    put("wQ", 585, 440, 2),
};
const Picture = ({ id }: { id: keyof typeof pictures }) => (
  <svg
    className="poster"
    viewBox="0 0 800 800"
    preserveAspectRatio="xMidYMid slice"
    aria-hidden
    dangerouslySetInnerHTML={{
      __html: `<g transform="translate(72 148) scale(.82)">${pictures[id]}</g>`,
    }}
  />
);
export function Openings({
  theme,
  book,
  entry,
  turn,
  analyze,
  spar,
  items,
  me,
  today,
}: Props) {
  const all = useMemo(() => catalog(book), [book]);
  const families = useMemo(() => {
    const out = new Map<string, Named[]>();
    for (const o of all) {
      const k = familyOf(o.name);
      out.set(k, [...(out.get(k) || []), o]);
    }
    return [...out].sort((a, b) => b[1].length - a[1].length);
  }, [all]);
  const [saved, store] = useState(() => load(all));
  const shelfOf = (name: string): Shelf => ({
    title: familyOf(name),
    list: families.find((f) => f[0] === familyOf(name))?.[1] || [],
  });
  const found = entry && named(all, entry.sans);
  const [view, look] = useState<View>({
      side: entry?.side || "white",
      query: "",
      tile: found && (courseOf(found, entry!.side)?.id || "all"),
    }),
    { side, query, tile: picked, family } = view;
  // The variation on the board, and the opening it was chosen from.
  const [page, turnTo] = useState<{ shelf: Shelf; drill: Drill } | undefined>(
    found && { shelf: shelfOf(found.name), drill: drillOf(found, side) },
  );
  const [session, setSession] = useState<
    | {
        drill: Drill;
        lesson?: Lesson;
        learn: boolean;
        run: number;
      }
    | undefined
  >(
    // Home sends the line that is due today.
    today && saved.extra[today]
      ? { drill: saved.extra[today], learn: false, run: 0 }
      : undefined,
  );
  const [detour, surprise] = useState<Known>();
  // Each start is a new run. Saving progress must not restart the lesson.
  const runs = useRef(0);
  const start = (next?: { drill: Drill; lesson?: Lesson; learn: boolean }) =>
    setSession(next && { ...next, run: ++runs.current });
  const games = useMemo(() => mine(items, me, book), [items, me, book]),
    own = useMemo(() => played(games, side, all), [games, side, all]);
  // One list for the learned lines of both sides.
  const known = lines(saved);
  const due = Object.values(saved.extra).filter((d) =>
    isDue(saved.progress[d.id]),
  );
  // Without a choice it is the course with a line for today, or else the one
  // the student plays most.
  const first = due.find((d) => d.side === side && courseFor(d)),
    usual = own[0] && courseOf(own[0].usual, side),
    // A course of the other side is no choice, nor is a list without games.
    fits =
      picked === "played"
        ? own.length > 0
        : !courses.some((c) => c.id === picked && c.side !== side),
    tile =
      (fits && picked) ||
      (
        (first && courseFor(first)) ||
        usual ||
        courses.find((c) => c.side === side)!
      ).id,
    course = courses.find((c) => c.id === tile);
  const shelf = useMemo<Shelf | undefined>(
    () =>
      family
        ? shelfOf(family)
        : course && {
            title: course.name,
            course,
            list: all.filter((o) => covers(course, o)),
          },
    [all, course, family],
  );
  function finish(lesson: Lesson, learn: boolean, mistakes: number) {
    const { drill } = lesson,
      old = saved.progress[drill.id];
    const progress: Progress = learn
      ? old || { ...fresh(), due: Date.now() }
      : grade(old, mistakes);
    // Only the moves stay behind, so the next review trains the same line.
    const next = {
      progress: { ...saved.progress, [drill.id]: progress },
      extra: { ...saved.extra, [drill.id]: { ...drill, full: lesson.sans } },
    };
    store(next);
    localStorage.setItem("openings", JSON.stringify(next));
    if (another(old, learn)) note("openings");
    return progress;
  }
  if (detour)
    return (
      <Detour
        line={detour}
        {...{ theme, analyze }}
        leave={() => surprise(undefined)}
      />
    );
  if (session) {
    const { drill } = session;
    const waiting = due.find((d) => d.id !== drill.id);
    const unseen = page?.shelf.list.find((o) => {
      const { id } = drillOf(o, drill.side);
      return id !== drill.id && !saved.progress[id];
    });
    const next = waiting || (unseen && drillOf(unseen, drill.side));
    const props = {
      theme,
      analyze,
      spar,
      learn: session.learn,
      home: page ? "Opening" : "Openings",
      leave: () => start(undefined),
      practice: (lesson: Lesson) => start({ drill, lesson, learn: false }),
      finish: (lesson: Lesson, mistakes: number) =>
        finish(lesson, session.learn, mistakes),
      next: next && {
        name: next.name,
        go: () => {
          if (page) {
            look({ ...view, side: next.side });
            turnTo({
              shelf: next === waiting ? shelfOf(next.name) : page.shelf,
              drill: next,
            });
          }
          start({ drill: next, learn: !saved.progress[next.id] });
        },
      },
    };
    return session.lesson ? (
      <Session key={session.run} lesson={session.lesson} {...props} />
    ) : (
      <Fetched key={session.run} drill={drill} {...props} />
    );
  }
  if (page) {
    const { list, course, title } = page.shelf;
    return (
      <Variation
        key={title + side}
        {...{ theme, spar, side, saved, all }}
        current={page.drill}
        choose={(drill) => turnTo({ ...page, drill })}
        surprise={surprise}
        start={(lesson, learn) => start({ drill: lesson.drill, lesson, learn })}
        swap={(drill) => {
          look({ ...view, side: drill.side });
          turnTo({ shelf: shelfOf(drill.name), drill });
        }}
        back={() => turnTo(undefined)}
        home={() => {
          look({ ...view, full: false, family: undefined });
          turnTo(undefined);
        }}
        others={
          list.length > 1
            ? () => {
                look({
                  side,
                  query: "",
                  tile: course?.id || "all",
                  family: course ? undefined : title,
                  full: true,
                  at: page.drill.sans.join(),
                });
                turnTo(undefined);
              }
            : undefined
        }
      />
    );
  }
  const change = (to: Partial<View>) =>
      look({ ...view, family: undefined, full: false, query: "", ...to }),
    open = (shelf: Shelf, drill: Drill) => {
      look((v) => ({ ...v, at: drill.sans.join() }));
      turnTo({ shelf, drill });
    },
    begin = (shelf: Shelf, drill: Drill) => {
      open(shelf, drill);
      // A learned line is played the way it was learned.
      start({
        drill: saved.extra[drill.id] || drill,
        learn: !saved.progress[drill.id],
      });
    },
    review = () => start({ drill: due[0], learn: false });
  const listed = !!shelf && !!((fits && view.full) || family),
    // A long list of variations is searched by itself.
    inside = listed && shelf.list.length > 12;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results =
    words.length && !inside
      ? all
          .filter((o) =>
            words.every((w) =>
              (o.eco + " " + o.name).toLowerCase().includes(w),
            ),
          )
          .sort((a, b) => a.sans.length - b.sans.length)
          .slice(0, 60)
      : undefined;
  const learned = Object.values(saved.extra).filter((d) => d.side === side);
  const squares = [
    ...courses
      .filter((c) => c.side === side)
      .map((c) => {
        const own = learned.filter((d) => covers(c, d));
        return {
          id: c.id,
          name: c.name,
          picture: <Scene id={c.id} />,
          note: own.some((d) => due.includes(d))
            ? "Today"
            : own.length
              ? own.length + " learned"
              : c.level,
        };
      }),
    {
      id: "all",
      name: "All openings",
      picture: <Picture id="all" />,
      note: families.length,
    },
    ...(own.length
      ? [
          {
            id: "played",
            name: "You play these",
            picture: <Picture id={side} />,
            note: many(own.length, "opening"),
          },
        ]
      : []),
    ...(known.length
      ? [
          {
            id: "lines",
            name: "Your lines",
            picture: <Picture id="lines" />,
            note: due.length ? "Today" : known.length + " learned",
          },
        ]
      : []),
  ];
  return (
    <Library
      wall={
        <Wall across={4} label="Openings" className="courses">
          {squares.map(({ id, name, picture, note }) => (
            <button
              key={id}
              data-tile={id}
              aria-pressed={id === tile && !results}
              onClick={() => change({ tile: id })}
            >
              {picture}
              <span className="name">
                <b>{short(name)}</b>
                {note}
              </span>
            </button>
          ))}
        </Wall>
      }
      turn={turn}
      side={side}
      play={(side) =>
        look({
          ...view,
          side,
          tile: tile === "all" || tile === "played" ? tile : undefined,
          full: false,
        })
      }
      query={query}
      find={(query) => look({ ...view, query })}
      count={inside ? shelf.list.length : all.length}
      inside={inside}
      up={
        query
          ? () => look({ ...view, query: "" })
          : listed
            ? () => change({})
            : undefined
      }
    >
      {results ? (
        results.length ? (
          <Rest className="found" unit="var(--line)" label="Openings found">
            {results.map((o) => (
              <Line
                key={o.sans.join()}
                name={o.name}
                sans={o.sans}
                lead={last(o.sans)}
                press={() => open(shelfOf(o.name), drillOf(o, side))}
              />
            ))}
          </Rest>
        ) : (
          <Say who={<Guide mood="think" />} title="No opening with that name" />
        )
      ) : shelf ? (
        listed ? (
          <List
            key={shelf.title + side}
            {...{ shelf, side, saved, words }}
            at={view.at}
            home={() => change({})}
            open={(drill) => open(shelf, drill)}
            begin={(drill) => begin(shelf, drill)}
          />
        ) : (
          <Chosen
            key={shelf.title}
            {...{ shelf, side, saved, due, review }}
            games={games.filter(
              (g) =>
                g.white === (side === "white") &&
                covers(shelf.course!, { name: g.opening, sans: g.sans }),
            )}
            all={all}
            full={() => look({ ...view, tile, full: true, query: "" })}
            open={(drill) => open(shelf, drill)}
            begin={(drill) => begin(shelf, drill)}
          />
        )
      ) : tile === "all" ? (
        <>
          <Say title="All openings" least={2}>
            {"The " +
              spelled(families[0][0]) +
              " alone has " +
              many(families[0][1].length, "variation") +
              "."}
          </Say>
          <Rest className="families" label="All openings">
            {families.map(([name, list]) => (
              <Row
                key={name}
                note={list.length}
                press={() => look({ ...view, tile, family: name })}
              >
                {spelled(name)}
              </Row>
            ))}
          </Rest>
        </>
      ) : tile === "played" ? (
        <>
          <Say title="You play these">
            {"They come up most in your " +
              many(
                games.filter((g) => g.white === (side === "white")).length,
                "game",
              ) +
              " with " +
              sideOf(side) +
              ", so know them first."}
          </Say>
          <Rows tall={own.length < 5} label="You play these">
            {own.map((x) => (
              <Row
                key={x.family}
                lead={
                  x.score === undefined ? undefined : Math.round(x.score) + "%"
                }
                note={many(x.games, "game")}
                press={() => open(shelfOf(x.family), drillOf(x.usual, side))}
              >
                {spelled(x.family)}
              </Row>
            ))}
          </Rows>
          <Acts
            saved={saved}
            drills={own.map((x) => drillOf(x.usual, side))}
            begin={(d) => begin(shelfOf(d.name), d)}
          >
            <button onClick={() => change({ tile: "all" })}>
              All openings
            </button>
          </Acts>
        </>
      ) : (
        <>
          <Say title="Your lines" least={2}>
            {due.length
              ? many(due.length, "line") + " to review."
              : "The next one comes back " +
                when(known[0].progress).toLowerCase() +
                "."}
          </Say>
          <Lines
            known={known}
            press={(drill) => {
              look({ ...view, side: drill.side });
              open(shelfOf(drill.name), drill);
            }}
            review={due.length ? review : undefined}
          />
        </>
      )}
    </Library>
  );
}
/** The wall, and beside it what is chosen or searched there. */
function Library({
  wall,
  turn,
  side,
  play,
  query,
  find,
  count,
  inside,
  up,
  children,
}: {
  wall: ReactNode;
  turn: () => void;
  side: Side;
  play: (side: Side) => void;
  query: string;
  find: (query: string) => void;
  /** How many variations the search goes through. */
  count: number;
  /** Whether it stays within one opening. */
  inside: boolean;
  /** One step back, if there is one. */
  up?: () => void;
  children: ReactNode;
}) {
  useKeys({ Escape: up });
  return (
    <Stage name="openings" field={wall}>
      <Seg
        label="Learn"
        value="openings"
        options={[
          ["openings", "Openings"],
          ["endgames", "Endgames"],
        ]}
        choose={(id) => id === "endgames" && turn()}
      />
      <div className="seg sides" role="group" aria-label="Your side">
        <label className="entry">
          <Icon name="search" />
          <input
            aria-label={inside ? "Find a variation" : "Find an opening"}
            placeholder={many(count, "variation")}
            value={query}
            spellCheck={false}
            onChange={(e) => find(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              if (query) find("");
              else e.currentTarget.blur();
            }}
          />
        </label>
        {(["white", "black"] as const).map((s) => (
          <button key={s} aria-pressed={s === side} onClick={() => play(s)}>
            {sideOf(s)}
          </button>
        ))}
      </div>
      {children}
    </Stage>
  );
}
/** The last block: a way to more, and what to do with the line that is next. */
function Acts({
  drills,
  saved,
  begin,
  children,
}: {
  drills: Drill[];
  saved: Saved;
  begin: (d: Drill) => void;
  children: ReactNode;
}) {
  // What is due comes first, then something new.
  const next =
      drills.find((d) => isDue(saved.progress[d.id])) ||
      drills.find((d) => !saved.progress[d.id]) ||
      drills.at(0),
    state = next && saved.progress[next.id],
    go = next && (() => begin(next));
  useKeys({ Enter: go });
  return (
    <div className="acts">
      {children}
      <button
        className="go"
        title={next && spelled(next.name)}
        disabled={!next}
        onClick={go}
      >
        {!state ? "Learn" : isDue(state) ? "Review" : "Practice"}
      </button>
    </div>
  );
}
/** A line in a list of lines: its name above its moves. */
function Line({
  id,
  name,
  sans,
  lead,
  note,
  press,
}: {
  id?: string;
  name: string;
  sans: string[];
  lead: ReactNode;
  note?: ReactNode;
  press: () => void;
}) {
  const { own, family } = titled(name),
    moves = inLine(sans);
  return (
    <button
      className="entry line"
      data-line={id}
      title={spelled(name) + "\n" + moves}
      onClick={press}
    >
      <span className="lead">{lead}</span>
      <span className="text">
        <span>
          <b>{own}</b>{" "}
          {family && (
            <span
              className="soft family"
              style={{ "--letters": own.length } as CSSProperties}
            >
              {family}
            </span>
          )}
        </span>
        <span className="soft">
          {moves
            .split(/ (?=\d+\.)/)
            .flatMap((x) => [<span key={x}>{x}</span>, " "])}
        </span>
      </span>
      {note && <span className="note">{note}</span>}
    </button>
  );
}
/** Every line the student learned, for both sides. A few have taller rows. */
function Lines({
  known,
  press,
  review,
}: {
  known: Learned[];
  press: (d: Drill) => void;
  /** Plays what is due. */
  review?: () => void;
}) {
  useKeys({ Enter: review });
  return (
    <>
      <div
        className={"rows my-lines" + (known.length < 5 ? " few" : "")}
        role="group"
        aria-label="Your lines"
      >
        {known.map(({ drill, progress, due, share }) => (
          <Line
            key={drill.id}
            id={drill.id}
            name={drill.name}
            sans={drill.full || drill.sans}
            lead={<Man k={drill.side === "white" ? "wK" : "bK"} />}
            note={
              <>
                {due ? <b>{day(progress)}</b> : day(progress)}
                <span className="sits" aria-hidden>
                  {gaps.slice(1).map((_, i) => (
                    <i
                      key={i}
                      data-on={i < share * (gaps.length - 1) || undefined}
                    />
                  ))}
                </span>
              </>
            }
            press={() => press(drill)}
          />
        ))}
      </div>
      {review && (
        <div className="acts">
          <button className="go" onClick={review}>
            Review now
          </button>
        </div>
      )}
    </>
  );
}
/**
 * What to do next in a course: what is due, something new, what is known, and
 * more that is new. Every name comes once.
 */
function upcoming({ list, course }: Shelf, side: Side, saved: Saved) {
  const known = Object.values(saved.extra)
      .filter(
        (d) => d.side === side && saved.progress[d.id] && covers(course!, d),
      )
      .sort((a, b) => saved.progress[a.id].due - saved.progress[b.id].due),
    due = known.filter((d) => isDue(saved.progress[d.id])),
    names = new Set(known.map((d) => d.name)),
    other = [...list]
      .sort((a, b) => weight(b) - weight(a))
      .filter((o) => !names.has(o.name) && names.add(o.name))
      .map((o) => drillOf(o, side));
  return [
    ...due,
    ...other.slice(0, 1),
    ...known.slice(due.length),
    ...other.slice(1),
  ];
}
/** A chosen course: what it is about, and what comes next in it. */
function Chosen({
  shelf,
  side,
  saved,
  due,
  games,
  all,
  review,
  full,
  open,
  begin,
}: {
  shelf: Shelf;
  side: Side;
  saved: Saved;
  /** Every line that waits, also those of other openings. */
  due: Drill[];
  /** The student's own games with this opening. */
  games: Mine[];
  all: Named[];
  review: () => void;
  full: () => void;
  open: (d: Drill) => void;
  begin: (d: Drill) => void;
}) {
  const course = shelf.course!,
    list = useMemo(() => upcoming(shelf, side, saved), [shelf, saved]),
    root = familyOf(list[0].name);
  const usual = useMemo(
      () => played(games, side, all, 1)[0]?.usual,
      [games.length],
    ),
    results = (
      [
        [1, "won"],
        [0.5, "drawn"],
        [0, "lost"],
      ] as const
    )
      .map(([x, word]) => [games.filter((g) => g.score === x).length, word])
      .filter(([n]) => n)
      .map(([n, word]) => n + " " + word)
      .join(", ");
  const elsewhere = due.some((d) => d.side !== side || !covers(course, d));
  // As many rows as there is room for. The others wrap into a second column.
  const box = useRef<HTMLDivElement>(null),
    key = [course.id, elsewhere, innerWidth, innerHeight].join(),
    [room, fit] = useState({ key, rows: 4 }),
    rows = room.key === key ? room.rows : 4;
  useLayoutEffect(() => {
    const shown = [...box.current!.querySelectorAll<HTMLElement>(".step")],
      whole = shown.filter((x) => !x.offsetLeft).length;
    if (whole < shown.length) fit({ key, rows: whole });
  });
  return (
    <>
      <div className="chosen" ref={box}>
        <Say title={spelled(course.name)} least={4}>
          {spelled(course.idea)}
        </Say>
        <Rows tall label="Variations">
          {elsewhere && (
            <button className="entry due" title="Review now" onClick={review}>
              <b>{many(due.length, "line")} to review</b>
            </button>
          )}
          {list.slice(0, rows).map((d) => {
            const own = without(d.name),
              family = familyOf(d.name),
              p = saved.progress[d.id];
            return (
              <button
                key={d.id}
                className="entry step"
                title={spelled(d.name)}
                onClick={() => open(d)}
              >
                <b>{last(d.sans)}</b>
                <span className="soft">
                  {own
                    ? // "With e6" says nothing without the name before it.
                      spelled(own).replace(/^.*, (?!with )/, "")
                    : family === root
                      ? "Main line"
                      : spelled(family)}
                </span>
                <span className="note">
                  {p && isDue(p) ? <b>{day(p)}</b> : day(p)}
                </span>
              </button>
            );
          })}
        </Rows>
      </div>
      {!!games.length && (
        <Rows>
          <Row
            note={results || many(games.length, "game")}
            press={usual && (() => open(drillOf(usual, side)))}
          >
            Your games
          </Row>
        </Rows>
      )}
      <Acts drills={list} {...{ saved, begin }}>
        <button onClick={full}>All variations</button>
      </Acts>
    </>
  );
}
/** Every variation of an opening in groups, the ones people reach most first. */
function List({
  shelf,
  side,
  saved,
  words,
  at,
  home,
  open,
  begin,
}: {
  shelf: Shelf;
  side: Side;
  saved: Saved;
  /** What is searched for. */
  words: string[];
  /** The variation the student comes back from. */
  at?: string;
  home: () => void;
  open: (d: Drill) => void;
  begin: (d: Drill) => void;
}) {
  const groups = useMemo(() => {
    const sorted = [...shelf.list].sort((a, b) => weight(b) - weight(a)),
      root = familyOf(sorted[0].name),
      out = new Map<string, { o: Named; name: string }[]>();
    for (const o of sorted) {
      const family = familyOf(o.name),
        [group, ...rest] = (
          without(o.name) || (family === root ? "Main line" : family)
        )
          // The names have both spellings.
          .replace(/\bMain Line\b/, "Main line")
          .split(", ");
      out.set(group, [
        ...(out.get(group) || []),
        { o, name: rest.join(", ") || "Main line" },
      ]);
    }
    return [...out];
  }, [shelf]);
  const here = useRef<HTMLButtonElement>(null),
    [wide, expand] = useState(
      () =>
        groups.find(([, list]) =>
          list.some((x) => x.o.sans.join() === at),
        )?.[0] || "",
    );
  useLayoutEffect(() => {
    const row = here.current;
    row?.scrollIntoView({ block: "center" });
    row?.focus({ preventScroll: true });
    // After a click Enter stays with the yellow field.
    if (!row?.matches(":focus-visible")) row?.blur();
  }, []);
  const top = groups[0][1][0].o,
    about = shelf.course
      ? shelf.course.idea
      : reason(
          { ...walk(top.sans), notes: [], drill: drillOf(top, side) },
          top.sans.length - 1,
        ).text;
  const fits = (o: Named) =>
    words.every((w) => o.name.toLowerCase().includes(w));
  const row = ({ o, name }: { o: Named; name: string }, twin: boolean) => {
    const d = drillOf(o, side),
      p = saved.progress[d.id];
    return (
      <button
        key={d.id}
        ref={o.sans.join() === at ? here : undefined}
        className="entry variation"
        onClick={() => open(d)}
      >
        <span className="lead">{last(o.sans)}</span>
        <span className="text">
          {twin && name === "Main line" ? "" : spelled(name) + " "}
          {twin && (
            <span className="soft">
              {inLine(o.sans.slice(-4), Math.max(0, o.sans.length - 4))}
            </span>
          )}
        </span>
        {p && (
          <span className="note">{isDue(p) ? <b>{day(p)}</b> : day(p)}</span>
        )}
      </button>
    );
  };
  const shown = groups.flatMap(([name, list]) => {
    const some = list.filter((x) => fits(x.o));
    if (!some.length) return [];
    if (list.length === 1) return [row({ o: list[0].o, name }, false)];
    const open = wide === name || !!words.length;
    return [
      <button
        key={name}
        className="entry"
        aria-expanded={open}
        onClick={() => expand(open ? "" : name)}
      >
        <b>{spelled(name)}</b>
        <span className="note">{list.length}</span>
      </button>,
      ...(open
        ? some.map((x) =>
            row(x, list.filter((y) => y.name === x.name).length > 1),
          )
        : []),
    ];
  });
  return (
    <>
      <Say
        who={shown.length ? undefined : <Guide mood="think" />}
        title={spelled(shelf.title)}
      >
        {shown.length
          ? spelled(brief(about, 110))
          : "No variation with that name."}
      </Say>
      <Rest className="variations" label="Variations">
        {shown}
      </Rest>
      <Acts
        drills={groups.flatMap(([, list]) =>
          list.filter((x) => fits(x.o)).map((x) => drillOf(x.o, side)),
        )}
        {...{ saved, begin }}
      >
        <button aria-label="All openings" onClick={home}>
          Openings
        </button>
      </Acts>
    </>
  );
}
/** One variation on the board, and everything that can be done with it. */
function Variation({
  current,
  side,
  saved,
  theme,
  all,
  choose,
  start,
  spar,
  swap,
  back,
  home,
  others,
  surprise,
}: {
  current: Drill;
  side: Side;
  saved: Saved;
  theme: Theme;
  all: Named[];
  choose: (d: Drill) => void;
  start: (lesson: Lesson, learn: boolean) => void;
  spar: Props["spar"];
  swap: (d: Drill) => void;
  /** To where the variation was chosen. */
  back: () => void;
  /** To the courses. */
  home: () => void;
  /** To the other variations of the opening. */
  others?: () => void;
  surprise: (line: Known) => void;
}) {
  const [wanted, want] = useState<"learn" | "practice">();
  const { lesson, node, failed, retry } = useLesson(
    saved.extra[current.id] || current,
    350,
  );
  const line = useMemo(
    () => lesson || { ...walk(current.sans), notes: [], drill: current },
    [lesson, current.id],
  );
  const base = current.sans.length,
    [ply, go] = useState(base);
  useEffect(() => {
    go(base);
    want(undefined);
  }, [current.id]);
  useEffect(() => {
    if (lesson && wanted) start(lesson, wanted === "learn");
  }, [lesson, wanted]);
  const at = Math.min(ply, line.ucis.length),
    said = at ? reason(line, at - 1) : undefined,
    seen = saved.progress[current.id];
  // The whole lesson once it is there, or as much of it as was learned.
  const known = useMemo<Known>(() => {
      const full = !lesson && saved.extra[current.id]?.full;
      return full ? { ...walk(full), drill: current } : line;
    }, [line]),
    unexpected = useMemo(() => surprises(known, side).length > 0, [known]);
  const foe = side === "white" ? "Black" : "White",
    usual = useMemo(
      () =>
        nexts(
          line.history[base],
          node,
          line.sans[base - 1],
          side,
          courseFor(current),
          5,
        ),
      [node, current.id],
    );
  const { own, family } = titled(current.name);
  /** The variation a move leads to, if it has a name. */
  const leads = (san: string) => {
    const moves = [...current.sans, san].join();
    return all.find((o) => o.sans.join() === moves);
  };
  /** What its name adds to the one in the title, if that is more than a move. */
  const adds = (san: string) => {
    const o = leads(san),
      more = o && titled(o.name).own.replace(own + ", ", "");
    return more === own || /^with /i.test(more || "") ? undefined : more;
  };
  /** Follows one of the moves masters chose from here. */
  function follow(san: string) {
    const move = (base >> 1) + 1 + (base % 2 ? "..." : ".") + san;
    choose(
      drillOf(
        leads(san) || {
          eco: "",
          name: current.name.replace(/ · .*/, "") + " · " + move,
          sans: [...current.sans, san],
        },
        side,
      ),
    );
  }
  const main = seen ? "practice" : "learn",
    way = (k: "learn" | "practice") =>
      wanted === k ? "Loading…" : k === "learn" ? "Learn" : "Practice",
    play = () => !wanted && want(main);
  useKeys({
    Escape: back,
    Enter: failed ? retry : play,
    ArrowLeft: () => go(Math.max(0, at - 1)),
    ArrowRight: () => go(Math.min(line.ucis.length, at + 1)),
  });
  return (
    <Stage
      name="openings variation"
      field={
        <Board
          grid={line.history[at].board}
          pos={line.history[at]}
          theme={theme}
          flip={side === "black"}
          last={line.ucis[at - 1]}
        />
      }
    >
      <Say
        title={
          <>
            {own} {family && <small>{family}</small>}
          </>
        }
        foot={
          <MoveLine
            first={line.history[0]}
            count={line.sans.length}
            cell={(i) => (
              <button
                className={i >= base ? "later" : undefined}
                aria-current={i + 1 === at || undefined}
                onClick={() => go(i + 1)}
              >
                {line.sans[i]}
              </button>
            )}
          />
        }
      >
        {said && (
          <p>
            {said.text} <Credit page={said.page} />
          </p>
        )}
        {lesson && lesson.chances < 0.35 && <p>This line is good for {foe}.</p>}
        {(failed || lesson?.offline) && (
          <p>
            {failed
              ? "This lesson could not be loaded."
              : saved.extra[current.id]
                ? "No connection."
                : "No connection. Stockfish picked the next moves."}
          </p>
        )}
      </Say>
      {usual.length ? (
        <Nexts
          list={usual}
          name={(m) => adds(m.san)}
          pick={(m) => follow(m.san)}
        />
      ) : (
        !lesson && !failed && <div className="coming" />
      )}
      {lesson && (lesson.chances < 0.35 || lesson.offline) && (
        <div className="seg">
          {lesson.chances < 0.35 && (
            <button
              onClick={() =>
                swap(
                  drillOf(
                    { eco: "", name: current.name, sans: current.sans },
                    side === "white" ? "black" : "white",
                  ),
                )
              }
            >
              Play it as {foe}
            </button>
          )}
          {lesson.offline && <button onClick={retry}>Try again</button>}
        </div>
      )}
      <div className="seg ways">
        <button
          disabled={failed || !!wanted}
          onClick={() => want(seen ? "learn" : "practice")}
        >
          {way(seen ? "learn" : "practice")}
        </button>
        {/* A short line gives no chance for it until the lesson is there. */}
        {(unexpected || (!lesson && !failed)) && (
          <button
            title="Play against someone who leaves this line"
            disabled={!unexpected}
            onClick={() => surprise(known)}
          >
            Surprise me
          </button>
        )}
        <button
          onClick={() =>
            spar(line.ucis.slice(0, Math.max(at, base)), sideOf(side))
          }
        >
          Play a bot
        </button>
      </div>
      <div className="acts">
        <button aria-label="All openings" onClick={home}>
          Openings
        </button>
        {others && (
          <button aria-label="All variations" onClick={others}>
            Variations
          </button>
        )}
        {failed ? (
          <button className="go" onClick={retry}>
            Try again
          </button>
        ) : (
          <button className="go" disabled={!!wanted} onClick={play}>
            {way(main)}
          </button>
        )}
      </div>
    </Stage>
  );
}
function Credit({ page }: { page?: string }) {
  return page ? (
    <button
      className="credit"
      title="Text from Wikibooks, CC BY-SA 4.0. Opens the page in your browser."
      onClick={() => window.desk.openPage(page)}
    >
      Wikibooks
    </button>
  ) : null;
}
/** The usual moves from a position, with the share of games and a few words. */
function Nexts({
  list,
  name,
  on,
  pick,
}: {
  list: Next[];
  /** What the variation after a move is called. */
  name?: (m: Next) => string | undefined;
  on?: string;
  pick: (m: Next) => void;
}) {
  return (
    <div
      className="rows nexts"
      role="group"
      aria-label="What masters play next"
    >
      {list.map((m) => (
        <button
          key={m.uci}
          className="entry"
          title={m.text}
          aria-pressed={on === undefined ? undefined : on === m.uci}
          onClick={() => pick(m)}
        >
          <span className="lead">{Math.round(100 * m.share)}%</span>
          <b>{m.san}</b>
          <span className="soft">{name?.(m) || gist(m.text)}</span>
        </button>
      ))}
    </div>
  );
}
type LessonProps = Omit<Parameters<typeof Session>[0], "lesson">;
/** A lesson that still has to be fetched, such as a review that is due. */
function Fetched({ drill, ...props }: LessonProps & { drill: Drill }) {
  const { lesson, failed, retry } = useLesson(drill),
    [empty] = walk([]).history;
  useKeys(
    lesson ? {} : { Escape: props.leave, Enter: failed ? retry : undefined },
  );
  if (lesson) return <Session lesson={lesson} {...props} />;
  return (
    <Stage
      name="openings drill"
      field={
        <Board
          grid={empty.board}
          pos={empty}
          theme={props.theme}
          flip={drill.side === "black"}
        />
      }
    >
      <Say
        who={<Guide mood={failed ? "oops" : "think"} />}
        title={
          failed ? "This lesson could not be loaded" : "Getting the lesson…"
        }
        foot={spelled(drill.name)}
      />
      <Steps marks={[]} label="Your moves" />
      <Moves first={empty} sans={[]} />
      <div className="acts">
        <button aria-label="Back to the opening" onClick={props.leave}>
          {props.home}
        </button>
        {failed ? (
          <button className="go" onClick={retry}>
            Try again
          </button>
        ) : (
          <>
            <button disabled>Restart</button>
            {!props.learn && <button disabled>Hint</button>}
          </>
        )}
      </div>
    </Stage>
  );
}
function Session({
  lesson,
  learn,
  theme,
  home,
  finish,
  leave,
  practice,
  next,
  analyze,
  spar,
}: {
  lesson: Lesson;
  learn: boolean;
  theme: Theme;
  /** The page behind it. */
  home: string;
  finish: (lesson: Lesson, mistakes: number) => Progress;
  leave: () => void;
  practice: (lesson: Lesson) => void;
  next?: { name: string; go: () => void };
  analyze: Props["analyze"];
  spar: Props["spar"];
}) {
  const line = lesson,
    drill = lesson.drill,
    course = courseFor(drill);
  const [ply, go] = useState(0),
    // Where the mistakes were made, one entry for each.
    [misses, miss] = useState<number[]>([]),
    [tries, setTries] = useState(0),
    [note, say] = useState<Word>(),
    [checking, check] = useState(false),
    [result, done] = useState<Progress>();
  const alive = useRef(true),
    // A restart leaves a check that still runs without a question.
    round = useRef(0);
  const total = line.ucis.length,
    end = ply >= total,
    first = drill.side === "white" ? 0 : 1,
    mine = !end && ply % 2 === first,
    p = line.history[ply],
    expected = line.ucis[ply],
    san = line.sans[ply];
  const foe = drill.side === "white" ? "Black" : "White";
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    setTries(0);
    if (end) {
      sound("right");
      if (!result) done(finish(lesson, misses.length));
      return;
    }
    if (mine) return;
    const t = setTimeout(() => go(ply + 1), ply ? 750 : 500);
    return () => clearTimeout(t);
  }, [ply]);
  async function play(m: string) {
    if (!mine || checking) return;
    if (m === expected) {
      say(
        learn
          ? undefined
          : { good: true, head: san + ".", text: reason(line, ply).text },
      );
      go(ply + 1);
      return;
    }
    const played = write(p, [m])[0],
      now = round.current;
    check(true);
    let word: Word;
    try {
      const root = { fen: INITIAL_FEN, moves: line.ucis.slice(0, ply) };
      const judged = await compare(root, m, "sf", 200000, (q) =>
        window.desk.search(q, { ...defaults, threads: 4 }),
      );
      const row: Judged = {
        ...judged,
        i: ply,
        white: p.turn === "white",
        engine: "sf",
        budget: 200000,
        label: quality(judged.loss, defaults.cuts),
        refined: true,
        phase: "Opening",
        tags: [],
        marks: [],
      };
      const node = line.nodes[ply],
        share = node?.total
          ? (node.moves.find((x) => x.uci === m || x.san === played)?.games ||
              0) / node.total
          : popularity(replies, p, played)?.share || 0;
      word =
        judged.loss <= 0.04
          ? {
              good: true,
              head: played,
              text:
                (share > 0.1
                  ? "is a good and popular move too."
                  : "is playable too.") +
                " This line goes another way, so look again.",
            }
          : {
              good: false,
              head: "Not " + played + ".",
              text: plain(
                talk({
                  p,
                  r: row,
                  prev: line.sans[ply - 1],
                  you: p.turn,
                  mode: "short",
                }).why,
              ),
            };
    } catch {
      word = {
        good: false,
        head: played,
        text: "isn’t the move of this line.",
      };
    }
    if (!alive.current || now !== round.current) return;
    check(false);
    say(word);
    if (!word.good) {
      sound("wrong");
      miss([...misses, ply]);
      setTries(tries + 1);
    }
  }
  // Where the line ends the game begins: the plan, what they are after, and
  // the moves that usually come now.
  const goal = line.history[total],
    ahead = useMemo(
      () =>
        goal.isEnd()
          ? undefined
          : {
              ...outlook(goal, drill.side, course),
              moves: nexts(
                goal,
                line.nodes[total],
                line.sans[total - 1],
                drill.side,
                course,
              ),
            },
      [lesson],
    ),
    topics = ahead
      ? [
          ...ahead.plans.map((x) => ({ name: x.do, text: x.why })),
          { name: "What they want", text: ahead.watch },
        ]
      : [],
    [topic, read] = useState(0),
    [peek, look] = useState<Next>(),
    shown = end && peek ? after(goal, peek.uci) : p;
  const before = ply > 0 && mine;
  const foeText = before ? reason(line, ply - 1, !learn) : undefined;
  const told =
      mine && (learn || tries >= 2) ? { san, ...reason(line, ply) } : undefined,
    kept = useLast(told),
    // While someone learns, a move keeps its words until the next one.
    move = learn ? kept : told,
    title = useLast(
      checking
        ? "Let me look at that…"
        : told
          ? "Play " + san
          : mine
            ? "Your move"
            : undefined,
    );
  const onward = learn ? () => practice(lesson) : next ? next.go : leave;
  useKeys({ Escape: leave, Enter: end ? onward : undefined });
  const back = (
    <button aria-label="Back to the opening" onClick={leave}>
      {home}
    </button>
  );
  return (
    <Stage
      name={"openings " + (end ? "finished" : "drill")}
      field={
        <Board
          grid={shown.board}
          pos={shown}
          theme={theme}
          flip={drill.side === "black"}
          last={end && peek ? peek.uci : line.ucis[ply - 1]}
          move={mine && !checking ? play : undefined}
          arrows={told ? [expected] : []}
          marks={mine && tries === 1 ? [expected.slice(0, 2)] : []}
        />
      }
    >
      {end ? (
        <>
          <Say
            who={<Guide mood={learn || !misses.length ? "wow" : "happy"} />}
            title={
              learn
                ? "That’s the whole line"
                : misses.length
                  ? many(misses.length, "mistake")
                  : "Perfect"
            }
            foot={spelled(drill.name)}
          >
            <p>
              {learn
                ? "Now play it from memory."
                : "Next review: " + (result ? when(result).toLowerCase() : "")}
            </p>
            {ahead && <p>{peek ? peek.text : topics[topic].text}</p>}
          </Say>
          {ahead && (
            <Rows label="Your plan from here">
              {topics.map((x, i) => (
                <Row
                  key={x.name}
                  lead={i ? undefined : "Plan"}
                  on={!peek && topic === i}
                  press={() => {
                    look(undefined);
                    read(i);
                  }}
                >
                  {x.name.replace(/\.$/, "")}
                </Row>
              ))}
            </Rows>
          )}
          {!!ahead?.moves.length && (
            <Nexts
              list={ahead.moves}
              on={peek?.uci || ""}
              pick={(m) => look(m.uci === peek?.uci ? undefined : m)}
            />
          )}
          <div className="seg ways">
            <button onClick={() => spar(line.ucis, sideOf(drill.side))}>
              Play a bot
            </button>
            <button onClick={() => analyze(line.sans)}>Analyze</button>
          </div>
          <div className="acts">
            {(learn || next) && back}
            <button
              className="go"
              title={learn ? undefined : next && spelled(next.name)}
              onClick={onward}
            >
              {learn ? "Practice it" : next ? "Next line" : "Done"}
            </button>
          </div>
        </>
      ) : (
        <>
          <Say
            who={
              <Guide
                mood={
                  checking ? "think" : note?.good === false ? "oops" : "calm"
                }
              />
            }
            title={title || ""}
            news={title}
            foot={spelled(drill.name)}
          >
            <div aria-live="polite">
              {note && <Verdict {...note} />}
              {move && !checking && (
                <p>
                  {move.text} <Credit page={move.page} />
                </p>
              )}
              {foeText && !(told && note) && (
                <p>
                  <b>
                    {foe} played {line.sans[ply - 1]}.
                  </b>{" "}
                  {sentence(foeText.text)}
                  <span className="more">
                    {foeText.text.slice(sentence(foeText.text).length)}{" "}
                    <Credit page={foeText.page} />
                  </span>
                </p>
              )}
            </div>
          </Say>
          <div
            className="lesson-progress"
            role="progressbar"
            aria-label="Your moves"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={ply}
          >
            <Steps
              marks={line.ucis.flatMap((_, i): Mark[] =>
                i % 2 !== first
                  ? []
                  : [
                      i < ply
                        ? misses.includes(i)
                          ? "wrong"
                          : "right"
                        : i < ply + 2
                          ? "now"
                          : "",
                    ],
              )}
              label="Your moves"
            />
          </div>
          <Moves first={line.history[0]} sans={line.sans.slice(0, ply)} />
          <div className="acts">
            {back}
            <button
              onClick={() => {
                round.current++;
                check(false);
                go(0);
                miss([]);
                setTries(0);
                say(undefined);
              }}
            >
              Restart
            </button>
            {!learn && (
              <button
                disabled={!mine || tries >= 2}
                onClick={() => {
                  setTries(tries + 1);
                  if (!tries) miss([...misses, ply]);
                }}
              >
                {tries ? "Show move" : "Hint"}
              </button>
            )}
          </div>
        </>
      )}
    </Stage>
  );
}
