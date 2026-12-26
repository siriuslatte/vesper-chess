import { useEffect, useMemo, useRef, useState } from "react";
import type { Chess } from "chessops/chess";
import { Board } from "./board";
import { Icon, Piece, type Theme as Skin } from "./art";
import { Guide } from "./coach";
import { Spark } from "./bits";
import { explain } from "./explain";
import { makeFen, play, replay, sans as write, type Root } from "./game";
import type { Puzzle } from "./online";
import { compare, quality, type Row } from "./review";
import { defaults, type Query } from "./shared";
import type { Study } from "./store";
import { grade, when } from "./training";
import { chosen, dueSlips, slips, type Slip } from "./mistakes";
import {
  change,
  dayOf,
  groups,
  read,
  record,
  repeated,
  right,
  score,
  themeOf,
  themeRating,
  unfold,
  waiting,
  type Kept,
} from "./tactics";
import { ask } from "./hints";
import { Hangs } from "./hang-room";
import { reviewed } from "./scan";
import { Tactics } from "./tactic-room";
import { walk } from "./walk";
import { clock, loadBook, note, ticking, type Target } from "./progress";
import { Beside, Ideas, InARow, Marks, Standing } from "./puzzle-side";
import { sound } from "./sound";
import { puzzles } from "./stash";
import { Rush } from "./rush-room";
import { Vision } from "./vision-room";
import { Guess } from "./guess-room";
import { MoveLine } from "./score";
import "./train.css";
type Run =
  | {
      mode:
        | "rated"
        | "again"
        | "mistakes"
        | "rush"
        | "vision"
        | "guess"
        | "hangs"
        | "tactic";
      only?: string[];
    }
  | { mode: "theme"; theme: string }
  /** The puzzles a rush was lost on, once more and without a clock. */
  | { mode: "missed"; list: Puzzle[] };
const extras = [
  { mode: "rush", name: "Puzzle rush", icon: "clock" },
  { mode: "hangs", name: "What hangs here?", icon: "search" },
  { mode: "tactic", name: "Tactic or not?", icon: "bulb" },
  { mode: "vision", name: "Board vision", icon: "board" },
  { mode: "guess", name: "Guess the move", icon: "books" },
] as const;
type Task =
  | { kind: "puzzle"; puzzle: Puzzle; rated: boolean }
  | { kind: "slip"; slip: Slip };
/** What to tell the student once an exercise is over. */
type Shown = { delta?: number; rating?: number; when?: string };
const search = (q: Query) => window.desk.search(q, { ...defaults, threads: 4 });
/** How much a move gives away, and why, in the coach's words. */
async function weigh(root: Root, p: Chess, move: string, last?: string) {
  const judged = await compare(root, move, "sf", 150000, search);
  const row: Row = {
    ...judged,
    i: root.moves.length,
    white: p.turn === "white",
    engine: "sf",
    budget: 150000,
    label: quality(judged.loss, defaults.cuts),
    refined: true,
    phase: "Middlegame",
    tags: [],
    marks: [],
  };
  // In an exercise the move is always the student's own.
  return {
    loss: judged.loss,
    text: explain(p, row, last, undefined, undefined, p.turn).why,
  };
}
type Props = {
  skin: Skin;
  items: Study[];
  /** The student's name in imported games, if known. */
  me: string;
  start?: Target;
  analyze: (fen: string) => void;
  /** Opens the game an exercise came from, at that move. */
  watch: (study: string, ply: number) => void;
};
export function Puzzles({ skin, items, me, start, analyze, watch }: Props) {
  const [kept, setKept] = useState(() => read(localStorage.getItem("puzzles")));
  const [book, setBook] = useState(() => loadBook("slips"));
  const all = useMemo(() => slips(items, me), [items, me]);
  // More is due on a new day, also when the page was open overnight.
  const [now, tell] = useState(() => clock());
  useEffect(() => ticking(tell), []);
  const due = useMemo(() => dueSlips(all, book), [all, book, now]);
  const again = useMemo(() => waiting(kept), [kept, now]);
  // Quiet positions can only come from the student's reviewed games.
  const reviews = useMemo(() => reviewed(items, me).length, [items, me]);
  const runs = useRef(0);
  const [run, setRun] = useState<(Run & { n: number }) | undefined>(() =>
    start?.room !== "puzzles"
      ? undefined
      : "theme" in start
        ? { mode: "theme", theme: start.theme, n: 0 }
        : { mode: start.mode, only: start.only, n: 0 },
  );
  const only = useMemo(
    () =>
      run?.mode === "mistakes" && run.only
        ? chosen(items, me, run.only)
        : undefined,
    [run, items, me],
  );
  const begin = (r: Run) => setRun({ ...r, n: ++runs.current });
  const save = (next: Kept) => {
    setKept(next);
    try {
      localStorage.setItem("puzzles", JSON.stringify(next));
    } catch {}
  };
  function result(task: Task, clean: boolean): Shown {
    if (task.kind === "slip") {
      const next = {
        ...book,
        [task.slip.id]: grade(book[task.slip.id], clean ? 0 : 3),
      };
      setBook(next);
      try {
        localStorage.setItem("slips", JSON.stringify(next));
      } catch {}
      note("fixes");
      return { when: when(next[task.slip.id]) };
    }
    note("puzzles");
    const p = task.puzzle;
    if (task.rated) {
      const delta = change(kept, p.rating, clean, p.rd);
      save(record(kept, p, clean));
      return { delta, rating: kept.rating + delta };
    }
    const next = repeated(kept, p.id, clean);
    save(next);
    return {
      when: next.again[p.id] ? when(next.again[p.id].progress) : "Learned",
    };
  }
  const leave = () => setRun(undefined);
  if (run?.mode === "rush")
    return (
      <Rush
        {...{ skin, leave, kept }}
        keep={save}
        retry={(list) => begin({ mode: "missed", list })}
      />
    );
  if (run?.mode === "vision") return <Vision {...{ skin, leave }} />;
  if (run?.mode === "hangs")
    return <Hangs {...{ skin, items, me, leave, watch }} />;
  if (run?.mode === "tactic")
    return <Tactics {...{ skin, items, me, leave, watch, kept }} keep={save} />;
  if (run?.mode === "guess") return <Guess {...{ skin, leave }} />;
  if (run)
    return (
      <Session
        key={run.n}
        {...{ run, kept, skin, analyze, watch, result }}
        slips={only || due}
        again={again}
        leave={run.mode === "missed" ? () => begin({ mode: "rush" }) : leave}
        swap={begin}
      />
    );
  const today = kept.days[dayOf()],
    trend = Object.keys(kept.days)
      .sort()
      .slice(-30)
      .map((d) => kept.days[d][0]);
  return (
    <section className="openings train">
      <div className="openings-head">
        <h1>Puzzles</h1>
        <div className="spacer" />
        <div className="level" title="Your puzzle rating">
          <Spark values={trend} />
          <small>Rating</small>
          <b>{kept.rating}</b>
        </div>
      </div>
      <div className="train-scroll">
        <div className="modes">
          <button
            className="mode lead"
            onClick={() => begin({ mode: "rated" })}
          >
            <Guide mood="happy" />
            <span>
              <b>Puzzles at your level</b>
              <small>
                {today
                  ? today[1] + " solved today"
                  : kept.played
                    ? kept.played + " played so far"
                    : "From easy to master level"}
              </small>
            </span>
            <i>
              Solve <Icon name="arrow" />
            </i>
          </button>
          <button
            className="mode"
            disabled={!due.length}
            onClick={() => begin({ mode: "mistakes" })}
          >
            <span className="mode-art slip">
              <Icon name="undo" size={26} />
            </span>
            <span>
              <b>Your mistakes</b>
              <small>
                {due.length
                  ? due.length +
                    (due.length === 1 ? " position" : " positions") +
                    " from your games"
                  : all.length
                    ? "All fixed for now"
                    : "Review a game to fill this"}
              </small>
            </span>
          </button>
          <button
            className="mode"
            disabled={!again.length}
            onClick={() => begin({ mode: "again" })}
          >
            <span className="mode-art again">
              <Icon name="flip" size={26} />
            </span>
            <span>
              <b>Try again</b>
              <small>
                {again.length
                  ? again.length +
                    (again.length === 1 ? " puzzle" : " puzzles") +
                    " you missed"
                  : Object.keys(kept.again).length
                    ? "Nothing due right now"
                    : "Missed puzzles come back here"}
              </small>
            </span>
          </button>
        </div>
        <div className="modes extra">
          {extras.map((x) => (
            <button
              key={x.mode}
              className="mode"
              disabled={x.mode === "tactic" && !reviews}
              onClick={() => begin({ mode: x.mode })}
            >
              <span className={"mode-art " + x.mode}>
                <Icon name={x.icon} size={26} />
              </span>
              <span>
                <b>{x.name}</b>
                {x.mode === "tactic" && !reviews && (
                  <small>Review a game first</small>
                )}
              </span>
            </button>
          ))}
        </div>
        {groups.map((g) => (
          <div key={g.title}>
            <h2>{g.title}</h2>
            <div className="theme-grid">
              {g.list.map((t) => {
                const s = score(kept, t.id),
                  level = themeRating(kept, t.id),
                  // Next to the rating in everything, not to the best ones.
                  off = level && level - kept.rating;
                return (
                  <button
                    key={t.id}
                    title={t.about}
                    onClick={() => begin({ mode: "theme", theme: t.id })}
                  >
                    <b>{t.name}</b>
                    {level ? (
                      <em
                        className={
                          off! <= -70 ? "low" : off! < 70 ? "mid" : "high"
                        }
                        title="Your rating in this theme"
                      >
                        {level}
                      </em>
                    ) : (
                      s !== undefined && (
                        <em
                          className={
                            s < 0.5 ? "low" : s < 0.75 ? "mid" : "high"
                          }
                          title="Share of these puzzles you solved"
                        >
                          {Math.round(s * 100)}%
                        </em>
                      )
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
function Session({
  run,
  kept,
  slips,
  again,
  skin,
  result,
  leave,
  swap,
  analyze,
  watch,
}: {
  run: Run;
  kept: Kept;
  slips: Slip[];
  again: Puzzle[];
  skin: Skin;
  result: (task: Task, clean: boolean) => Shown;
  leave: () => void;
  swap: (r: Run) => void;
  analyze: Props["analyze"];
  watch: Props["watch"];
}) {
  const online = run.mode === "rated" || run.mode === "theme",
    theme = run.mode === "theme" ? run.theme : "";
  // The list of a session stays as it was when the session began.
  const [queue, setQueue] = useState<Task[]>(() =>
    run.mode === "again" || run.mode === "missed"
      ? (run.mode === "missed" ? run.list : again).map((puzzle) => ({
          kind: "puzzle",
          puzzle,
          rated: false,
        }))
      : run.mode === "mistakes"
        ? slips.slice(0, 40).map((slip) => ({ kind: "slip", slip }))
        : [],
  );
  const [at, setAt] = useState(0),
    [problem, setProblem] = useState(false),
    [marks, mark] = useState<boolean[]>([]),
    [climb, setClimb] = useState([kept.rating]);
  const tally = {
    won: marks.filter(Boolean).length,
    lost: marks.filter((x) => !x).length,
  };
  const level = useRef(kept.rating),
    seen = useRef(new Set(kept.seen)),
    loading = useRef(false),
    alive = useRef(true);
  level.current = kept.rating;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function more() {
    if (loading.current || !online) return;
    loading.current = true;
    setProblem(false);
    let found = false;
    try {
      for (let tries = 0; tries < 3 && !found; tries++) {
        const list = (
          await puzzles(Math.round(level.current), theme, seen.current)
        ).filter((p) => !seen.current.has(p.id) && unfold(p));
        for (const p of list) seen.current.add(p.id);
        found = !!list.length;
        // The rating moves, so puzzles come a few at a time and the next
        // ones are asked for at the new level.
        if (found && alive.current)
          setQueue((q) => [
            ...q,
            ...list.map((puzzle) => ({
              kind: "puzzle" as const,
              puzzle,
              rated: true,
            })),
          ]);
      }
    } catch {}
    loading.current = false;
    if (!found && alive.current) setProblem(true);
  }
  useEffect(() => {
    if (online && queue.length - at <= 1) void more();
  }, [at, queue.length]);
  const task = queue[at],
    name =
      run.mode === "theme"
        ? themeOf(theme)?.name || "Puzzles"
        : run.mode === "missed"
          ? "Missed in the rush"
          : run.mode === "again"
            ? "Try again"
            : run.mode === "mistakes"
              ? "Your mistakes"
              : "Puzzles";
  if (!task)
    return (
      <section className="lesson loading">
        <Guide mood={online ? "calm" : "happy"} />
        <h2>
          {!online
            ? at
              ? "All done"
              : "Nothing to practice right now"
            : problem
              ? "No puzzles came through"
              : name}
        </h2>
        {!online ? (
          <>
            {!!at && (
              <p>
                {tally.won} of {at} right at the first try.
              </p>
            )}
            <div className="row">
              <button className="outline" onClick={leave}>
                Back
              </button>
              <button
                className="primary"
                onClick={() => swap({ mode: "rated" })}
              >
                Solve puzzles
              </button>
            </div>
          </>
        ) : problem ? (
          <>
            <p>Puzzles come from the internet. Check your connection.</p>
            <div className="row">
              <button className="outline" onClick={leave}>
                Back
              </button>
              {!!slips.length && (
                <button
                  className="outline"
                  onClick={() => swap({ mode: "mistakes" })}
                >
                  Practice my mistakes
                </button>
              )}
              <button className="primary" onClick={() => void more()}>
                Try again
              </button>
            </div>
          </>
        ) : (
          <p>Getting puzzles…</p>
        )}
      </section>
    );
  return (
    <Solve
      key={at}
      {...{ task, skin, marks, leave, analyze, watch, kept, climb }}
      rest={queue.length - at}
      slips={queue.flatMap((t) => (t.kind === "slip" ? [t.slip] : []))}
      title={task.kind === "slip" ? task.slip.title : name}
      finish={(clean) => {
        mark((m) => [...m, clean]);
        const shown = result(task, clean),
          { rating } = shown;
        if (rating) setClimb((c) => [...c, rating]);
        return shown;
      }}
      next={() => setAt(at + 1)}
    />
  );
}
const cheers = ["Solved!", "Exactly!", "Well spotted!", "That’s it!"];
function Solve({
  task,
  skin,
  title,
  marks,
  finish,
  next,
  leave,
  analyze,
  watch,
  kept,
  climb,
  rest,
  slips,
}: {
  task: Task;
  skin: Skin;
  title: string;
  /** How the exercises of this session went so far. */
  marks: boolean[];
  finish: (clean: boolean) => Shown;
  next: () => void;
  leave: () => void;
  analyze: Props["analyze"];
  watch: Props["watch"];
  kept: Kept;
  /** The rating when the session began and after each of its puzzles. */
  climb: number[];
  /** Exercises left in the session, with this one. */
  rest: number;
  /** All mistakes of the session, when it is about those. */
  slips: Slip[];
}) {
  const puzzle = task.kind === "puzzle" ? task.puzzle : undefined,
    slip = task.kind === "slip" ? task.slip : undefined;
  const line = useMemo(() => (puzzle ? unfold(puzzle) : undefined), [task]);
  const base = useMemo(
    () => (slip ? replay({ fen: slip.fen, moves: slip.moves }) : undefined),
    [task],
  );
  // The first position of a puzzle is the one before the other side's move.
  const [step, setStep] = useState(puzzle ? 0 : 1),
    [help, setHelp] = useState(0),
    [auto, setAuto] = useState(false),
    [said, say] = useState<{ good: boolean; text: string }>(),
    [busy, check] = useState(false),
    [end, setEnd] = useState<{ p: Chess; last: string }>(),
    [shown, show] = useState<Shown>(),
    [done, setDone] = useState(false),
    [told, tell] = useState(false),
    [turn, again] = useState(0),
    // Where the coach is in the solved puzzle, once asked to go through it.
    [tour, visit] = useState<number>();
  const clean = useRef(true),
    reported = useRef(false),
    alive = useRef(true),
    tries = useRef(0),
    // The result of this exercise joins the marks while it is still shown.
    before = useRef(marks.length).current;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const total = puzzle ? puzzle.moves.length : 2,
    white = line ? line.white : slip!.white,
    start = line ? line.history[Math.min(step, total)] : base!.p,
    stops = useMemo(() => (puzzle ? walk(puzzle) : []), [task]),
    stop = tour === undefined ? undefined : stops[tour],
    p = stop ? line!.history[stop.at] : end?.p || start,
    last = stop
      ? puzzle!.moves[stop.at - 1]
      : end?.last || (puzzle ? puzzle.moves[step - 1] : slip!.moves.at(-1)),
    mine = !done && !auto && (puzzle ? step % 2 === 1 && step < total : true),
    expected = puzzle ? puzzle.moves[step] : slip!.row.best.pv[0];
  const hint = useMemo(
    () =>
      mine && help
        ? ask(p, puzzle ? puzzle.moves.slice(step) : slip!.row.best.pv)
        : undefined,
    [mine, !!help, step, task],
  );
  function report(ok: boolean) {
    if (reported.current) return;
    reported.current = true;
    show(finish(ok));
  }
  function miss() {
    clean.current = false;
    // A repeat of the same exercise is only for practice.
    if (!turn) report(false);
  }
  function complete() {
    setDone(true);
    setHelp(0);
    if (!turn) report(clean.current);
  }
  // The other side answers by itself, and so does a solution being shown.
  useEffect(() => {
    if (!puzzle || done) return;
    const others = step % 2 === 0;
    if (!others && !auto) return;
    const t = setTimeout(
      () => {
        if (step + 1 >= total) complete();
        setStep(step + 1);
      },
      step === 0 ? 650 : others ? 480 : 850,
    );
    return () => clearTimeout(t);
  }, [step, auto, done, turn]);
  useEffect(() => {
    if (!done) return;
    const key = (e: KeyboardEvent) => {
      const back = e.key === "ArrowLeft",
        on = e.key === "ArrowRight";
      if (e.key !== "Enter" && !(stop && (back || on))) return;
      // Enter would also press whichever button still has the focus.
      e.preventDefault();
      if (back) visit(Math.max(0, tour! - 1));
      else if (stop && tour! + 1 < stops.length) visit(tour! + 1);
      else if (!on) next();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [done, tour]);
  const bestStory = useMemo(() => {
    if (!slip || !base) return "";
    const r = slip.row;
    return explain(
      base.p,
      {
        ...r,
        actual: r.best,
        a: r.b,
        loss: 0,
        label: "Best",
        threat: undefined,
        acceptance: undefined,
      },
      slip.last,
      undefined,
      undefined,
      base.p.turn,
    ).why;
  }, [task]);
  const gameStory = useMemo(
    () =>
      slip && base
        ? explain(
            base.p,
            slip.row,
            slip.last,
            undefined,
            undefined,
            base.p.turn,
          ).why
        : "",
    [task],
  );
  async function move(m: string) {
    if (!mine || busy) return;
    const san = write(start, [m])[0];
    if (puzzle && line) {
      if (right(start, expected, m)) {
        say(undefined);
        setHelp(0);
        if (m !== expected) {
          // Another mate than the one in the book is just as final.
          const q = start.clone();
          play(q, m);
          setEnd({ p: q, last: m });
          complete();
          sound("right");
        } else {
          if (step + 1 >= total) {
            complete();
            sound("right");
          }
          setStep(step + 1);
        }
        return;
      }
      miss();
      sound("wrong");
      say({ good: false, text: "Not " + san + "." });
      const n = ++tries.current;
      try {
        const w = await weigh(
          { fen: puzzle.fen, moves: puzzle.moves.slice(0, step) },
          start,
          m,
          line.sans[step - 1],
        );
        if (alive.current && n === tries.current)
          say({ good: false, text: "Not " + san + ". " + w.text });
      } catch {}
      return;
    }
    if (!slip || !base) return;
    const solved = (text: string) => {
      const q = base.p.clone();
      play(q, m);
      setEnd({ p: q, last: m });
      say({ good: true, text });
      complete();
      sound("right");
    };
    if (m === expected) return solved(bestStory);
    check(true);
    try {
      const w = await weigh(
        { fen: slip.fen, moves: slip.moves },
        base.p,
        m,
        slip.last,
      );
      if (!alive.current) return;
      if (w.loss <= 0.03)
        solved(
          san +
            " works just as well as " +
            write(base.p, [expected])[0] +
            ", the engine’s first choice.",
        );
      else {
        miss();
        sound("wrong");
        say({
          good: false,
          text:
            (san === slip.played
              ? "That is what you played in the game. "
              : "Not " + san + ". ") + w.text,
        });
      }
    } catch {
      if (!alive.current) return;
      miss();
      sound("wrong");
      say({ good: false, text: san + " is not the move." });
    } finally {
      if (alive.current) check(false);
    }
  }
  function reveal() {
    miss();
    tell(true);
    say(undefined);
    if (puzzle) {
      setHelp(0);
      setAuto(true);
      return;
    }
    const q = base!.p.clone();
    play(q, expected);
    setEnd({ p: q, last: expected });
    say({ good: true, text: bestStory });
    complete();
  }
  function restart() {
    clean.current = true;
    tries.current++;
    again(turn + 1);
    visit(undefined);
    tell(false);
    setStep(puzzle ? 0 : 1);
    setHelp(0);
    setAuto(false);
    setEnd(undefined);
    say(undefined);
    setDone(false);
  }
  const side = white ? "White" : "Black",
    solved = done && clean.current;
  return (
    <section className="lesson" data-task={puzzle?.id || slip?.id}>
      <div className="lesson-board">
        <Board
          grid={p.board}
          pos={p}
          theme={skin}
          flip={!white}
          last={last}
          move={mine && !busy ? move : undefined}
          marks={hint && help === 2 ? hint.marks : []}
          arrows={
            stop
              ? stop.arrow && [stop.arrow.move]
              : mine && help >= 3
                ? [expected]
                : []
          }
          tones={stop?.arrow && [stop.arrow.tone]}
        />
      </div>
      <aside className="lesson-panel solve">
        <div className="lesson-title">
          <button title="Back to the puzzles" onClick={leave}>
            <Icon name="back" />
          </button>
          <h2>{title}</h2>
          {task.kind === "puzzle" && task.rated && <InARow kept={kept} />}
        </div>
        {!!marks.length && <Marks list={marks} now={marks.length === before} />}
        <div className="lesson-body" aria-live="polite">
          <div className="say">
            <Guide
              mood={
                done
                  ? solved
                    ? "happy"
                    : "calm"
                  : said && !said.good
                    ? "oops"
                    : "calm"
              }
            />
            <div>
              <h3>
                {stop ? (
                  stop.name
                ) : done ? (
                  solved ? (
                    cheers[before % cheers.length]
                  ) : told ? (
                    puzzle ? (
                      "Here is how it goes"
                    ) : (
                      "Here is the move"
                    )
                  ) : (
                    "Got there in the end"
                  )
                ) : busy ? (
                  "Let me look at that…"
                ) : (
                  <>
                    <Piece k={white ? "K" : "k"} />
                    {side} to move
                  </>
                )}
              </h3>
              {!done && slip && !hint && (
                <p>
                  You played {slip.played} on move {base!.p.fullmoves}.
                </p>
              )}
              {hint && <p>{hint.text}</p>}
              {stop && <p>{stop.text}</p>}
            </div>
          </div>
          {said?.text && !stop && (
            <p className={"verdict " + (said.good ? "right" : "wrong")}>
              {said.text}
            </p>
          )}
          {done && slip && (
            <div className="said">
              <h3>In the game: {slip.played}</h3>
              <p>{gameStory}</p>
            </div>
          )}
          {puzzle && (
            // It is there from the start, so nothing jumps with the first move.
            <MoveLine
              first={line!.history[0]}
              count={stop ? stop.at : Math.min(step, total)}
              cell={(i) => <span>{line!.sans[i]}</span>}
            />
          )}
          {!(done && shown) && (
            <Standing
              {...{ kept, puzzle, slip, rest }}
              rated={task.kind === "puzzle" && task.rated}
            />
          )}
          {done && shown && (
            <div className="outcome">
              {shown.rating !== undefined && (
                <div>
                  <small>Your rating</small>
                  <b>
                    {shown.rating}
                    <em className={shown.delta! < 0 ? "down" : "up"}>
                      {shown.delta! < 0 ? "−" : "+"}
                      {Math.abs(shown.delta!)}
                    </em>
                  </b>
                </div>
              )}
              {puzzle && (
                <div>
                  <small>Puzzle</small>
                  <b>{puzzle.rating}</b>
                </div>
              )}
              {shown.when && (
                <div>
                  <small>Comes back</small>
                  <b>{shown.when}</b>
                </div>
              )}
            </div>
          )}
          {done && puzzle && !stop && <Ideas {...{ puzzle, kept }} />}
          <Beside
            {...{ kept, climb }}
            slips={slip && slips}
            over={
              done && slip
                ? { slip, best: write(base!.p, [expected])[0] }
                : undefined
            }
          />
        </div>
        <div className={"lesson-actions" + (done && puzzle ? " four" : "")}>
          {stop ? (
            <>
              <button
                className="primary"
                onClick={() =>
                  tour! + 1 < stops.length ? visit(tour! + 1) : next()
                }
              >
                {tour! + 1 < stops.length ? "Next step" : "Next puzzle"}{" "}
                <Icon name="arrow" />
              </button>
              <button
                className="outline"
                onClick={() => visit(tour ? tour - 1 : undefined)}
              >
                Back
              </button>
            </>
          ) : done ? (
            <>
              <button className="primary" onClick={next}>
                Next <Icon name="arrow" />
              </button>
              {!!stops.length && (
                <button className="outline" onClick={() => visit(0)}>
                  Explain
                </button>
              )}
              <button className="outline" onClick={restart}>
                Again
              </button>
              {slip ? (
                <button
                  className="outline"
                  onClick={() => watch(slip.study, slip.i)}
                >
                  Open game
                </button>
              ) : (
                <button
                  className="outline"
                  onClick={() => analyze(makeFen(line!.history[1].toSetup()))}
                >
                  Analyze
                </button>
              )}
            </>
          ) : (
            <>
              <button
                className="outline"
                disabled={!mine || busy || help >= 3}
                onClick={() => {
                  miss();
                  setHelp(help + 1);
                }}
              >
                {["Hint", "Show me", "Show move"][help] || "Show move"}
              </button>
              <button
                className="outline"
                disabled={!mine || busy}
                onClick={reveal}
              >
                Solution
              </button>
            </>
          )}
        </div>
      </aside>
    </section>
  );
}
