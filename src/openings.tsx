import { useEffect, useMemo, useRef, useState } from "react";
import { Board, Diagram } from "./board";
import { Icon, Piece, type Theme } from "./art";
import { Guide } from "./coach";
import replyData from "../assets/replies.json";
import { courses, type Course } from "./courses";
import { Detour, surprises, type Known } from "./detour-room";
import { compare, quality, type Row } from "./review";
import { brief, nexts, outlook, reason, type Next } from "./lessons";
import { after } from "./sense";
import { plain, talk } from "./talk";
import { defaults, type Query } from "./shared";
import { INITIAL_FEN, sans as write } from "./game";
import {
  another,
  catalog,
  courseFor,
  covers,
  drillOf,
  familyOf,
  fresh,
  grade,
  isDue,
  named,
  popularity,
  prepare,
  reach,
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
import type { Node } from "./online";
import { mine } from "./games";
import { lines, played } from "./my-openings";
import { note } from "./progress";
import { inLine } from "./repertoire";
import { MoveLine, ScoreSheet } from "./score";
import { sound } from "./sound";
import type { Study } from "./store";
import "./openings.css";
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
  analyze: (sans: string[]) => void;
  spar: (ucis: string[], side: "White" | "Black") => void;
  items: Study[];
  /** The student's name in imported games, if known. */
  me: string;
};
/** An opening with every named variation in it. */
type Shelf = { title: string; course?: Course; list: Named[] };
export function Openings({
  theme,
  book,
  entry,
  analyze,
  spar,
  items,
  me,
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
  const [side, setSide] = useState<Side>(entry?.side || "white");
  const shelfOf = (name: string): Shelf => ({
    title: familyOf(name),
    list: families.find((f) => f[0] === familyOf(name))?.[1] || [],
  });
  const found = entry && named(all, entry.sans);
  const [shelf, open] = useState<Shelf | undefined>(
    found && shelfOf(found.name),
  );
  const [chosen, choose] = useState<Drill | undefined>(
    found && drillOf(found, side),
  );
  const [session, setSession] = useState<{
    drill: Drill;
    lesson?: Lesson;
    learn: boolean;
    run: number;
  }>();
  const [detour, surprise] = useState<Known>();
  // Each start is a new run. Saving progress must not restart the lesson.
  const runs = useRef(0);
  const start = (next?: { drill: Drill; lesson?: Lesson; learn: boolean }) =>
    setSession(next && { ...next, run: ++runs.current });
  const [query, search] = useState("");
  const games = useMemo(() => mine(items, me, book), [items, me, book]),
    own = useMemo(() => played(games, side, all), [games, side, all]);
  // One list for the learned lines of both sides.
  const [listed, list] = useState(false),
    known = lines(saved);
  const due = Object.values(saved.extra).filter((d) =>
    isDue(saved.progress[d.id]),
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
    const unseen = shelf?.list.find((o) => {
      const { id } = drillOf(o, drill.side);
      return id !== drill.id && !saved.progress[id];
    });
    const next = waiting || (unseen && drillOf(unseen, drill.side));
    const props = {
      theme,
      analyze,
      spar,
      learn: session.learn,
      leave: () => start(undefined),
      practice: (lesson: Lesson) => start({ drill, lesson, learn: false }),
      finish: (lesson: Lesson, mistakes: number) =>
        finish(lesson, session.learn, mistakes),
      next: next && {
        name: next.name,
        go: () => {
          if (shelf) {
            setSide(next.side);
            open(next === waiting ? shelfOf(next.name) : shelf);
            choose(next);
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
  if (shelf)
    return (
      <Detail
        key={shelf.title + side}
        {...{ shelf, theme, choose, spar, side, saved }}
        first={chosen}
        surprise={(line) => {
          choose(line.drill);
          surprise(line);
        }}
        start={(lesson, learn) => {
          choose(lesson.drill);
          start({ drill: lesson.drill, lesson, learn });
        }}
        swap={(d) => {
          setSide(d.side);
          open(shelfOf(d.name));
          choose(d);
        }}
        back={() => {
          open(undefined);
          choose(undefined);
        }}
      />
    );
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results = words.length
    ? all
        .filter((o) =>
          words.every((w) => (o.eco + " " + o.name).toLowerCase().includes(w)),
        )
        .sort((a, b) => a.sans.length - b.sans.length)
        .slice(0, 60)
    : [];
  const learned = Object.values(saved.extra).filter((d) => d.side === side);
  return (
    <section className="openings">
      <div className="openings-head">
        <h1>Openings</h1>
        <label className="find">
          <Icon name="search" size={17} />
          <input
            aria-label="Find an opening"
            placeholder={
              "Search " + all.length.toLocaleString() + " variations"
            }
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="sides">
          {!!known.length && (
            <button
              className="lines-button"
              aria-pressed={listed}
              onClick={() => {
                search("");
                list(!listed);
              }}
            >
              Your lines <small>{known.length}</small>
            </button>
          )}
          {(["white", "black"] as const).map((s) => (
            <button
              key={s}
              aria-pressed={s === side && !listed}
              onClick={() => {
                list(false);
                setSide(s);
              }}
            >
              <Piece k={s === "white" ? "K" : "k"} />
              {s === "white" ? "White" : "Black"}
            </button>
          ))}
        </div>
      </div>
      {!!due.length && !words.length && (
        <div className="due">
          <Guide mood="happy" />
          <b>
            {due.length} {due.length === 1 ? "line" : "lines"} to review
          </b>
          <button
            className="primary"
            onClick={() => start({ drill: due[0], learn: false })}
          >
            Review now
          </button>
        </div>
      )}
      {words.length ? (
        <div className="found">
          {results.map((o) => (
            <button
              key={o.sans.join()}
              onClick={() => {
                open(shelfOf(o.name));
                choose(drillOf(o, side));
              }}
            >
              <b>{o.name}</b>
              <span>{inLine(o.sans)}</span>
            </button>
          ))}
          {!results.length && <p>No opening with that name.</p>}
        </div>
      ) : listed && known.length ? (
        <div className="my-lines">
          {known.map(({ drill, progress, due, share }) => (
            <button
              key={drill.id}
              data-line={drill.id}
              onClick={() => {
                setSide(drill.side);
                open(shelfOf(drill.name));
                choose(drill);
              }}
            >
              <Piece k={drill.side === "white" ? "K" : "k"} />
              <span>
                <b>{drill.name}</b>
                <small>{inLine(drill.full || drill.sans)}</small>
              </span>
              <span className="track">
                <i style={{ width: share * 100 + "%" }} />
              </span>
              <em className={due ? "now" : ""}>{when(progress)}</em>
            </button>
          ))}
        </div>
      ) : (
        <div className="shelves">
          {!!own.length && (
            <>
              <h2>You play these</h2>
              <div className="my-openings">
                {own.map((x) => (
                  <button
                    key={x.family}
                    onClick={() => {
                      open(shelfOf(x.family));
                      choose(drillOf(x.usual, side));
                    }}
                  >
                    <Diagram
                      p={walk(x.usual.sans).history.at(-1)!}
                      theme={theme}
                      flip={side === "black"}
                    />
                    <span>
                      <b>{x.family}</b>
                      <small>
                        {x.games} {x.games === 1 ? "game" : "games"}
                        {x.score !== undefined &&
                          " · " + Math.round(x.score) + "%"}
                      </small>
                    </span>
                  </button>
                ))}
              </div>
              <h2>Courses</h2>
            </>
          )}
          <div className="courses">
            {courses
              .filter((c) => c.side === side)
              .map((c) => {
                const done = learned.filter((d) => covers(c, d)).length;
                return (
                  <button
                    key={c.id}
                    onClick={() =>
                      open({
                        title: c.name,
                        course: c,
                        list: all.filter((o) => covers(c, o)),
                      })
                    }
                  >
                    <Diagram
                      p={walk(c.root.split(" ")).history.at(-1)!}
                      theme={theme}
                      flip={c.side === "black"}
                    />
                    <span>
                      <b>{c.name}</b>
                      <small>{done ? done + " learned" : c.level}</small>
                    </span>
                  </button>
                );
              })}
          </div>
          <h2>All openings</h2>
          <div className="families">
            {families.map(([name, list]) => (
              <button key={name} onClick={() => open({ title: name, list })}>
                <b>{name}</b>
                <small>{list.length}</small>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
const without = (name: string) =>
  name
    .slice(familyOf(name).length)
    .replace(/^[:,] /, "")
    .replace(/^with /, "With ") || "Main line";
function Detail({
  shelf,
  side,
  first,
  saved,
  theme,
  choose,
  start,
  spar,
  swap,
  back,
  surprise,
}: {
  shelf: Shelf;
  side: Side;
  first?: Drill;
  saved: Saved;
  theme: Theme;
  choose: (d: Drill) => void;
  start: (lesson: Lesson, learn: boolean) => void;
  spar: Props["spar"];
  swap: (d: Drill) => void;
  back: () => void;
  surprise: (line: Known) => void;
}) {
  // Variations in groups, the ones people reach most often first.
  const groups = useMemo(() => {
    const out = new Map<string, { o: Named; weight: number }[]>();
    for (const o of shelf.list) {
      const k = without(o.name).split(",")[0];
      out.set(k, [
        ...(out.get(k) || []),
        { o, weight: reach(replies, o.sans) },
      ]);
    }
    return [...out]
      .map(([name, list]) => ({
        name,
        list: list.sort((a, b) => b.weight - a.weight).map((x) => x.o),
        weight: Math.max(...list.map((x) => x.weight)),
      }))
      .sort((a, b) => b.weight - a.weight);
  }, [shelf]);
  const [current, pick] = useState(first || drillOf(groups[0].list[0], side)),
    [filter, setFilter] = useState(""),
    [wide, expand] = useState(() => without(current.name).split(",")[0]),
    [wanted, want] = useState<"learn" | "practice">();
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
  function select(d: Drill) {
    pick(d);
    choose(d);
  }
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  const fits = (o: Named) =>
    words.every((w) => o.name.toLowerCase().includes(w));
  const row = (o: Named, label: string, twin: boolean) => {
    const d = drillOf(o, side),
      p = saved.progress[d.id];
    return (
      <button
        key={d.id}
        aria-pressed={d.id === current.id}
        onClick={() => select(d)}
      >
        <span>
          <b>{label}</b>
          {twin && (
            <i>{inLine(o.sans.slice(-4), Math.max(0, o.sans.length - 4))}</i>
          )}
        </span>
        {p && <small className={isDue(p) ? "now" : ""}>{when(p)}</small>}
      </button>
    );
  };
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
        ).map((m) => ({ ...m, text: brief(m.text) })),
      [node, current.id],
    );
  /** Follows one of the moves masters chose from here. */
  function follow(san: string) {
    const sans = [...current.sans, san],
      known = shelf.list.find((o) => o.sans.join() === sans.join());
    const move = (base >> 1) + 1 + (base % 2 ? "..." : ".") + san;
    select(
      drillOf(
        known || {
          eco: "",
          name: current.name.replace(/ · .*/, "") + " · " + move,
          sans,
        },
        side,
      ),
    );
  }
  return (
    <section className="lesson">
      <div className="lesson-board">
        <Board
          grid={line.history[at].board}
          pos={line.history[at]}
          theme={theme}
          flip={side === "black"}
          last={line.ucis[at - 1]}
        />
      </div>
      <aside className="lesson-panel">
        <div className="lesson-title">
          <button title="All openings" onClick={back}>
            <Icon name="back" />
          </button>
          <h2>{shelf.title}</h2>
          {shelf.list.length > 12 && (
            <input
              aria-label="Find a variation"
              placeholder={"Search " + shelf.list.length}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          )}
        </div>
        <div className="lesson-body">
          {shelf.course && !words.length && <p>{shelf.course.idea}</p>}
          <div className="variations">
            {groups.map((g) => {
              const list = g.list.filter(fits);
              if (!list.length) return null;
              if (g.list.length === 1) return row(list[0], g.name, false);
              const shown = wide === g.name || !!words.length;
              return (
                <div key={g.name} className="group">
                  <button
                    aria-expanded={shown}
                    onClick={() => expand(shown ? "" : g.name)}
                  >
                    <b>{g.name}</b>
                    <small>{g.list.length}</small>
                    <Icon name="down" size={15} />
                  </button>
                  {shown && (
                    <div>
                      {list.map((o) =>
                        row(
                          o,
                          without(o.name).slice(g.name.length + 2) ||
                            "Main line",
                          g.list.filter((x) => x.name === o.name).length > 1,
                        ),
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="about">
          <div className="about-head">
            <h3>{current.name}</h3>
            {unexpected && (
              <button
                className="outline"
                title="Play against someone who leaves this line"
                onClick={() => surprise(known)}
              >
                Surprise me
              </button>
            )}
          </div>
          <MoveLine
            first={line.history[0]}
            count={line.sans.length}
            cell={(i) => (
              <button
                className={
                  (i + 1 === at ? "on" : "") + (i >= base ? " later" : "")
                }
                onClick={() => go(i + 1)}
              >
                {line.sans[i]}
              </button>
            )}
          />
          {said && (
            <p>
              {said.text} <Credit page={said.page} />
            </p>
          )}
          {lesson && lesson.chances < 0.35 && (
            <div className="warn">
              <span>This line is good for {foe}.</span>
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
            </div>
          )}
          {!!usual.length && (
            <>
              <h3>What comes next</h3>
              <Nexts list={usual} pick={(m) => follow(m.san)} />
            </>
          )}
          {(failed || lesson?.offline) && (
            <div className="warn">
              <span>
                {failed
                  ? "This lesson could not be loaded."
                  : saved.extra[current.id]
                    ? "No connection."
                    : "No connection. Stockfish picked the next moves."}
              </span>
              <button onClick={retry}>Try again</button>
            </div>
          )}
        </div>
        <div className="lesson-actions">
          {(["learn", "practice"] as const).map((k) => (
            <button
              key={k}
              className={(k === "learn") === !seen ? "primary" : "outline"}
              disabled={failed || !!wanted}
              onClick={() => want(k)}
            >
              <Icon name={k === "learn" ? "books" : "target"} />{" "}
              {wanted === k ? "Loading…" : k === "learn" ? "Learn" : "Practice"}
            </button>
          ))}
          <button
            className="outline"
            onClick={() =>
              spar(
                line.ucis.slice(0, Math.max(at, base)),
                side === "white" ? "White" : "Black",
              )
            }
          >
            <Icon name="play" /> Play a bot
          </button>
        </div>
      </aside>
    </section>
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
/** The usual moves from a position, each with a word from the coach. */
function Nexts({
  list,
  on,
  pick,
}: {
  list: Next[];
  on?: string;
  pick: (m: Next) => void;
}) {
  return (
    <div className="nexts" aria-label="What masters play next">
      {list.map((m) => (
        <button
          key={m.uci}
          aria-pressed={on === undefined ? undefined : on === m.uci}
          onClick={() => pick(m)}
        >
          <b>{m.san}</b>
          <small>{Math.round(100 * m.share)}%</small>
          <span>{m.text}</span>
        </button>
      ))}
    </div>
  );
}
type LessonProps = Omit<Parameters<typeof Session>[0], "lesson">;
/** A lesson that still has to be fetched, such as a review that is due. */
function Fetched({ drill, ...props }: LessonProps & { drill: Drill }) {
  const { lesson, failed, retry } = useLesson(drill);
  if (lesson) return <Session lesson={lesson} {...props} />;
  return (
    <section className="lesson loading">
      <Guide />
      <h2>{failed ? "This lesson could not be loaded." : drill.name}</h2>
      {failed ? (
        <div className="row">
          <button className="outline" onClick={props.leave}>
            Back
          </button>
          <button className="primary" onClick={retry}>
            Try again
          </button>
        </div>
      ) : (
        <p>Getting the lesson…</p>
      )}
    </section>
  );
}
function Session({
  lesson,
  learn,
  theme,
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
    [misses, miss] = useState(0),
    [tries, setTries] = useState(0),
    [note, say] = useState<{ good: boolean; text: string }>(),
    [checking, check] = useState(false),
    [result, done] = useState<Progress>();
  const alive = useRef(true);
  const total = line.ucis.length,
    end = ply >= total,
    mine = !end && (ply % 2 === 0) === (drill.side === "white"),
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
      if (!result) done(finish(lesson, misses));
      return;
    }
    if (mine) return;
    const t = setTimeout(() => go(ply + 1), ply ? 750 : 500);
    return () => clearTimeout(t);
  }, [ply]);
  async function play(m: string) {
    if (!mine || checking) return;
    if (m === expected) {
      say({
        good: true,
        text: learn ? "" : reason(line, ply).text,
      });
      go(ply + 1);
      return;
    }
    const played = write(p, [m])[0];
    check(true);
    let text = "",
      good = false;
    try {
      const root = { fen: INITIAL_FEN, moves: line.ucis.slice(0, ply) };
      const judged = await compare(root, m, "sf", 200000, (q) =>
        window.desk.search(q, { ...defaults, threads: 4 }),
      );
      const row: Row = {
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
      good = judged.loss <= 0.04;
      const node = line.nodes[ply],
        share = node?.total
          ? (node.moves.find((x) => x.uci === m || x.san === played)?.games ||
              0) / node.total
          : popularity(replies, p, played)?.share || 0;
      text = good
        ? played +
          (share > 0.1
            ? " is a good and popular move too."
            : " is playable too.") +
          " This line goes another way, so look again."
        : "Not " +
          played +
          ". " +
          plain(
            talk({
              p,
              r: row,
              prev: line.sans[ply - 1],
              you: p.turn,
              mode: "short",
            }).why,
          );
    } catch {
      text = played + " isn’t the move of this line.";
    }
    if (!alive.current) return;
    check(false);
    say({ good, text });
    if (!good) {
      sound("wrong");
      miss(misses + 1);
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
    [peek, look] = useState<Next>(),
    shown = end && peek ? after(goal, peek.uci) : p;
  const before = ply > 0 && !end;
  const foeText = before && mine ? reason(line, ply - 1, !learn) : undefined;
  const told = mine && (learn || tries >= 2) ? reason(line, ply) : undefined;
  return (
    <section className="lesson">
      <div className="lesson-board">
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
      </div>
      <aside className="lesson-panel">
        <div className="lesson-title">
          <button title="Back to the opening" onClick={leave}>
            <Icon name="back" />
          </button>
          <h2>{drill.name}</h2>
        </div>
        <div
          className="lesson-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={ply}
        >
          <i style={{ width: (100 * ply) / total + "%" }} />
        </div>
        <div className="lesson-body" aria-live="polite">
          {end ? (
            <div className="finished">
              <div className="say">
                <Guide mood={learn || !misses ? "wow" : "happy"} />
                <div>
                  <h3>
                    {learn
                      ? "That’s the whole line"
                      : misses
                        ? misses + (misses === 1 ? " mistake" : " mistakes")
                        : "Perfect"}
                  </h3>
                  <p>
                    {learn
                      ? "Now play it from memory."
                      : "Next review: " +
                        (result ? when(result).toLowerCase() : "")}
                  </p>
                </div>
              </div>
              {ahead && (
                <>
                  <h3>Your plan from here</h3>
                  <ol className="plans">
                    {ahead.plans.map((x) => (
                      <li key={x.do}>
                        <b>{x.do}</b>
                        <p>{x.why}</p>
                      </li>
                    ))}
                  </ol>
                  <h3>What they want</h3>
                  <p>{ahead.watch}</p>
                  {!!ahead.moves.length && (
                    <>
                      <h3>What comes next</h3>
                      <Nexts
                        list={ahead.moves}
                        on={peek?.uci}
                        pick={(m) => look(m.uci === peek?.uci ? undefined : m)}
                      />
                    </>
                  )}
                </>
              )}
            </div>
          ) : (
            <>
              {note?.text && (
                <p className={"verdict " + (note.good ? "right" : "wrong")}>
                  {note.text}
                </p>
              )}
              {foeText && (
                <div className="said">
                  <h3>
                    {foe} played {line.sans[ply - 1]}
                  </h3>
                  <p>
                    {foeText.text} <Credit page={foeText.page} />
                  </p>
                </div>
              )}
              {mine && (
                <div className="say">
                  <Guide />
                  <div>
                    <h3>
                      {checking
                        ? "Let me look at that…"
                        : told
                          ? "Play " + san
                          : "Your move"}
                    </h3>
                    {told && (
                      <p>
                        {told.text} <Credit page={told.page} />
                      </p>
                    )}
                  </div>
                </div>
              )}
              <ScoreSheet
                className="lesson-moves"
                first={line.history[0]}
                count={ply}
                cell={(i) => (
                  <b data-last={i === ply - 1 || undefined}>{line.sans[i]}</b>
                )}
              />
            </>
          )}
        </div>
        <div className="lesson-actions">
          {end ? (
            <>
              {learn ? (
                <button className="primary" onClick={() => practice(lesson)}>
                  Practice it
                </button>
              ) : next ? (
                <button className="primary" title={next.name} onClick={next.go}>
                  Next line <Icon name="arrow" />
                </button>
              ) : (
                <button className="primary" onClick={leave}>
                  Done
                </button>
              )}
              <button
                className="outline"
                onClick={() =>
                  spar(line.ucis, drill.side === "white" ? "White" : "Black")
                }
              >
                Play a bot
              </button>
              <button className="outline" onClick={() => analyze(line.sans)}>
                Analyze
              </button>
            </>
          ) : (
            <>
              <button
                className="outline"
                onClick={() => {
                  go(0);
                  miss(0);
                  say(undefined);
                }}
              >
                Restart
              </button>
              {!learn && (
                <button
                  className="outline"
                  disabled={!mine || tries >= 2}
                  onClick={() => {
                    setTries(tries + 1);
                    if (!tries) miss(misses + 1);
                  }}
                >
                  {tries ? "Show move" : "Hint"}
                </button>
              )}
            </>
          )}
        </div>
      </aside>
    </section>
  );
}
