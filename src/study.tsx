// The review of a game: the board, the coach, and the moves. It is also where
// one plays on alone and lets the engine look at a position.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Icon, type Theme } from "./art";
import { Badge } from "./badge";
import { Board } from "./board";
import { Guide } from "./coach";
import { Before, Coach } from "./coach-panel";
import { Man } from "./figures";
import { finish } from "./finish";
import { Again, GameMenu } from "./game-menu";
import {
  INITIAL_FEN,
  mainTrace,
  makeFen,
  parseGames,
  pathAt,
  play,
  replay,
  sans,
  terminal,
  trace,
  type Root,
} from "./game";
import { clocksOf, controlOf } from "./games";
import { grows, moved, onOpening, reviewed, versions } from "./keeping";
import { Go, Meter, Rest, Row, Rows, Say, Stage, useColors } from "./kit";
import { bookNote, handOver } from "./lessons";
import { growth, remember } from "./memory";
import { ownRows } from "./mistakes";
import { balance } from "./moments";
import { timesOf } from "./pace";
import {
  dateOf,
  EngineDetails,
  nameOf,
  num,
  Said,
  Story,
  Tally,
  type Browse,
  type Playback,
} from "./panels";
import { note, played, termsFor } from "./progress";
import { recap } from "./recap";
import { readingTime, refute } from "./refute";
import {
  compare,
  ep,
  given,
  isKey,
  model,
  notable,
  opening,
  quality,
  type Report,
  type Row as Move,
} from "./review";
import { ScoreSheet, turn, MoveLine } from "./score";
import {
  along,
  display,
  presets,
  reason,
  type Config,
  type Query,
  type Search,
} from "./shared";
import { spoils, Taken } from "./spoils";
import { moments, pointer, steps } from "./steps";
import type { Env, Study } from "./store";
import { startOf, strands } from "./strands";
import { because, joined, plain, talk } from "./talk";
import { Timeline } from "./timeline";
import { catalog, courseOf, familyOf, named, spelled } from "./training";
import { moodOf, verdicts } from "./voice";
import { clockOf, Ideas, Ways } from "./ways";
import "./study.css";
/** The first moves most games begin with. */
const openers = ["e2e4", "d2d4", "g1f3", "c2c4", "g2g3", "b2b3"];
export const appearance = {
  page: "side" as "side" | "light" | "dark",
  rivals: true,
  graph: true,
  bar: true,
  badges: true,
  best: true,
  coach: true,
  delay: 1200,
  auto: false,
};
export type Options = typeof appearance;
/** Written notes. Clock times and arrows are commands for a viewer. */
const notes = (comments: string[] = []) =>
  comments.map((v) => v.replace(/\[%[^\]]*\]/g, "").trim()).filter(Boolean);
// A review counts for the day once, however often the game is opened.
const seenToday = new Set<string>();
function looked(id: string) {
  if (seenToday.has(id)) return;
  seenToday.add(id);
  note("reviews");
}
export function StudyView({
  library,
  editor,
  playFrom,
  train,
  save,
  s,
  items,
  patch,
  c,
  opt,
  theme,
  env,
  tell,
  start,
  watch,
  me,
  visit,
  front,
  more,
  next,
  modal,
}: {
  library: () => void;
  editor: (fen: string) => void;
  /** Takes a position to a bot, with the moves that led to it. */
  playFrom: (root: Root) => void;
  /** Practices the opening of the game. */
  train?: () => void;
  save: (what: "original" | "lines" | "review") => void;
  s: Study;
  items: Study[];
  patch: (v: Partial<Study>) => void;
  c: Config;
  opt: Options;
  theme: Theme;
  env: Env;
  tell: (s: string) => void;
  start?: number;
  /** Shows the move at `start` instead of asking for a better one. */
  watch?: boolean;
  /** The name the student plays under. */
  me: string;
  /** Opens another game after one of its half-moves. */
  visit: (id: string, ply: number) => void;
  /** Set while a review runs here, so the ones in the background wait. */
  front: { current: boolean };
  /** Other reviews that are ready and have not been looked at. */
  more: Study[];
  next: (s: Study) => void;
  modal: string;
}) {
  const g = useMemo(() => parseGames(s.pgn)[0], [s.pgn]),
    colors = useColors(s.match?.bot);
  const main = useMemo(() => mainTrace(g), [g]),
    length = main.nodes.length;
  // The opening by its name. Some games bring one with a code in front.
  const op = useMemo(
    () => spelled(opening(g, env.book).name.replace(/^[A-E]\d\d · /, "")),
    [g, env.book],
  );
  const [path, setPath] = useState(
      pathAt(
        start !== undefined
          ? start + 1
          : s.example
            ? Math.min(13, length)
            : length,
      ),
    ),
    [flip, setFlip] = useState((s.match?.side || s.own) === "Black");
  const [tab, setTab] = useState(
      start !== undefined ? "Coach" : length ? "Overview" : "Analysis",
    ),
    [filter, setFilter] = useState("All moves");
  const [stage, stageTo] = useState(""),
    [done, progress] = useState(0),
    [line, setLine] = useState<Playback>(),
    // The step of the coach at one move, and the moves of a guided review.
    [leaf, turnTo] = useState({ of: -1, n: 0 }),
    // A side picked in the summary, for as long as its moves are looked at.
    [only, setOnly] = useState<"White" | "Black">(),
    [retry, setRetry] = useState(start !== undefined && !watch),
    [feedback, say] = useState(""),
    [hint, setHint] = useState(""),
    // The move just tried and the answer to it, while the board shows them.
    [proof, prove] = useState<{ moves: string[]; step: number; ms: number }>();
  // Tries made before this practice stay out of it, or they give it away.
  const [tried, setTried] = useState(s.attempts.length);
  const [analysis, result] = useState<Search>(),
    [thinking, think] = useState(false),
    [auto, setAuto] = useState(false);
  const [undo, setUndo] = useState<{ path: number[]; was: Partial<Study> }[]>(
    [],
  );
  // A review that runs over a finished one is on show here, and takes its
  // place in the game when it is finished as well.
  const [draft, setDraft] = useState<Report>();
  const job = useRef(0),
    counter = useRef(0),
    active = useRef<HTMLButtonElement>(null);
  const ply = path.length,
    onMain = path.every((i) => !i),
    shown = draft || s.report,
    kept = versions(s, length),
    rows = shown?.rows || [],
    // In a game taken up from a position, what the two players did themselves.
    own = ownRows(s, rows),
    r = onMain ? rows[ply - 1] : undefined;
  const selected = trace(g, path),
    base = retry ? path.slice(0, -1) : line?.base || path,
    view = trace(g, base);
  const p = view.p.clone(),
    pre = main.history[ply - 1];
  if (line) for (const m of line.moves.slice(0, line.step)) play(p, m);
  if (proof) for (const m of proof.moves.slice(0, proof.step)) play(p, m);
  const last = proof
    ? proof.moves[proof.step - 1]
    : line?.step
      ? line.moves[line.step - 1]
      : view.root.moves.at(-1);
  const end = terminal(p, view.history);
  const spot = {
    fen: view.root.fen,
    moves: [...view.root.moves, ...(line?.moves.slice(0, line.step) || [])],
  };
  // Name the opening only on the move that reaches it.
  const names = useMemo(() => catalog(env.book), [env.book]);
  // The coach talks to the player whose game this is, when that is known.
  const mine = s.match?.side || s.own,
    you = mine ? (mine === "White" ? "white" : "black") : undefined,
    // The move shown is one from before the game was taken up.
    prior = !!r && !own.includes(r);
  const game = useMemo(
    () => ({
      line: main.nodes.map((n) => n.data.san),
      clocks: clocksOf(main.nodes),
      control: controlOf(g),
    }),
    [main],
  );
  const story = useMemo(() => {
    if (!r) return;
    const { line, clocks, control } = game;
    const title = (n: number) =>
      r.label === "Book"
        ? spelled(named(names, line.slice(0, n))?.name || "")
        : "";
    const before = clocks[ply - 3],
      left = clocks[ply - 1],
      student = prior ? undefined : you,
      last = r.label === "Book" && !!rows[ply] && rows[ply].label !== "Book",
      theirs = r.label === "Book" && student && named(names, line),
      course = theirs && student ? courseOf(theirs, student) : undefined;
    return talk({
      p: pre,
      r,
      prev: line[ply - 2],
      you: student,
      opening: title(ply) !== title(ply - 1) ? title(ply) : undefined,
      note:
        main.root.fen === INITIAL_FEN
          ? bookNote(line.slice(0, ply), student, course)
          : undefined,
      plan: last ? handOver(p, student, course) : undefined,
      rows,
      from: s.match?.from,
      history: main.history,
      clock:
        control && before !== undefined && left !== undefined
          ? {
              ...control,
              before,
              spent: Math.max(0, before + control.plus - left),
            }
          : undefined,
    });
  }, [r, names, you, prior, game, rows]);
  // While a review runs, the story is told anew only now and then.
  const seen = rows.filter(Boolean).length,
    saga = useMemo(
      () =>
        recap({
          rows,
          history: main.history,
          sans: game.line,
          you,
          from: s.match?.from,
          result: g.headers.get("Result"),
          opening: op && familyOf(op),
        }),
      [
        game,
        you,
        // It is told once more when every move has had its first look, and
        // when the review was paused.
        (shown?.complete || !stage) && shown,
        seen < length ? seen >> 4 : -1,
      ],
    );
  const reviewMode = tab !== "Analysis";
  // Earlier games of the student. The latest are enough to remember.
  const past = useMemo(
      () =>
        you && s.report?.complete
          ? played(
              items
                .filter((x) => x.id !== s.id && x.date <= s.date)
                .sort((a, b) => b.date - a.date)
                .slice(0, 40),
              me,
            )
          : [],
      [items.length, s.id, you, me, !!s.report?.complete],
    ),
    today = useMemo(
      () => ({
        id: s.id,
        date: s.date,
        white: you === "white",
        rows,
        fen: main.root.fen === INITIAL_FEN ? undefined : main.root.fen,
        from: s.match?.from,
      }),
      [s.id, you, rows, main],
    ),
    grown = useMemo(
      () => (past.length ? growth(past, today) : ""),
      [past, today],
    ),
    saying = useMemo(
      () =>
        grown
          ? { ...saga, parts: [...saga.parts, { weight: 2.5, text: grown }] }
          : saga,
      [saga, grown],
    ),
    memory = useMemo(
      () =>
        r && past.length && !prior
          ? remember(
              past,
              today,
              r,
              pre,
              /in this game\./.test(story?.tip || ""),
            )
          : undefined,
      [r, past, today, prior, story],
    ),
    plan = useMemo(
      () =>
        r && story
          ? steps(
              pre,
              r,
              story,
              rows,
              !you || r.white === (you === "white"),
              !!memory,
            )
          : [],
      [r, story, rows, memory, you],
    ),
    at = leaf.of === r?.i ? Math.min(leaf.n, plan.length - 1) : 0,
    // A line that is not a step of the coach takes his place.
    aside = line && !line.guided;
  // What the review found for this position, when it is on the main line.
  const stored = r ? along(r.actual) : !ply ? rows[0]?.best : undefined,
    storedWhite = r?.white ?? main.history[0].turn === "white";
  const data = tab === "Analysis" ? analysis?.lines[0] : stored;
  const white = tab === "Analysis" ? p.turn === "white" : storedWhite;
  // The bar and the number beside it. Until a new analysis has arrived they
  // show what the review knows of the position, or else stay where they
  // were, so the bar glides to its new place instead of dropping to the
  // middle first. A practice position shows nothing.
  const hidden = retry || (!!line && !line.score),
    coming = tab === "Analysis" && !analysis && !retry && !line && !end,
    known = hidden
      ? undefined
      : line?.score
        ? ([
            along(line.score[0], line.step + (line.score[2] || 0)),
            line.score[1],
          ] as const)
        : data
          ? ([data, white] as const)
          : tab === "Analysis" && stored
            ? ([stored, storedWhite] as const)
            : undefined;
  const gauge = useRef({ val: "", percent: 50 });
  if (known)
    gauge.current = {
      val: display(known[0], known[1]),
      percent: Math.max(
        3,
        Math.min(
          97,
          50 +
            (known[1] ? 1 : -1) *
              (known[0].mate
                ? Math.sign(known[0].mate) * 47
                : Math.tanh((known[0].cp || 0) / 400) * 47),
        ),
      ),
    };
  else if (!coming) gauge.current = { val: "", percent: 50 };
  // The last word on a mate is the result.
  if (end === "Checkmate" && !retry)
    gauge.current =
      p.turn === "white"
        ? { val: "0–1", percent: 0 }
        : { val: "1–0", percent: 100 };
  const { val, percent } = gauge.current;
  const busy = !!stage;
  /** What is open over the panel. */
  const [sheet, lay] = useState<"" | "menu" | "again" | "engine">("");
  async function run(with_: Config = c) {
    if (!length || busy) return;
    const c = with_;
    lay("");
    if (line) reset();
    setTab("Overview");
    everything();
    if (!onMain) go(pathAt(Math.min(ply, length)));
    const id = (job.current = Date.now()),
      report: Report = { rows: [], config: c, model, complete: false };
    front.current = true;
    stageTo("Starting");
    progress(0);
    tell("");
    let latest = 0;
    const off = window.desk.progress((key, row, stage, done) => {
      if (id !== key || job.current !== id) return;
      report.rows[row.i] = row;
      if (
        performance.now() - latest >= 80 ||
        row.i === 0 ||
        row.i === length - 1
      ) {
        latest = performance.now();
        stageTo(stage);
        progress(done);
        const part = { ...report, rows: report.rows.slice() },
          value = reviewed(s, part);
        if (value) patch(value);
        else setDraft(part);
      }
    });
    try {
      const finished = await window.desk.review(s.pgn, c, id);
      if (job.current === id) {
        patch(reviewed(s, { ...report, rows: finished, complete: true })!);
        looked(s.id);
      }
    } catch (e) {
      const value = report.rows.length ? reviewed(s, report) : undefined;
      if (job.current === id && value) patch(value);
      if (job.current === id && !String(e).includes("Canceled"))
        tell(reason(e));
    } finally {
      off();
      stageTo("");
      setDraft(undefined);
      if (job.current === id || !job.current) front.current = false;
    }
  }
  // Opening a game is looking at its review, also when it gets ready here.
  useEffect(() => {
    if (s.fresh) patch({ fresh: false });
    if (s.report?.complete && !s.example) looked(s.id);
  }, [s.fresh, s.report?.complete]);
  useEffect(() => {
    const first = onOpening(s, c);
    if (first) run(first);
    return () => {
      job.current = 0;
      counter.current++;
      front.current = false;
      void window.desk.cancel();
    };
  }, []);
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest" });
  }, [path, tab, filter, retry, line?.step, leaf]);
  useEffect(() => {
    const n = ++counter.current;
    result(undefined);
    think(false);
    if (tab !== "Analysis" || retry || line || end) return;
    const engine = c.mode === "hybrid" ? "lc" : c.mode;
    think(true);
    const timer = setTimeout(
      () =>
        // Show a first answer quickly, then replace it with the full search.
        presets[c.preset][engine]
          .reduce(
            (before, budget, at) =>
              before.then(async () => {
                // A search runs to its end, so the long one waits until the
                // position stays on the board.
                if (at) await new Promise((ok) => setTimeout(ok, 600));
                if (n !== counter.current) return;
                const x = await window.desk.search(
                  { engine, root: selected.root, pv: c.pv, budget },
                  c,
                );
                if (n === counter.current) result(x);
              }),
            Promise.resolve(),
          )
          .catch((e) => {
            if (n === counter.current) tell(reason(e));
          })
          .finally(() => {
            if (n === counter.current) think(false);
          }),
      160,
    );
    return () => clearTimeout(timer);
  }, [path, tab, c, env.paths, line?.title, retry]);
  function reset() {
    // Only a try in practice is dropped. The look at this position goes on.
    if (retry) counter.current++;
    setRetry(false);
    prove(undefined);
    setHint("");
    say("");
    setLine(undefined);
    turnTo({ of: -1, n: 0 });
    setAuto(false);
  }
  /** The moments of the whole game again, after those with one label. */
  function everything() {
    setFilter("All moves");
    setOnly(undefined);
  }
  /** Back to both players in numbers, wherever one is. */
  function overview() {
    reset();
    everything();
    setTab(length ? "Overview" : "Analysis");
    if (!onMain) setPath(pathAt(Math.min(ply, length)));
  }
  function go(to: number[], keepAuto = false) {
    reset();
    if (to !== path) {
      // What the engine said belongs to the position before.
      counter.current++;
      result(undefined);
    }
    setPath(to);
    if (keepAuto) setAuto(true);
  }
  function jump(n: number) {
    go(pathAt(Math.max(0, Math.min(n, length))));
    if (reviewMode) setTab("Coach");
  }
  function nav(d: number) {
    if (line && aside) {
      const step = Math.max(0, Math.min(line.moves.length, line.step + d));
      setLine({ ...line, step, auto: false });
      return;
    }
    if (d < 0) go(path.slice(0, -1));
    else if (selected.tree.children[0]) go([...path, 0]);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        modal ||
        document.querySelector(".modal") ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(
          (e.target as HTMLElement).tagName,
        )
      )
        return;
      if (e.key === "ArrowLeft") nav(-1);
      else if (e.key === "ArrowRight") nav(1);
      else if (featured && plan.length && e.key === "ArrowDown")
        shows(Math.min(plan.length - 1, at + 1));
      else if (featured && plan.length && e.key === "ArrowUp")
        shows(Math.max(0, at - 1));
      else if (e.key === "Home") jump(0);
      else if (e.key === "End") jump(length);
      else if (e.key === "Escape") reset();
      else if (e.key === "f") setFlip(!flip);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    if (!(line?.auto || auto)) return;
    const t = setTimeout(() => {
      if (line) {
        const end = line.stop ?? line.moves.length;
        setLine({
          ...line,
          step: Math.min(end, line.step + 1),
          auto: line.step + 1 < end,
        });
      } else if (selected.tree.children[0]) go([...path, 0], true);
      else setAuto(false);
    }, opt.delay);
    return () => clearTimeout(t);
  }, [line, auto, path, opt.delay]);
  // A wrong try stays on the board for a moment, then comes the answer to it,
  // and then the position is back for the next one.
  useEffect(() => {
    if (!proof) return;
    const more = proof.step < proof.moves.length,
      t = setTimeout(
        () => prove(more ? { ...proof, step: proof.step + 1 } : undefined),
        more ? 750 : proof.ms,
      );
    return () => clearTimeout(t);
  }, [proof]);
  /** Goes to a step of the coach. The board plays up to its position. */
  function shows(n: number) {
    const x = plan[n];
    if (!r || !x) return;
    setAuto(false);
    turnTo({ of: r.i, n });
    if (!x.show) {
      setLine(undefined);
      return;
    }
    const { moves, from, to } = x.show,
      runs = opt.auto && from < to;
    setLine({
      title: x.name,
      base: path.slice(0, ply - 1),
      moves,
      step: runs ? from : to,
      stop: to,
      auto: runs,
      guided: true,
      score: scoreOf(moves),
    });
  }
  /** The evaluation of the line the board shows. */
  const scoreOf = (moves: string[]): Playback["score"] =>
    r &&
    (r.threat && moves.slice(1).join() === r.threat.pv.join()
      ? // A trap has a value of its own, one move later and for the other side.
        [r.threat, !r.white, -1]
      : [moves[0] === r.actual.pv[0] ? r.actual : r.best, r.white]);
  /** A move the coach names, shown on the board while he goes on. */
  const point: typeof browse = (_title, moves, _offset, step = 1) => {
    setAuto(false);
    setLine({
      title: plan[at].name,
      base: path.slice(0, ply - 1),
      moves,
      step,
      stop: step,
      auto: false,
      guided: true,
      score: scoreOf(moves),
    });
  };
  /** Goes to a move with the coach beside it. */
  function look(i: number) {
    go(pathAt(i + 1));
    setTab("Coach");
  }
  /** On to the next moment, and to the summary last. */
  function then() {
    const x = series.find((x) => x.i >= ply);
    if (x) look(x.i);
    else overview();
  }
  /** On to the next step of the coach, and then to the next moment. */
  const onward = () => (at + 1 < plan.length ? shows(at + 1) : then());
  function browse(title: string, moves: string[], offset = 0, step = 1) {
    setAuto(false);
    // The evaluation of the line itself, when it is one the engine gave.
    const ideas =
        tab === "Analysis" ? (analysis?.lines ?? line?.ideas) : undefined,
      // The reply is the rest of the line that was played.
      scored = [
        r?.best,
        r && joined({ r, rows }).actual,
        r?.actual,
        r?.second,
      ].find((l) => l?.pv.join().endsWith(moves.join())),
      threat = r?.threat?.pv === moves && r.threat,
      idea = ideas?.find((l) => l.pv === moves);
    setLine({
      title,
      moves,
      score: threat
        ? [threat, !r!.white]
        : scored
          ? [scored, r!.white, scored.pv.length - moves.length]
          : idea && [idea, view.p.turn === "white"],
      ideas,
      base: tab === "Analysis" ? path : path.slice(0, ply - 1 + offset),
      step,
      auto: opt.auto && step < moves.length,
    });
  }
  function begin() {
    reset();
    setTried(s.attempts.length);
    setRetry(true);
  }
  async function move(m: string) {
    if (retry && r) {
      const n = ++counter.current;
      say("Checking…");
      try {
        const cfg = shown!.config;
        const ask = (x: Query) => window.desk.search(x, cfg);
        // The review has searched its own lines already. Any other move needs
        // two searches, which run side by side.
        const judged =
          r.refined && [r.best, r.second, r.actual].find((l) => l?.pv[0] === m);
        let q: Pick<Move, "best" | "actual" | "a" | "b" | "loss">;
        if (judged) {
          const a = ep(judged, r.engine);
          q = {
            best: r.best,
            actual: judged,
            a,
            b: r.b,
            loss: Math.max(0, r.b - a),
          };
        } else {
          const { root } = view,
            { engine, budget } = r;
          const own = ask({
            root,
            engine,
            budget,
            pv: 1,
            only: m,
            continuation: true,
          });
          own.catch(() => {});
          q = await compare(root, m, engine, budget, (x) =>
            x.only ? own : ask(x),
          );
        }
        if (n !== counter.current) return;
        const had = q.best.mate ?? 0,
          gets = q.actual.mate ?? 0,
          // Letting a short mate go is a Miss, however far ahead one stays.
          slow = had > 0 && had <= 2 && gets === 0,
          ok = q.loss <= 0.02 && !slow && !(had > 0 && gets < 0);
        const told = talk({
          p: view.p,
          r: {
            ...r,
            ...q,
            label: quality(q.loss, cfg.cuts),
            threat: undefined,
            acceptance: undefined,
          },
          prev: main.nodes[ply - 2]?.data.san,
          you: view.p.turn,
          mode: "short",
        });
        if (ok || slow)
          say(
            ok
              ? "Strong choice! " + plain(told.why)
              : "Try again. There’s a mate here.",
          );
        else {
          const { moves, text } = refute(view.p, q, told.why);
          say("Try again. " + text);
          setHint("");
          prove({ moves, step: 1, ms: readingTime(text) });
        }
        patch({ attempts: [...s.attempts, { i: r.i, move: m, ok }] });
      } catch (e) {
        say(reason(e));
      }
      return;
    }
    if (line || end) return;
    if (busy && grows(s, g, path)) {
      tell("Pause the review before extending the main line.");
      return;
    }
    const to = moved(s, g, path, m);
    if (to.value) {
      setUndo([...undo, { path, was: to.was! }]);
      patch(to.value);
      setTab("Analysis");
    }
    go(to.path);
  }
  // The moments of the student, or of both when nobody knows who that is.
  const filtered = own.filter(
      (x) =>
        x && x.label === filter && (!only || x.white === (only === "White")),
    ),
    series =
      filter === "All moves"
        ? moments(
            own.filter((x) => x && (!you || x.white === (you === "white"))),
          )
        : filtered;
  const clock = (w: boolean) =>
    view.nodes
      .map((n, i) =>
        view.history[i].turn === (w ? "white" : "black")
          ? n.data.comments?.join(" ").match(/\[%clk\s+([\d.:]+)\]/)?.[1]
          : null,
      )
      .filter(Boolean)
      .at(-1);
  /** A clock as a player reads it: "5:08", with tenths only at the very end. */
  const face = (clk: string) => {
    const [sec = "0", min = "0", hours = "0"] = clk.split(":").reverse(),
      whole = Math.floor(+sec),
      tenths =
        !+hours && !+min && whole < 20 ? sec.match(/\.\d/)?.[0] || "" : "";
    return (
      (+hours ? +hours + ":" + min.padStart(2, "0") : String(+min)) +
      ":" +
      String(whole).padStart(2, "0") +
      tenths
    );
  };
  /** A player over the moves of their color. */
  function player(w: boolean) {
    const time = clock(w),
      { taken, lead } = spoils(p, w, main.history[0], true);
    return (
      <span data-turn={((p.turn === "white") === w && !end) || undefined}>
        <b>{w === (you === "white") && you ? "You" : nameOf(g, w)}</b>
        {!retry && <Taken list={taken} />}
        {lead > 0 && !retry && <i>+{lead}</i>}
        {time && <time>{face(time)}</time>}
      </span>
    );
  }
  const times = useMemo(
      () => timesOf(game.clocks, game.control, rows),
      [game, shown?.rows],
    ),
    lines = useMemo(() => strands(g), [g]),
    spotKey = path.join();
  /** The lines beside a move. In practice they could give the answer away. */
  const linesAt = (i: number) =>
    !retry &&
    lines.get(i)?.map((s) => (
      <div
        key={s.moves[0].path.join()}
        className="beside"
        style={{ "--in": Math.min(3, s.depth) } as CSSProperties}
      >
        <MoveLine
          first={startOf(main.history[0], s.from)}
          count={s.moves.length}
          cell={(n) => {
            const { san, path: to } = s.moves[n],
              on = to.join() === spotKey;
            return (
              <button
                aria-current={on ? "step" : undefined}
                ref={on ? active : undefined}
                onClick={() => go(to)}
              >
                {san}
              </button>
            );
          }}
        />
      </div>
    ));
  const moveAt = (i: number) => {
    const n = main.nodes[i],
      // Also at the last move of a game that a line goes on from.
      on =
        ply === i + 1 &&
        path.slice(0, -1).every((x) => !x) &&
        selected.nodes[i].data.san === n.data.san,
      played = i >= (s.match?.from ?? 0),
      row = played ? rows[i] : undefined,
      sought = filter !== "All moves" && !!row && filtered.includes(row);
    // Ordinary good moves stay plain, so the important ones stand out.
    const marked =
      row &&
      (notable.includes(row.label) ||
        sought ||
        (row.label === "Book" && rows[i + 1] && rows[i + 1].label !== "Book"));
    return (
      <button
        className="move"
        data-given={!played || undefined}
        data-dim={(filter !== "All moves" && !sought) || undefined}
        aria-current={on ? "step" : undefined}
        ref={on ? active : undefined}
        onClick={() => jump(i + 1)}
      >
        {n.data.san}
        {n.data.nags?.map(
          (n) => ["", "!", "?", "!!", "??", "!?", "?!"][n] || "$" + n,
        )}
        {notes(n.data.comments).length ? " ·" : ""}
        {marked && <Badge name={row!.label} />}
        {times[i] && <time data-pace={times[i].kind}>{times[i].text}</time>}
      </button>
    );
  };
  const engine = analysis?.info || rows[0]?.info;
  const pv = line ? sans(view.p, line.moves) : [];
  // What the coach said stays in sight while a line of the review plays.
  const better = aside && line.title === "Best line" && story?.better,
    told = line && aside && r && story && reviewMode ? story : undefined,
    full = r && joined({ r, rows });
  const featured =
      reviewMode && !retry && !aside && tab === "Coach" ? r : undefined,
    here = featured && plan[at],
    pointed = here && pointer(here, featured, line);
  // Below the moves runs the course of the game: the evaluation, or the
  // material as long as there is no review.
  const spoken = main.nodes.map(
      (n, i) => num(main.history[i]) + " " + n.data.san,
    ),
    points = useMemo(() => balance(main.history), [main]),
    // A branch stands where it leaves the game. One that begins with the move
    // of the game leaves it after that.
    fork = path.findIndex((i) => i),
    place = onMain
      ? view.nodes.length
      : fork + +(selected.nodes[fork].data.san === main.nodes[fork]?.data.san);
  // Three of the moments are in sight: the one on the board and its neighbors.
  const now = series.findIndex((x) => x.i === ply - 1),
    later = series.findIndex((x) => x.i >= ply),
    middle = now >= 0 ? now : later < 0 ? series.length : later,
    from =
      tab === "Overview"
        ? 0
        : Math.max(0, Math.min(series.length - 3, middle - 1));
  const solved = feedback.startsWith("Strong"),
    tries = r
      ? s.attempts
          .slice(tried)
          .filter((x) => x.i === r.i)
          .reverse()
      : [];
  const top = !!length && (
    <div className="seg moments" role="group" aria-label="Review">
      <button
        aria-current={(tab === "Overview" && !aside) || undefined}
        onClick={overview}
      >
        {rows.length ? "Summary" : "Game"}
      </button>
      {series.slice(from, from + 3).map((x) => (
        <button
          key={x.i}
          title={`${spoken[x.i]}, ${x.label}, ${series.indexOf(x) + 1} of ${series.length}`}
          aria-current={
            (tab === "Coach" && onMain && x.i === ply - 1) || undefined
          }
          onClick={() => look(x.i)}
        >
          <Badge name={x.label} />
          <span>
            <i>{num(main.history[x.i])} </i>
            {main.nodes[x.i].data.san}
          </span>
        </button>
      ))}
      <button
        aria-current={tab === "Analysis" || undefined}
        onClick={() => {
          if (line || retry) reset();
          setTab("Analysis");
        }}
      >
        Analysis
      </button>
    </div>
  );
  const moves = !!length && (
    <>
      <div className="turn names">
        <small />
        {player(true)}
        {player(false)}
      </div>
      <Rest unit={turn} label="Moves">
        <ScoreSheet
          first={main.history[0]}
          count={length}
          cell={moveAt}
          below={linesAt}
        />
      </Rest>
    </>
  );
  const course = opt.graph && !!length && (
    <Timeline
      // Practice shows no more than what is on the board already.
      rows={retry ? [] : rows}
      keys={
        retry
          ? []
          : filter === "All moves"
            ? own.filter((x) => x && isKey(x))
            : filtered
      }
      balance={retry ? points.slice(0, place + 1) : points}
      names={spoken}
      cursor={place}
      jump={retry ? undefined : jump}
    />
  );
  /** A button that is only a sign. Its title says what it does. */
  const sign = (
    title: string,
    icon: Parameters<typeof Icon>[0]["name"],
    press: () => void,
    off = false,
  ) => (
    <button
      className="icon"
      title={title}
      // In practice only the board can be turned.
      disabled={off || (retry && icon !== "flip")}
      onClick={press}
    >
      <Icon name={icon} />
    </button>
  );
  const resume =
    !length || s.report?.complete
      ? undefined
      : rows.length
        ? "Resume review"
        : "Start review";
  /** Goes on with the game from here against an opponent of the app. */
  const onwards = () =>
    // A line can also end in a third repetition.
    terminal(p, replay(spot).history)
      ? tell("This position is already a draw.")
      : playFrom(spot);
  // In the analysis it is the thing to do next already.
  const plays = tab === "Analysis" && !line && onMain && !resume && !busy;
  const steer = (
    <div className="transport">
      {sign("Flip board (F)", "flip", () => setFlip(!flip))}
      {!!undo.length &&
        sign(
          "Undo my move",
          "undo",
          () => {
            const last = undo.at(-1)!;
            patch(last.was);
            setUndo(undo.slice(0, -1));
            go(last.path);
          },
          busy,
        )}
      {sign("Start", "first", () =>
        line && aside ? setLine({ ...line, step: 0, auto: false }) : jump(0),
      )}
      {sign("Previous move", "back", () => nav(-1))}
      {sign("Autoplay", (aside && line.auto) || auto ? "pause" : "play", () =>
        line && aside
          ? setLine({
              ...line,
              auto: !line.auto,
              step: line.step === line.moves.length ? 0 : line.step,
            })
          : go(path, !auto),
      )}
      {sign("Next move", "next", () => nav(1))}
      {sign("End", "last", () =>
        line && aside
          ? setLine({ ...line, step: line.moves.length, auto: false })
          : jump(length),
      )}
      {!plays && (
        <button
          title="Play from here"
          disabled={!!end || retry}
          onClick={onwards}
        >
          Play on
        </button>
      )}
      {sign("Game details", "more", () => lay("menu"))}
    </div>
  );
  /** Notes that came with the game. */
  const source = notes(
    ply
      ? [
          ...(selected.nodes.at(-1)?.data.startingComments || []),
          ...(selected.nodes.at(-1)?.data.comments || []),
        ]
      : g.comments,
  ).map((v, i) => (
    <p className="soft" key={i}>
      {v}
    </p>
  ));
  /** The place of the next thing to do fills up while a review runs. */
  const running = (
    <div className="acts">
      <button onClick={() => window.desk.cancel()}>Pause</button>
      <span
        className="filling"
        role="progressbar"
        aria-label="Review"
        aria-valuenow={Math.round(done * 100)}
        style={{ "--done": done * 100 + "%" } as CSSProperties}
      >
        {stage}
      </span>
    </div>
  );
  const back = !onMain && (
    <Go press={() => jump(Math.min(ply, length))}>Back to the game</Go>
  );
  const panel =
    retry && r ? (
      <>
        {top}
        <Say
          who={
            <Guide
              mood={
                solved ? "wow" : feedback.startsWith("Try") ? "oops" : "calm"
              }
            />
          }
          title="Find a stronger move"
          least={4}
          news={feedback}
          foot={
            tries.length > 0 && (
              <div className="tries">
                {tries.map((x, i) => (
                  <span key={i} className={x.ok ? "good" : "bad"}>
                    <Icon name={x.ok ? "check" : "close"} />
                    {sans(view.p, [x.move])[0]}
                  </span>
                ))}
              </div>
            )
          }
        >
          {feedback ||
            (r.white === (you !== "black") || !you ? "You" : "They") +
              " played " +
              spoken[r.i] +
              " here."}
        </Say>
        {moves}
        {course}
        {steer}
        <div className="acts">
          <button
            onClick={() => {
              prove(undefined);
              setHint(r.best.pv[0].slice(0, 2));
            }}
          >
            Hint
          </button>
          <button
            onClick={() => {
              prove(undefined);
              setHint(r.best.pv[0]);
              say("The best move is " + sans(view.p, r.best.pv)[0] + ".");
            }}
          >
            Solution
          </button>
          {solved ? (
            <Go press={() => then()}>Next</Go>
          ) : (
            <button
              onClick={() => {
                reset();
                setTab("Coach");
              }}
            >
              Back
            </button>
          )}
        </div>
      </>
    ) : line && aside ? (
      <>
        {line.ideas ? (
          <Ideas
            p={view.p}
            lines={line.ideas}
            white={view.p.turn === "white"}
            playing={line.moves}
            browse={browse}
          />
        ) : (
          full && <Ways r={full} p={pre} playing={line} browse={browse} />
        )}
        <Say
          who={<Guide mood={better ? "happy" : r ? moodOf(r.label) : "calm"} />}
          title={
            better
              ? sans(pre, r!.best.pv)[0] + " was stronger"
              : told
                ? main.nodes[r!.i].data.san + " " + verdicts[r!.label]
                : line.title
          }
          score={val}
        >
          {told && (
            <p>
              <Said
                text={better ? because(better) : told.why}
                r={full!}
                browse={browse}
                playing={line}
              />
            </p>
          )}
        </Say>
        <Rest unit={turn} label="Line">
          <ScoreSheet
            first={view.p}
            count={pv.length}
            cell={(i) => (
              <button
                aria-current={i + 1 === line.step ? "step" : undefined}
                ref={i + 1 === line.step ? active : undefined}
                onClick={() => setLine({ ...line, step: i + 1, auto: false })}
              >
                {pv[i]}
              </button>
            )}
          />
        </Rest>
        {course}
        {steer}
        <div className="acts">
          {told ? (
            <>
              <button onClick={reset}>Back</button>
              <Go press={then}>Next</Go>
            </>
          ) : (
            <Go press={reset}>Back</Go>
          )}
        </div>
      </>
    ) : tab === "Analysis" ? (
      <>
        {top}
        <Say
          who={<Man k={(p.turn === "white" ? "w" : "b") + "K"} />}
          title={
            end
              ? end
              : (p.turn === "white" ? "White" : "Black") +
                (p.isCheck() ? " is in check" : " to move")
          }
          score={end ? { "0–1": "0–1", "1–0": "1–0" }[val] || "½–½" : val}
        >
          {op && <p>{op}</p>}
          <p className="soft">
            {engine?.name || "Stockfish"}
            {analysis && ", depth " + analysis.lines[0].depth}
            {thinking && "…"}
          </p>
          {source}
        </Say>
        {!end && (
          <Ideas
            {...{ p, white, browse }}
            lines={analysis?.lines}
            count={c.pv}
          />
        )}
        {moves || (
          <Rest label="First moves">
            {makeFen(p.toSetup()) === INITIAL_FEN &&
              openers.map((m) => {
                const list = sans(p, [m]);
                return (
                  <Row
                    key={m}
                    lead="1."
                    note={spelled(named(names, list)?.name || "")}
                    press={() => void move(m)}
                  >
                    {list[0]}
                  </Row>
                );
              })}
          </Rest>
        )}
        {/* Five lines leave no room for both. */}
        {c.pv < 5 && course}
        {steer}
        {busy ? (
          running
        ) : (
          <div className="acts">
            {back ? (
              back
            ) : resume ? (
              <Go press={() => run()}>{resume}</Go>
            ) : (
              <>
                {r ? (
                  <button onClick={() => setTab("Coach")}>Coach</button>
                ) : (
                  <button onClick={() => editor(makeFen(p.toSetup()))}>
                    Set up
                  </button>
                )}
                <Go disabled={!!end} press={onwards}>
                  Play on
                </Go>
              </>
            )}
          </div>
        )}
      </>
    ) : !rows.length ? (
      <>
        {top}
        <Say
          title={busy ? "Let me play through it" : "Shall we look at this one?"}
        >
          <p>
            {busy
              ? "I start with a quick look at every move, then I go deeper."
              : [
                  op && familyOf(op),
                  Math.ceil(length / 2) + (length > 2 ? " moves" : " move"),
                ]
                  .filter(Boolean)
                  .join(", ") + ". I will show you where it turned."}
          </p>
          {source}
        </Say>
        {moves}
        {course}
        {steer}
        {busy ? (
          running
        ) : (
          <div className="acts">
            {back ? (
              <>
                <button onClick={() => run()}>Start review</button>
                {back}
              </>
            ) : (
              <Go press={() => run()}>Start review</Go>
            )}
          </div>
        )}
      </>
    ) : tab === "Overview" ? (
      <>
        {top}
        <Story
          recap={saying}
          end={finish(g, main.p, you)}
          open={(x) => look(x.i)}
        />
        <Tally
          g={g}
          rows={own}
          you={you}
          about={[dateOf(g, s).replace(/, \d{4}$/, ""), clockOf(g)]
            .filter(Boolean)
            .join(", ")}
          details={() => lay("menu")}
          complete={!!shown?.complete}
          theirs={s.source?.accuracy}
          terms={() => termsFor(s)}
          choose={(label, side) => {
            setFilter(label);
            setOnly(side);
            const found = own.find(
              (x) =>
                x?.label === label && (!side || x.white === (side === "White")),
            );
            if (found) look(found.i);
          }}
          claim={
            // A bot game and an account say it themselves.
            s.match || s.source
              ? undefined
              : (side) => {
                  // The same name once more takes it back.
                  const own = side === s.own ? undefined : side;
                  patch({ own });
                  setFlip(own === "Black");
                }
          }
        />
        {busy ? (
          running
        ) : (
          <div className="acts">
            <button onClick={library}>Games</button>
            {!!more.length && (
              <button
                title="Open the next review you have not looked at"
                onClick={() => next(more[0])}
              >
                Next new ({more.length})
              </button>
            )}
            {s.report?.complete ? (
              <Go press={() => look((series[0] || own[0] || rows[0]).i)}>
                Start review
              </Go>
            ) : (
              <Go press={() => run()}>Resume review</Go>
            )}
          </div>
        )}
      </>
    ) : r && story ? (
      <>
        {top}
        <Coach
          r={full!}
          {...{ p: pre, steps: plan, at, memory, story }}
          browse={browse}
          point={point}
          go={shows}
          playing={line}
          score={val}
          lastBook={
            r.label === "Book" && !!rows[ply] && rows[ply].label !== "Book"
          }
          engine={() => lay("engine")}
        >
          {source}
        </Coach>
        {here?.id === "habit" && memory?.cases.length ? (
          <Before
            list={memory.cases}
            theme={theme}
            visit={visit}
            whom={(id) => {
              const x = items.find((x) => x.id === id),
                white = past.find((x) => x.id === id)?.white;
              return (
                x?.pgn.match(
                  white ? /\[Black "([^"]+)"/ : /\[White "([^"]+)"/,
                )?.[1] || ""
              );
            }}
          />
        ) : (
          moves
        )}
        {course}
        {steer}
        <div className="acts">
          {r.loss > 0.02 && <button onClick={begin}>Retry</button>}
          <button onClick={() => browse("Best line", r.best.pv)}>
            Best line
          </button>
          <Go press={onward}>
            {at + 1 < plan.length || series.some((x) => x.i >= ply)
              ? "Next"
              : "Finish"}
          </Go>
        </div>
      </>
    ) : (
      <>
        {top}
        <Say
          title={
            !onMain
              ? "This is a line of your own"
              : ply
                ? "I have not seen this move yet"
                : "Ready when you are"
          }
        >
          {source}
        </Say>
        {moves}
        {course}
        {steer}
        {onMain && ply && busy ? (
          running
        ) : (
          <div className="acts">
            {back ||
              (ply ? (
                <Go press={() => run()}>Resume review</Go>
              ) : (
                <Go press={() => (series[0] ? look(series[0].i) : jump(1))}>
                  Next
                </Go>
              ))}
          </div>
        )}
      </>
    );
  const copy = () =>
    void navigator.clipboard
      .writeText(makeFen(p.toSetup()))
      .then(() => tell("FEN copied"));
  return (
    <Stage
      name="review"
      night={mine === "Black"}
      colors={colors}
      meter={
        opt.bar && (
          <Meter
            share={percent}
            flip={flip}
            says={val && "Evaluation " + val}
          />
        )
      }
      field={
        <div
          // A click takes the position back at once.
          onPointerDown={proof && (() => prove(undefined))}
        >
          <Board
            grid={p.board}
            pos={p}
            last={last}
            theme={theme}
            flip={flip}
            move={!line && !proof && !end ? move : undefined}
            loneF={() => setFlip(!flip)}
            marks={
              retry && !proof && hint.length === 2
                ? [hint]
                : here && opt.coach && (line || here.id !== "idea")
                  ? here.marks
                  : featured && opt.coach && !line
                    ? [...featured.marks, given(featured) || ""]
                    : []
            }
            badge={opt.badges && !line && !retry ? r?.label : undefined}
            arrows={
              retry
                ? proof
                  ? // The answer, before it is played and after.
                    proof.moves.slice(1)
                  : hint.length > 2
                    ? [hint]
                    : []
                : pointed
                  ? (pointed.tone === "best" ? opt.best : opt.coach)
                    ? [pointed.move]
                    : []
                  : here && line
                    ? []
                    : featured
                      ? [
                          // The best move itself is on the board already,
                          // and a known move needs no better one.
                          opt.best &&
                          featured.label !== "Book" &&
                          featured.best.pv[0] !== featured.actual.pv[0]
                            ? featured.best.pv[0]
                            : "",
                          ...(opt.coach && last
                            ? featured.marks.map((t) => last.slice(2, 4) + t)
                            : []),
                        ]
                      : tab === "Analysis" && analysis && opt.best && !line
                        ? [analysis.lines[0].pv[0]]
                        : []
            }
            tones={proof ? ["threat"] : pointed && [pointed.tone]}
          />
        </div>
      }
      over={
        sheet === "menu" ? (
          <GameMenu
            g={g}
            reports={busy || !s.report?.complete ? [] : kept}
            report={s.report}
            pick={(x) =>
              patch({
                report: x,
                others: [s.report!, ...s.others!].filter((y) => y !== x),
              })
            }
            again={!busy && s.report?.complete ? () => lay("again") : undefined}
            editor={() => editor(makeFen(p.toSetup()))}
            {...{ copy, train, save }}
            close={() => lay("")}
          />
        ) : sheet === "again" ? (
          <Again
            c={c}
            network={env.networkOK}
            reports={kept}
            start={run}
            close={() => lay("")}
          />
        ) : (
          sheet === "engine" &&
          r && (
            <EngineDetails
              r={r}
              p={pre}
              browse={browse}
              close={() => lay("")}
            />
          )
        )
      }
    >
      {panel}
    </Stage>
  );
}
