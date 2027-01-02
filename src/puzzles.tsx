// Puzzles: a session on the board, from puzzles at the student's level to the
// mistakes of their own games, and the way to every other exercise.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import type { Chess } from "chessops/chess";
import { Board } from "./board";
import type { Theme as Skin } from "./art";
import { Guide } from "./coach";
import { explain } from "./explain";
import { makeFen, play, replay, sans as write, type Root } from "./game";
import type { Puzzle } from "./online";
import { compare, quality, type Row } from "./review";
import { defaults, type Query } from "./shared";
import type { Study } from "./store";
import { grade, when } from "./training";
import { chosen, dueSlips, slips, type Slip } from "./mistakes";
import { faced, reminder } from "./day";
import {
  change,
  read,
  record,
  repeated,
  right,
  themeOf,
  unfold,
  waiting,
  type Kept,
} from "./tactics";
import { ask } from "./hints";
import { Hangs } from "./hang-room";
import { Say, Stage, useColors } from "./kit";
import { reviewed } from "./scan";
import { Tactics } from "./tactic-room";
import { walk } from "./walk";
import {
  clock,
  loadBook,
  note,
  played,
  ticking,
  type Target,
} from "./progress";
import {
  After,
  Against,
  Beside,
  Faults,
  Level,
  Numbers,
  Repeats,
  Still,
  Story,
  Themes,
  type Picture,
} from "./puzzle-side";
import { sound } from "./sound";
import { puzzles } from "./stash";
import { Rush } from "./rush-room";
import { Vision } from "./vision-room";
import { Guess } from "./guess-room";
import { Modes, type Ways } from "./modes";
import { MoveLine } from "./score";
import "./puzzles.css";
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
  /** The page with all themes, and the one that was trained last. */
  | { mode: "themes"; theme?: string }
  /** The puzzles a rush was lost on, once more and without a clock. */
  | { mode: "missed"; list: Puzzle[] };
type Task =
  | { kind: "puzzle"; puzzle: Puzzle; rated: boolean }
  | { kind: "slip"; slip: Slip };
/** What to tell the student once an exercise is over. */
type Shown = { delta?: number; rating?: number; when?: string };
/** Where a session goes back to. */
type Way = { name: string; go: () => void };
/** A step of today's training, solved on Home. */
type Day = {
  /** The steps of the day, in the place of everything beside the exercise. */
  rows: ReactNode;
  /** What the coach says before a puzzle. */
  words: string;
  /** How many are left of this step. */
  left: number;
  /** Something was solved, or was not. */
  changed: () => void;
  /** Goes on to the next step. */
  next: () => void;
};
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
  return {
    loss: judged.loss,
    // Praise for a move that is only second best would sound like a yes. In an
    // exercise the move is always the student's own.
    text:
      judged.loss <= defaults.cuts[1]
        ? "That’s not bad, but there is something better."
        : explain(p, row, last, undefined, undefined, p.turn).why,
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
  day?: Day;
};
export function Puzzles({
  skin,
  items,
  me,
  start,
  analyze,
  watch,
  day,
}: Props) {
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
  const [run, setRun] = useState<Run & { n: number }>(() => ({
    ...(start?.room !== "puzzles"
      ? { mode: "rated" }
      : "theme" in start
        ? { mode: "theme", theme: start.theme }
        : { mode: start.mode, only: start.only }),
    n: 0,
  }));
  // What was on the board last stays there until there is something else.
  const board = useRef<Picture>(undefined);
  const only = useMemo(
    () =>
      run.mode === "mistakes" && run.only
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
    const next = repeated(kept, p.id, clean),
      later = next.again[p.id];
    save(next);
    // The list of repeats has an end, so a puzzle may not be on it any more.
    return {
      when: later ? when(later.progress) : kept.again[p.id] && "Learned",
    };
  }
  const leave = () => begin({ mode: "rated" });
  const { mode } = run,
    ways: Ways = {
      at:
        mode === "rated"
          ? undefined
          : mode === "themes"
            ? "theme"
            : mode === "missed"
              ? "rush"
              : mode,
      notes: {
        mistakes: due.length
          ? due.length + " left"
          : all.length
            ? "All fixed for now"
            : "Review a game first",
        again: again.length
          ? again.length + " left"
          : Object.keys(kept.again).length
            ? "Nothing due right now"
            : "Nothing missed yet",
        tactic: reviews ? undefined : "Review a game first",
      },
      off: [
        ...(due.length ? [] : (["mistakes"] as const)),
        ...(again.length ? [] : (["again"] as const)),
        ...(reviews ? [] : (["tactic"] as const)),
      ],
      begin: (mode) =>
        begin(
          mode === "theme"
            ? { mode: "themes", theme: "theme" in run ? run.theme : undefined }
            : { mode },
        ),
    },
    modes = <Modes {...ways} />;
  if (run.mode === "rush")
    return (
      <Rush
        key={run.n}
        {...{ skin, leave, kept, modes }}
        keep={save}
        retry={(list) => begin({ mode: "missed", list })}
      />
    );
  if (run.mode === "vision") return <Vision key={run.n} {...{ skin, leave }} />;
  if (run.mode === "hangs")
    return <Hangs key={run.n} {...{ skin, items, me, leave, watch, modes }} />;
  if (run.mode === "tactic")
    return (
      <Tactics
        key={run.n}
        {...{ skin, items, me, leave, watch, kept, modes }}
        keep={save}
      />
    );
  if (run.mode === "guess") return <Guess {...{ skin, leave }} />;
  if (run.mode === "themes")
    return (
      <Themes
        {...{ kept, skin, leave }}
        at={run.theme}
        board={board.current}
        begin={(theme) => begin({ mode: "theme", theme })}
      />
    );
  return (
    <Session
      key={run.n}
      {...{ run, kept, skin, items, me, analyze, watch, ways, board, day }}
      result={(task, clean) => {
        const shown = result(task, clean);
        day?.changed();
        return shown;
      }}
      slips={only || due}
      again={again}
      back={
        day || mode === "rated"
          ? undefined
          : mode === "missed"
            ? { name: "Puzzle rush", go: () => begin({ mode: "rush" }) }
            : { name: "Puzzles", go: leave }
      }
      swap={begin}
    />
  );
}
function Session({
  run,
  kept,
  slips,
  again,
  skin,
  items,
  me,
  ways,
  board,
  result,
  back,
  swap,
  analyze,
  watch,
  day,
}: {
  run: Run;
  kept: Kept;
  slips: Slip[];
  again: Puzzle[];
  skin: Skin;
  items: Study[];
  me: string;
  ways: Ways;
  board: RefObject<Picture | undefined>;
  result: (task: Task, clean: boolean) => Shown;
  back?: Way;
  swap: (r: Run) => void;
  analyze: Props["analyze"];
  watch: Props["watch"];
  day?: Day;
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
    size = online ? Infinity : queue.length,
    name = themeOf(theme)?.name,
    left = queue.length - at,
    // What the row of this session says, unless it is about all there is.
    own =
      name ||
      (run.mode === "missed"
        ? left + " missed"
        : "only" in run && run.only && left + " left"),
    here: Ways =
      !task && !online
        ? { ...ways, at: undefined }
        : ways.at && own
          ? { ...ways, notes: { ...ways.notes, [ways.at]: own } }
          : ways;
  if (task)
    return (
      <Solve
        key={at}
        {...{ task, skin, items, me, marks, size, back, board, kept, climb }}
        {...{ analyze, watch, theme, day }}
        ways={here}
        slips={queue.flatMap((t) => (t.kind === "slip" ? [t.slip] : []))}
        finish={(clean) => {
          mark((m) => [...m, clean]);
          const shown = result(task, clean),
            { rating } = shown;
          if (rating) setClimb((c) => [...c, rating]);
          return shown;
        }}
        next={() => {
          if (day && day.left < 1) return day.next();
          // A review may have brought in more of them in the meantime.
          const ahead = queue
            .slice(at)
            .flatMap((t) => ("slip" in t ? [t.slip.id] : []));
          if (day && run.mode === "mistakes" && ahead.length < 2)
            setQueue([
              ...queue,
              ...slips
                .filter((s) => !ahead.includes(s.id))
                .map((slip) => ({ kind: "slip" as const, slip })),
            ]);
          setAt(at + 1);
        }}
        train={(theme) => swap({ mode: "theme", theme })}
      />
    );
  const waits = online && !problem,
    away = back && <button onClick={back.go}>{back.name}</button>;
  return (
    <Between
      {...{ skin, waits }}
      name={day ? "home puzzles" : "puzzles"}
      leave={back?.go}
      board={board.current}
      mood={online ? "calm" : "happy"}
      title={
        !online
          ? at
            ? "All done"
            : "Nothing to practice right now"
          : problem
            ? "No puzzles came through"
            : name || "Puzzles"
      }
      text={
        !online
          ? at
            ? `${marks.filter(Boolean).length} of ${at} right at the first try.`
            : ""
          : problem
            ? "Puzzles come from the internet. Check your connection."
            : "Getting puzzles…"
      }
      beside={
        day?.rows || (
          <Beside
            standing={<Level {...{ kept, climb }} />}
            title="Your puzzle rating"
            numbers={<Numbers {...{ kept, climb }} />}
            marks={marks}
            // An empty list still has its line of squares.
            at={size ? at : -1}
            size={size || Infinity}
          >
            <Modes {...here} />
          </Beside>
        )
      }
    >
      {waits ? (
        <>
          {away}
          <button disabled>Hint</button>
          <button disabled>Solution</button>
        </>
      ) : online ? (
        <>
          {away}
          {!!slips.length && !day && (
            <button onClick={() => swap({ mode: "mistakes" })}>
              Practice my mistakes
            </button>
          )}
          <button className="go" autoFocus onClick={() => void more()}>
            Load again
          </button>
        </>
      ) : (
        <>
          {run.mode === "missed" && away}
          <button
            className="go"
            autoFocus
            onClick={() => swap({ mode: "rated" })}
          >
            Solve puzzles
          </button>
        </>
      )}
    </Between>
  );
}
/** Before the first exercise and after the last one. */
function Between({
  name,
  skin,
  board,
  mood,
  title,
  text,
  waits,
  beside,
  leave,
  children,
}: {
  name: string;
  skin: Skin;
  board?: Picture;
  mood: "calm" | "happy";
  title: string;
  text: string;
  /** Puzzles are on their way, mostly for no more than a moment. */
  waits: boolean;
  beside: ReactNode;
  leave?: () => void;
  /** What to do. */
  children: ReactNode;
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".modal")) leave?.();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <Stage {...{ name }} field={<Still skin={skin} of={board} />}>
      <Say
        className={waits ? "waits" : ""}
        who={<Guide mood={mood} />}
        title={title}
      >
        {text}
      </Say>
      {beside}
      <div className="acts">{children}</div>
    </Stage>
  );
}
const cheers = ["Solved!", "Exactly!", "Well spotted!", "That’s it!"];
function Solve({
  task,
  skin,
  items,
  me,
  marks,
  size,
  finish,
  next,
  back,
  board,
  ways,
  theme,
  train,
  analyze,
  watch,
  kept,
  climb,
  slips,
  day,
}: {
  task: Task;
  skin: Skin;
  items: Study[];
  me: string;
  /** How the exercises of this session went so far. */
  marks: boolean[];
  /** Exercises in the session, which may have no end. */
  size: number;
  finish: (clean: boolean) => Shown;
  next: () => void;
  back?: Way;
  /** Gets what is on the board, for the time when nothing is. */
  board: RefObject<Picture | undefined>;
  ways: Ways;
  /** The theme of the session, if it has one. */
  theme: string;
  train: (theme: string) => void;
  analyze: Props["analyze"];
  watch: Props["watch"];
  kept: Kept;
  /** The rating when the session began and after each of its puzzles. */
  climb: number[];
  /** All mistakes of the session, when it is about those. */
  slips: Slip[];
  day?: Day;
}) {
  const puzzle = task.kind === "puzzle" ? task.puzzle : undefined,
    slip = task.kind === "slip" ? task.slip : undefined,
    rated = task.kind === "puzzle" && task.rated;
  const line = useMemo(() => (puzzle ? unfold(puzzle) : undefined), [task]);
  const base = useMemo(
    () => (slip ? replay({ fen: slip.fen, moves: slip.moves }) : undefined),
    [task],
  );
  const game = useMemo(() => items.find((x) => x.id === slip?.study), [task]),
    colors = useColors(game?.match?.bot);
  // The first position of a puzzle is the one before the other side's move.
  const [step, setStep] = useState(puzzle ? 0 : 1),
    [help, setHelp] = useState(0),
    [auto, setAuto] = useState(false),
    [said, say] = useState<{ good: boolean; text: string }>(),
    [busy, check] = useState(false),
    [end, setEnd] = useState<{ p: Chess; last: string; san: string }>(),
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
    // Goes up when an answer that is still on its way would come too late.
    asked = useRef(0),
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
  useEffect(() => {
    board.current = { grid: p.board, pos: p, last, flip: !white };
  });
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
  // The button that ended it is gone. Another one in its place takes no Enter.
  useEffect(() => {
    const at = document.activeElement;
    if (done && at instanceof HTMLButtonElement) at.blur();
  }, [done]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector(".modal, .promotion")) return;
      // A button that was reached with the keyboard keeps its Enter.
      if (e.key === "Enter" && (e.target as Element).closest?.("button"))
        return;
      const left = e.key === "ArrowLeft",
        on = e.key === "ArrowRight";
      if (e.key === "Escape") {
        if (stop) visit(undefined);
        else back?.go();
        return;
      }
      if (!done || (e.key !== "Enter" && !(stop && (left || on)))) return;
      e.preventDefault();
      if (left) visit(Math.max(0, tour! - 1));
      else if (stop && tour! + 1 < stops.length) visit(tour! + 1);
      else if (!on) next();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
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
  /** What was played, what came of it, and whether that happens often. */
  const memory = useMemo(
    () => (slip && base ? reminder(slip, base.p, played(items, me)) : ""),
    [task],
  );
  /** Puts a move on the board that is not the next one of the puzzle. */
  function put(from: Chess, m: string) {
    const q = from.clone(),
      san = play(q, m);
    setEnd({ p: q, last: m, san });
  }
  async function move(m: string) {
    if (!mine || busy) return;
    const san = write(start, [m])[0];
    if (puzzle && line) {
      if (right(start, expected, m)) {
        asked.current++;
        say(undefined);
        setHelp(0);
        if (m !== expected) {
          // Another mate than the one in the book is just as final.
          put(start, m);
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
      tries.current++;
      const n = ++asked.current;
      try {
        const w = await weigh(
          { fen: puzzle.fen, moves: puzzle.moves.slice(0, step) },
          start,
          m,
          line.sans[step - 1],
        );
        if (alive.current && n === asked.current)
          say({ good: false, text: "Not " + san + ". " + w.text });
      } catch {}
      return;
    }
    if (!slip || !base) return;
    const solved = (text: string) => {
      put(base.p, m);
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
    asked.current++;
    miss();
    tell(true);
    say(undefined);
    if (puzzle) {
      setHelp(0);
      setAuto(true);
      return;
    }
    put(base!.p, expected);
    say({ good: true, text: bestStory });
    complete();
  }
  function restart() {
    clean.current = true;
    tries.current++;
    asked.current++;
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
  const solved = done && clean.current,
    over = done ? shown : undefined,
    // The moves so far. Another mate than the one in the book is one of them.
    sans = !line
      ? []
      : stop
        ? line.sans.slice(0, stop.at)
        : [...line.sans.slice(0, step), ...(end ? [end.san] : [])],
    comes =
      over?.when &&
      (over.when === "Learned"
        ? over.when
        : "Comes back " + over.when[0].toLowerCase() + over.when.slice(1)),
    title = stop
      ? stop.name
      : done || auto
        ? solved
          ? cheers[before % cheers.length]
          : !told
            ? "Got there in the end"
            : puzzle
              ? "Here is how it goes"
              : "Here is the move"
        : busy
          ? "Let me look at that…"
          : (white ? "White" : "Black") + " to move";
  return (
    <Stage
      name={day ? "home puzzles" : "puzzles"}
      colors={colors}
      field={
        <div data-task={puzzle?.id || slip?.id}>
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
      }
    >
      <Say
        who={
          <Guide
            mood={
              solved
                ? "happy"
                : busy
                  ? "think"
                  : said && !said.good && !done
                    ? "oops"
                    : "calm"
            }
          />
        }
        title={title}
        news={[title, !!help, tries.current].join()}
      >
        <div className="told">
          {!!sans.length && (
            <MoveLine
              className="strip soft"
              first={line!.history[0]}
              count={sans.length}
              cell={(i) => <span>{sans[i]}</span>}
            />
          )}
          {!done && !hint && step < 2 && (memory || (day && !said)) && (
            <p>
              {memory ? (said ? faced(slip!, base!.p) : memory) : day!.words}
            </p>
          )}
          {hint && <p>{hint.text}</p>}
          {stop ? (
            <p>{stop.text}</p>
          ) : (
            said?.text && (
              <p className={"verdict " + (said.good ? "right" : "wrong")}>
                {said.text}
              </p>
            )
          )}
        </div>
      </Say>
      {day?.rows || (
        <Beside
          key={+done}
          {...{ marks, size }}
          at={before}
          title={
            rated
              ? "Your puzzle rating"
              : puzzle && "Learned after three clean repeats"
          }
          standing={
            slip ? (
              <Against {...{ slip, game, comes }} />
            ) : rated ? (
              <Level {...{ kept, climb }} delta={over?.delta} />
            ) : (
              <Repeats {...{ kept, comes }} puzzle={puzzle!} />
            )
          }
          numbers={
            slip ? <Faults list={slips} /> : <Numbers {...{ kept, climb }} />
          }
        >
          {!done ? (
            <Modes {...ways} />
          ) : slip ? (
            <Story
              {...{ slip }}
              best={write(base!.p, [expected])[0]}
              text={gameStory}
            />
          ) : (
            <After {...{ kept, rated, theme, train }} puzzle={puzzle!} />
          )}
        </Beside>
      )}
      <div className="acts">
        {stop ? (
          <>
            <button onClick={() => visit(tour ? tour - 1 : undefined)}>
              Back
            </button>
            <button
              className="go"
              onClick={() =>
                tour! + 1 < stops.length ? visit(tour! + 1) : next()
              }
            >
              {tour! + 1 < stops.length ? "Next step" : "Next puzzle"}
            </button>
          </>
        ) : (
          <>
            {back && <button onClick={back.go}>{back.name}</button>}
            {done ? (
              <>
                {!!stops.length && (
                  <button onClick={() => visit(0)}>Explain</button>
                )}
                <button onClick={restart}>Again</button>
                {slip ? (
                  <button onClick={() => watch(slip.study, slip.i)}>
                    Open game
                  </button>
                ) : (
                  <button
                    onClick={() => analyze(makeFen(line!.history[1].toSetup()))}
                  >
                    Analyze
                  </button>
                )}
                <button className="go" onClick={next}>
                  Next
                </button>
              </>
            ) : (
              <>
                <button
                  disabled={!mine || busy || help >= 3}
                  onClick={() => {
                    miss();
                    setHelp(help + 1);
                  }}
                >
                  {["Hint", "Show me", "Show move"][help] || "Show move"}
                </button>
                <button disabled={!mine || busy} onClick={reveal}>
                  Solution
                </button>
              </>
            )}
          </>
        )}
      </div>
    </Stage>
  );
}
