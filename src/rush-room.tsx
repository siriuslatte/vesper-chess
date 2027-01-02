// The room for puzzle rush: three ways to play, the run itself, and what it
// came to. The rules and the numbers are in rush.ts.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { Chess } from "chessops/chess";
import { Icon, type Theme as Skin } from "./art";
import { Board } from "./board";
import { Columns } from "./chart";
import { Guide } from "./coach";
import { Man } from "./figures";
import { play, position, sans } from "./game";
import { Row, Rows, Say, Seg, Stage, useKeys } from "./kit";
import type { Puzzle } from "./online";
import { note } from "./progress";
import { ideasOf } from "./puzzle-side";
import {
  LIVES,
  Stock,
  begin,
  best,
  clock,
  comment,
  deal,
  end,
  left,
  mark,
  missed,
  of,
  pace,
  past,
  peak,
  readRuns,
  remember,
  solved,
  wait,
  wayOf,
  ways,
  type Past,
  type Run,
  type Way,
} from "./rush";
import { MoveLine } from "./score";
import { sound } from "./sound";
import { puzzles } from "./stash";
import { aside, dayOf, right, unfold, type Kept } from "./tactics";
import "./rush.css";
// Leftovers of a run serve the next one, also after a visit to another room.
const stock = new Stock((level) => puzzles(level, ""));
/** The end of Morphy's opera house game, on the board before a run. */
const opera = position("1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17");
/** The runs so far. */
const saved = () => readRuns(localStorage.getItem("rush"));
const REPLY = 180,
  NEXT = 200,
  MISS = 300;
type Props = {
  skin: Skin;
  leave: () => void;
  /** The rows that lead to the other ways to train. */
  modes: ReactNode;
  kept: Kept;
  keep: (k: Kept) => void;
  /** Goes through missed puzzles again, without the clock. */
  retry: (list: Puzzle[]) => void;
};
export function Rush({ skin, leave, modes, kept, keep, retry }: Props) {
  const [runs, setRuns] = useState(saved),
    // At first the one that was played last.
    [way, setWay] = useState<Way>(runs.at(-1)?.way ?? ways[0].id),
    [run, setRun] = useState<Run>(),
    [record, setRecord] = useState<number>(),
    [stuck, setStuck] = useState(false),
    [flash, setFlash] = useState("");
  // Timers and answers from the internet need the newest of these.
  const live = useRef(run),
    memory = useRef(kept),
    seen = useRef(new Set(kept.seen)),
    later = useRef<ReturnType<typeof setTimeout>>(undefined);
  function put(next?: Run) {
    const ended = !!next?.over && !live.current?.over;
    live.current = next;
    setRun(next);
    if (!ended) return;
    clearTimeout(later.current);
    if (!next.done.length) return;
    const all = remember(saved(), past(next));
    setRuns(all);
    try {
      localStorage.setItem("rush", JSON.stringify(all));
    } catch {}
  }
  async function pump() {
    // One request after the other, until the next levels are in stock.
    for (;;) {
      const now = live.current;
      if (now?.over) return;
      const got = await stock.fill(now ? solved(now) : 0, seen.current);
      if (got === undefined) return;
    }
  }
  useEffect(() => {
    void pump();
    return () => {
      // A run that is left in the middle counts as far as it went.
      if (live.current && !live.current.over) put(end(live.current, "left"));
      clearTimeout(later.current);
      live.current = undefined;
    };
  }, []);
  function store(p: Puzzle, ok?: boolean) {
    memory.current = aside(memory.current, p, ok);
    keep(memory.current);
  }
  function show(p: Puzzle) {
    seen.current.add(p.id);
    store(p);
    setFlash("");
    put(deal(live.current!, p));
    void pump();
  }
  async function next() {
    const from = live.current;
    if (!from || from.over) return;
    const ready = stock.next(solved(from), seen.current);
    if (ready) return show(ready);
    // The clock stands still while the player waits for the internet.
    const waiting = wait(from);
    put(waiting);
    setStuck(false);
    const p = await stock.take(solved(from), seen.current);
    if (live.current !== waiting) return;
    if (p) show(p);
    else setStuck(true);
  }
  function start(way: Way) {
    setRecord(best(saved(), way));
    setFlash("");
    put(begin(way));
    void next();
  }
  function answer(ok: boolean, move?: string) {
    const from = live.current;
    if (!from?.now || from.over) return;
    sound(ok ? "right" : "wrong");
    setFlash(ok ? "right" : "wrong");
    if (ok) note("puzzles");
    store(from.now, ok);
    const after = mark(from, ok, move);
    clearTimeout(later.current);
    if (after.over) {
      // The last mistake is seen before the run is summed up.
      live.current = { ...after, over: undefined };
      setRun(live.current);
      later.current = setTimeout(() => {
        sound("end");
        put(after);
      }, 2 * MISS);
      return;
    }
    put(after);
    later.current = setTimeout(() => void next(), ok ? NEXT : MISS);
  }
  function stop(over: "time" | "left") {
    const from = live.current;
    if (!from || from.over) return;
    if (over === "time") sound("end");
    if (from.done.length || from.now) put(end(from, over));
    else put(undefined);
  }
  if (!run)
    return (
      <Lobby
        {...{ skin, leave, modes, runs, way }}
        choose={setWay}
        start={() => start(way)}
      />
    );
  if (run.over)
    return (
      <Outcome
        {...{ skin, run, record, retry }}
        again={() => start(run.way)}
        leave={() => put(undefined)}
      />
    );
  const score = solved(run),
    side = run.now && unfold(run.now)?.white === false ? "Black" : "White",
    lost = stuck && !run.now,
    won = run.done.at(-1)?.ok;
  return (
    <Stage
      name="rush"
      field={
        <div data-task={run.now?.id}>
          {run.now ? (
            <Round
              key={run.now.id}
              puzzle={run.now}
              {...{ skin, answer, flash }}
              off={missed(run) >= LIVES}
            />
          ) : (
            <Board grid={opera.board} theme={skin} flip={false} />
          )}
        </div>
      }
    >
      <Say
        className={run.now || lost ? "" : "waits"}
        who={
          <Guide
            mood={
              lost || won === false
                ? "oops"
                : run.now
                  ? won
                    ? "happy"
                    : "calm"
                  : "think"
            }
          />
        }
        news={+lost}
        title={
          run.now
            ? side + " to move"
            : lost
              ? "No puzzles came through"
              : "Getting puzzles…"
        }
        foot={
          <div className="sum">
            {run.way === "survival" ? (
              "Survival"
            ) : (
              <span aria-live="polite">
                <b>{score}</b> {within(run.way)}
              </span>
            )}
            {record !== undefined && (
              <span className={score > record ? "good" : ""}>
                {score > record ? "New best" : "Best " + record}
              </span>
            )}
          </div>
        }
      >
        {lost ? "Check your connection." : ""}
      </Say>
      <Watch {...{ run, side }} expire={() => stop("time")} />
      <Climb {...{ run, record }} />
      <div className="acts">
        <button title="End the run" onClick={() => stop("left")}>
          Stop
        </button>
        {lost && (
          <button className="go" onClick={() => void next()}>
            Try again
          </button>
        )}
      </div>
    </Stage>
  );
}
/** One puzzle on the board. The other side answers almost at once. */
function Round({
  puzzle,
  skin,
  answer,
  flash,
  off,
}: {
  puzzle: Puzzle;
  skin: Skin;
  answer: (ok: boolean, move?: string) => void;
  /** How it went, for the moment before the next one. */
  flash: string;
  off: boolean;
}) {
  const line = useMemo(() => unfold(puzzle)!, [puzzle]),
    [step, setStep] = useState(0),
    [own, setOwn] = useState<{ p: Chess; m: string }>(),
    total = puzzle.moves.length,
    p = own?.p || line.history[step],
    mine = !off && !own && step % 2 === 1 && step < total;
  useEffect(() => {
    if (step % 2 || step >= total) return;
    const t = setTimeout(() => setStep(step + 1), REPLY);
    return () => clearTimeout(t);
  }, [step]);
  function move(m: string) {
    const expected = puzzle.moves[step];
    if (m === expected) {
      setStep(step + 1);
      if (step + 1 >= total) answer(true);
      return;
    }
    const q = p.clone(),
      ok = right(p, expected, m);
    play(q, m);
    setOwn({ p: q, m });
    answer(ok, ok ? undefined : sans(p, [m])[0]);
  }
  return (
    <Board
      grid={p.board}
      pos={p}
      theme={skin}
      flip={!line.white}
      last={own?.m || puzzle.moves[step - 1]}
      badge={flash === "right" ? "Good" : flash ? "Miss" : undefined}
      move={mine ? move : undefined}
    />
  );
}
/**
 * The time that is left, or the score where there is no clock, and the lives.
 * It stays for the whole run, as it ends the run and warns only once.
 */
function Watch({
  run,
  side,
  expire,
}: {
  run: Run;
  side: string;
  expire: () => void;
}) {
  const [, tick] = useState(0),
    warned = useRef(false),
    { limit } = wayOf(run.way),
    ms = left(run),
    still = run.since === undefined;
  useEffect(() => {
    if (!limit || still) return;
    const t = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(t);
  }, [run.since, limit]);
  useEffect(() => {
    if (ms === undefined) return;
    if (!ms) expire();
    else if (ms < 10000 && !warned.current) {
      warned.current = true;
      sound("low");
    }
  });
  const lost = missed(run),
    lives = LIVES - lost;
  return (
    <div className="watch">
      {ms === undefined ? (
        <div className="clock" aria-live="polite">
          {solved(run)} <small>solved</small>
        </div>
      ) : (
        <div
          className="clock"
          role="timer"
          aria-label={"Time left, " + side + " to move"}
          data-still={still || undefined}
          data-low={ms < 10000 || undefined}
          style={{ "--share": ms / limit } as CSSProperties}
        >
          {clock(ms)}
        </div>
      )}
      <div
        className="track lives"
        role="img"
        aria-label={lives + (lives === 1 ? " life" : " lives")}
      >
        {Array.from({ length: LIVES }, (_, i) => (
          <span key={i} data-lost={i >= lives || undefined}>
            <Man k="wK" />
          </span>
        ))}
      </div>
    </div>
  );
}
/** Rows of squares on the page during a run. */
const ROWS = 7;
/** A square for every puzzle of a run, and the one where the record stands. */
function Climb({ run, record }: { run: Run; record?: number }) {
  const { done } = run,
    // A long run moves up by whole rows, so there is always one still to fill.
    from = 8 * Math.max(0, Math.ceil((done.length + 1) / 8) - ROWS + 1),
    goal =
      record === undefined ? undefined : done.length + record - solved(run) - 1;
  return (
    <div
      className="climb"
      role="img"
      aria-label={solved(run) + " of " + done.length + " right"}
    >
      {Array.from({ length: ROWS }, (_, row) => (
        <div key={row} className="track">
          {Array.from({ length: 8 }, (_, file) => {
            const i = from + 8 * row + file,
              d = done[i];
            return (
              <span
                key={file}
                data-mark={
                  d
                    ? d.ok
                      ? "right"
                      : "wrong"
                    : i === done.length && missed(run) < LIVES
                      ? "now"
                      : undefined
                }
              >
                {d ? (
                  d.ok ? (
                    d.puzzle.rating
                  ) : (
                    <Icon name="close" />
                  )
                ) : (
                  i === goal && "Best"
                )}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
/** "in 3 minutes", as it stands behind every score. */
const within = (way: Way) => "in " + wayOf(way).name.toLowerCase();
function dayName(date: number) {
  const day = dayOf(date),
    d = new Date();
  if (day === dayOf(d.getTime())) return "Today";
  d.setDate(d.getDate() - 1);
  if (day === dayOf(d.getTime())) return "Yesterday";
  return new Date(date).toLocaleDateString("en", {
    day: "numeric",
    month: "short",
  });
}
/** "today" or "on Dec 28", inside a sentence. */
const on = (date: number) => {
  const day = dayName(date);
  return /day$/.test(day) ? day.toLowerCase() : "on " + day;
};
/** What else is known of a run. In survival the third miss ends every one. */
const how = (r: Past) =>
  [
    r.way === "survival" && r.missed === LIVES
      ? ""
      : (r.missed || "None") + " missed.",
    r.peak ? "The hardest one solved was " + r.peak + "." : "",
  ]
    .filter(Boolean)
    .join(" ");
/** Before a run: how to play, and how the last ones went. */
function Lobby({
  skin,
  leave,
  modes,
  runs,
  way,
  choose,
  start,
}: {
  skin: Skin;
  leave: () => void;
  modes: ReactNode;
  runs: Past[];
  way: Way;
  choose: (way: Way) => void;
  start: () => void;
}) {
  const [old, look] = useState<Past>(),
    list = of(runs, way).slice(-8),
    top = best(runs, way) || 0,
    // A single result is told, as one column is no picture.
    only = list.length === 1 ? list[0] : undefined;
  useKeys({ Escape: leave, Enter: start });
  return (
    <Stage
      name="rush"
      field={
        list.length && !only ? (
          <Columns
            name={"The last runs " + within(way)}
            list={list.map((r) => ({
              name: dayName(r.date),
              value: r.score,
              title:
                r.score +
                ", " +
                dayName(r.date) +
                ", " +
                r.missed +
                " missed, hardest puzzle solved " +
                (r.peak || "–"),
              tone: old && old !== r ? "off" : undefined,
            }))}
            most={(Math.max(1, ...list.map((r) => r.score)) * 7) / 6}
            press={(i) => look(old === list[i] ? undefined : list[i])}
          />
        ) : (
          <Board
            grid={opera.board}
            pos={opera}
            theme={skin}
            flip={false}
            last="d1d8"
          />
        )
      }
    >
      <Seg
        label="Ways to play"
        value={way}
        options={ways.map((w) => [w.id, w.name] as const)}
        choose={(id) => {
          look(undefined);
          choose(id);
        }}
      />
      <Say
        who={<Guide mood="happy" />}
        title={
          old || top > 2 ? (
            <>
              {old ? old.score : top}{" "}
              <small>{old ? on(old.date) : within(way)}</small>
            </>
          ) : (
            "Three mistakes and it’s over"
          )
        }
      >
        {old
          ? how(old)
          : (top > 2 ? "Can you beat it?" : "Ready?") +
            (only
              ? (top > 2 ? " That was " : " You solved " + only.score + " ") +
                on(only.date) +
                ". " +
                how(only)
              : "")}
      </Say>
      {modes}
      <div className="acts">
        <button title="Back to the puzzles" onClick={leave}>
          Puzzles
        </button>
        <button className="go" onClick={start}>
          Start
        </button>
      </div>
    </Stage>
  );
}
/** The letter of the piece in a move, and the king when there is none. */
const pieceOf = (move = "K") =>
  /^[KQRBN]/.test(move) ? move[0] : move[0] === "O" ? "K" : "P";
/** After a run: the score, and every missed puzzle with its solution. */
function Outcome({
  skin,
  run,
  record,
  again,
  leave,
  retry,
}: {
  skin: Skin;
  run: Run;
  /** The best score before this run. */
  record?: number;
  again: () => void;
  leave: () => void;
  retry: Props["retry"];
}) {
  const lost = run.done.filter((d) => !d.ok).map((d) => d.puzzle);
  const cards = useMemo(() => {
    const list = run.done.filter((d) => !d.ok),
      open = run.now && !run.done.some((d) => d.puzzle === run.now);
    // The one still on the board when the run ended can be looked up as well.
    return [
      ...list,
      ...(open ? [{ puzzle: run.now!, ok: false, move: undefined }] : []),
      ...(!list.length && !open ? run.done.slice(-1) : []),
    ].map((d) => ({ ...d, line: unfold(d.puzzle)! }));
  }, [run]);
  // The way up is on the squares until somebody asks for a puzzle. A single
  // step is no way, so the first puzzle is there at once.
  const way = run.done.length > 1,
    [at, setAt] = useState(way ? undefined : 0),
    [step, setStep] = useState(1),
    [auto, setAuto] = useState(true),
    opened = useRef(performance.now()),
    line = useRef<HTMLDivElement>(null);
  /** The second half of a double click on "Stop" is not meant for here. */
  const meant = (f: () => void) => () => {
    if (performance.now() - opened.current > 450) f();
  };
  const card = at === undefined ? undefined : cards[at],
    total = card?.puzzle.moves.length || 0,
    score = solved(run),
    fresh = record === undefined ? score > 4 : score > record;
  function look(i?: number) {
    setAt(i === at && way ? undefined : i);
    setStep(1);
    setAuto(true);
  }
  const go = (n: number) => {
    setAuto(false);
    setStep(Math.max(0, Math.min(total, n)));
  };
  useEffect(() => {
    if (!auto || step >= total) return;
    const t = setTimeout(() => setStep(step + 1), step === 1 ? 1300 : 800);
    return () => clearTimeout(t);
  }, [auto, step, at]);
  useEffect(() => {
    // The strip of a long solution follows the move on the board.
    line.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "nearest" });
  }, [step, at]);
  useKeys({
    Escape: card && way ? () => look() : leave,
    ArrowLeft: card && (() => go(step - 1)),
    ArrowRight: () => (card ? go(step + 1) : look(0)),
    Enter: meant(again),
  });
  // With a single puzzle below there is room for the numbers and its solution.
  const roomy = !way || cards.length < 2,
    seconds = pace(run),
    numbers = [
      [Math.max(score, record || 0), "Best"],
      [peak(run), "Hardest"],
      [
        seconds &&
          (seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)) + " s",
        "Per puzzle",
      ],
    ] as const,
    high = Math.max(...run.done.map((d) => d.puzzle.rating));
  return (
    <Stage
      name="rush"
      field={
        <div data-over={run.over}>
          {card ? (
            <Board
              key={card.puzzle.id}
              grid={card.line.history[step].board}
              pos={card.line.history[step]}
              theme={skin}
              flip={!card.line.white}
              last={card.puzzle.moves[step - 1]}
              arrows={step === 1 ? [card.puzzle.moves[1]] : []}
            />
          ) : (
            // Each puzzle is a step as high as it was hard.
            <Columns
              name="The puzzles of this run"
              list={run.done.map((d) => ({
                name: d.ok ? "Solved" : "Missed",
                value: d.puzzle.rating - 300,
                title: d.puzzle.rating + (d.ok ? ", solved" : ", missed"),
                tone: d.ok ? undefined : "bad",
              }))}
              most={((high - 300) * 7) / 6}
              show={(v) => String(v + 300)}
            />
          )}
        </div>
      }
    >
      <Say
        who={<Guide mood={fresh ? "wow" : score ? "happy" : "calm"} />}
        title={
          <>
            {score} <small>{within(run.way)}</small>
          </>
        }
      >
        {comment(score, record)}
      </Say>
      {(!card || roomy) && (
        // Away from the other rows, which keep their colors without these.
        <div>
          <Rows tall={roomy && !card} label="This run">
            {numbers.map(
              ([n, name]) =>
                !!n && (
                  <Row key={name} lead={n}>
                    {name}
                  </Row>
                ),
            )}
          </Rows>
        </div>
      )}
      {card && (
        <div className="answer">
          <button
            className="icon"
            title="Previous move"
            disabled={!step}
            onClick={() => go(step - 1)}
          >
            <Icon name="back" />
          </button>
          <button
            className="icon"
            title="Next move"
            disabled={step >= total}
            onClick={() => go(step + 1)}
          >
            <Icon name="next" />
          </button>
          <MoveLine
            ref={line}
            first={card.line.history[0]}
            count={card.line.sans.length}
            cell={(i) => (
              <button
                aria-current={step === i + 1 ? "step" : undefined}
                onClick={() => go(i + 1)}
              >
                {card.line.sans[i]}
              </button>
            )}
          />
          <p>
            <b>{card.puzzle.rating}</b>{" "}
            {ideasOf(card.puzzle)
              .slice(0, 3)
              .map((t) => t!.name)
              .join(", ")}
          </p>
        </div>
      )}
      <Rows tall label="Puzzles to look at">
        {cards.map((c, i) => (
          <button
            key={c.puzzle.id}
            className="entry"
            aria-pressed={i === at}
            aria-label={
              "Solution of puzzle " + (i + 1) + ", rated " + c.puzzle.rating
            }
            onClick={() => look(i)}
          >
            <span className="lead">
              <Man k={(c.line.white ? "w" : "b") + pieceOf(c.move)} />
            </span>
            <b className={c.ok ? "good" : c.move ? "bad" : ""}>
              {c.ok ? "Solved" : c.move || "Still open"}
            </b>
            <span className="note">{c.puzzle.rating}</span>
          </button>
        ))}
      </Rows>
      <div className="acts">
        <button title="Back to puzzle rush" onClick={meant(leave)}>
          Other mode
        </button>
        {!!lost.length && (
          <button
            title="Solve the missed puzzles now"
            onClick={meant(() => retry(lost))}
          >
            Retry missed
          </button>
        )}
        <button className="go" autoFocus onClick={meant(again)}>
          Play again
        </button>
      </div>
    </Stage>
  );
}
