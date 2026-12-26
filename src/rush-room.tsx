// The room for puzzle rush: three ways to play, the run itself, and what it
// came to. The rules and the numbers are in rush.ts.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Chess } from "chessops/chess";
import { Icon, Piece, type Theme as Skin } from "./art";
import { Spark } from "./bits";
import { Board, Diagram } from "./board";
import { Guide } from "./coach";
import { play, position, sans } from "./game";
import type { Puzzle } from "./online";
import { note } from "./progress";
import { RoomIcon } from "./rooms";
import { Cell, Marks, ideasOf } from "./puzzle-side";
import {
  LIVES,
  Stock,
  begin,
  best,
  clock,
  comment,
  deal,
  elapsed,
  end,
  left,
  level,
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
import { sound } from "./sound";
import { puzzles } from "./stash";
import { aside, dayOf, right, unfold, type Kept } from "./tactics";
import { MoveLine } from "./score";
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
  kept: Kept;
  keep: (k: Kept) => void;
  /** Goes through missed puzzles again, without the clock. */
  retry: (list: Puzzle[]) => void;
};
export function Rush({ skin, leave, kept, keep, retry }: Props) {
  const [runs, setRuns] = useState(saved),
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
    return <Lobby {...{ skin, leave, start, runs }} last={runs.at(-1)} />;
  if (run.over)
    return (
      <Over
        {...{ skin, run, record, retry }}
        again={() => start(run.way)}
        leave={() => put(undefined)}
      />
    );
  const way = wayOf(run.way),
    line = run.now && unfold(run.now),
    score = solved(run),
    lost = missed(run);
  return (
    <section className="lesson rush" data-task={run.now?.id}>
      <div className={"lesson-board rush-board " + flash}>
        {run.now ? (
          <Round
            key={run.now.id}
            puzzle={run.now}
            {...{ skin, answer }}
            off={lost >= LIVES}
          />
        ) : (
          <>
            <Board grid={opera.board} theme={skin} flip={false} />
            <div className="rush-wait" role="status">
              {stuck ? (
                <>
                  <Guide mood="oops" />
                  <h2>No puzzles came through</h2>
                  <p>Check your connection.</p>
                  <button className="primary" onClick={() => void next()}>
                    Try again
                  </button>
                </>
              ) : (
                <>
                  <span className="rush-dots" aria-hidden>
                    <i />
                    <i />
                    <i />
                  </span>
                  <h2>Getting puzzles…</h2>
                </>
              )}
            </div>
          </>
        )}
      </div>
      <aside className="lesson-panel solve">
        <div className="lesson-title">
          <button title="End the run" onClick={() => stop("left")}>
            <Icon name="back" />
          </button>
          <h2>{way.name}</h2>
          {record !== undefined && (
            <div className={"rush-record" + (score > record ? " beaten" : "")}>
              <small>{score > record ? "New best" : "Best"}</small>
              <b>{Math.max(score, record)}</b>
            </div>
          )}
        </div>
        <div className="rush-play">
          <Watch
            run={run}
            white={line?.white}
            expire={() => stop("time")}
            limit={way.limit}
          />
          <div className="rush-score">
            <div aria-live="polite">
              <b key={score}>{score}</b>
              <small>Solved</small>
            </div>
            <Lives lost={lost} />
          </div>
          <Marks list={run.done.map((d) => d.ok)} now={!!run.now} most={60} />
          <Climb run={run} />
        </div>
        <div className="lesson-actions">
          <button className="outline" onClick={() => stop("left")}>
            End run
          </button>
        </div>
      </aside>
    </section>
  );
}
/** One puzzle on the board. The other side answers almost at once. */
function Round({
  puzzle,
  skin,
  answer,
  off,
}: {
  puzzle: Puzzle;
  skin: Skin;
  answer: (ok: boolean, move?: string) => void;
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
      move={mine ? move : undefined}
    />
  );
}
/** The clock, in the colour of the side to play, or just that side. */
function Watch({
  run,
  white,
  limit,
  expire,
}: {
  run: Run;
  white?: boolean;
  limit: number;
  expire: () => void;
}) {
  const [, tick] = useState(0),
    warned = useRef(false);
  const ms = left(run);
  useEffect(() => {
    if (!limit || run.since === undefined) return;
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
  const side = white === false ? "Black" : "White";
  return (
    <div
      className={
        "rush-clock " +
        side.toLowerCase() +
        (white === undefined ? " idle" : "") +
        (ms !== undefined && ms < 10000 ? " low" : "")
      }
    >
      <Piece k={white === false ? "k" : "K"} />
      {ms === undefined ? (
        <b className="rush-side">{side} to move</b>
      ) : (
        <b role="timer" aria-label={"Time left, " + side + " to move"}>
          {clock(ms)}
        </b>
      )}
      {ms !== undefined && <i style={{ width: (100 * ms) / limit + "%" }} />}
    </div>
  );
}
/** Three kings. One fades with every mistake. */
const Lives = ({ lost }: { lost: number }) => (
  <div
    className="rush-lives"
    role="img"
    aria-label={LIVES - lost + (LIVES - lost === 1 ? " life" : " lives")}
  >
    {Array.from({ length: LIVES }, (_, i) => (
      <span key={i} className={i >= LIVES - lost ? "fallen" : ""}>
        <Piece k="K" />
      </span>
    ))}
  </div>
);
/**
 * The way up: a step for every puzzle, as high as it was hard. A pawn stands
 * where the player is, and before a run where the best one so far ended.
 */
function Climb({ run, best = 0 }: { run?: Run; best?: number }) {
  const done = run?.done || [],
    from = run ? solved(run) : 0;
  const steps = [
    ...done.map((d) => ({
      at: d.puzzle.rating,
      kind: d.ok ? "won" : "lost",
    })),
    // The steps still to climb, as steep as the puzzles get harder.
    ...Array.from(
      { length: Math.max(run?.over ? 0 : best + 4, 18 - done.length) },
      (_, i) => ({ at: level(from + i), kind: i < best ? "past" : "" }),
    ),
  ];
  const high = Math.max(...steps.map((s) => s.at)),
    here = run ? done.length : best;
  return (
    <div className="rush-steps" aria-hidden>
      <div style={{ gap: steps.length > 40 ? 1 : 3 }}>
        {steps.map((s, i) => (
          <i
            key={i}
            className={s.kind}
            style={{ height: (100 * (s.at - 300)) / (high - 300) + "%" }}
          >
            {i === here && !run?.over && <Piece k="P" />}
          </i>
        ))}
      </div>
    </div>
  );
}
/** A clock face with the minutes of a run marked on it. */
function Dial({ minutes }: { minutes: number }) {
  const a = (minutes * Math.PI) / 6,
    x = 24 + 15 * Math.sin(a),
    y = 24 - 15 * Math.cos(a);
  return (
    <svg className="rush-dial" viewBox="0 0 48 48" aria-hidden>
      <path d="M21 3.500h6M24 4v4" />
      <circle cx="24" cy="25.500" r="19" />
      <g transform="translate(0 1.500)">
        <path
          className="rush-slice"
          d={`M24 24V9A15 15 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}z`}
        />
        <path d={`M24 9v15L${x.toFixed(2)} ${y.toFixed(2)}`} />
      </g>
    </svg>
  );
}
const Art = ({ way }: { way: Way }) => (
  <span className={"rush-art " + way}>
    {way === "survival" ? (
      <Piece k="K" />
    ) : (
      <Dial minutes={wayOf(way).limit / 60000} />
    )}
  </span>
);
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
/** Before a run: how to play, and how the last ones went. */
function Lobby({
  skin,
  leave,
  start,
  runs,
  last,
}: {
  skin: Skin;
  leave: () => void;
  start: (way: Way) => void;
  runs: Past[];
  last?: Past;
}) {
  const goal = last && best(runs, last.way);
  const top = Math.max(0, ...runs.map((r) => r.score));
  return (
    <section className="lesson rush">
      <div className="lesson-board">
        <Board
          grid={opera.board}
          pos={opera}
          theme={skin}
          flip={false}
          last="d1d8"
        />
      </div>
      <aside className="lesson-panel solve">
        <div className="lesson-title">
          <button title="Back to the puzzles" onClick={leave}>
            <Icon name="back" />
          </button>
          <h2>Puzzle rush</h2>
        </div>
        <div className="rush-lobby">
          <div className="say">
            <Guide mood="happy" />
            <div>
              <h3>
                {goal && goal > 2
                  ? goal +
                    " in " +
                    wayOf(last.way).name.toLowerCase() +
                    ". Can you beat it?"
                  : "Three mistakes and it’s over. Ready?"}
              </h3>
            </div>
          </div>
          <div className="rush-ways">
            {ways.map((w) => {
              const scores = of(runs, w.id).map((r) => r.score);
              return (
                <button key={w.id} onClick={() => start(w.id)}>
                  <Art way={w.id} />
                  <b>{w.name}</b>
                  <Spark values={scores.slice(-12)} />
                  {!!scores.length && (
                    <span>
                      <small>Best</small>
                      <strong>{Math.max(...scores)}</strong>
                    </span>
                  )}
                  <Icon name="play" />
                </button>
              );
            })}
          </div>
          {!!runs.length && (
            <div className="rush-past">
              {runs
                .slice(-5)
                .reverse()
                .map((r) => (
                  <div key={r.date}>
                    <Art way={r.way} />
                    <b>{r.score}</b>
                    <span
                      className="rush-misses"
                      role="img"
                      aria-label={r.missed + " missed"}
                    >
                      {Array.from({ length: LIVES }, (_, i) => (
                        <i key={i} className={i < r.missed ? "lost" : ""} />
                      ))}
                    </span>
                    <span title="Hardest puzzle solved">
                      <RoomIcon name="puzzles" />
                      {r.peak || "–"}
                    </span>
                    <small>{dayName(r.date)}</small>
                  </div>
                ))}
            </div>
          )}
          <Climb best={top} />
        </div>
      </aside>
    </section>
  );
}
/** After a run: the score, and every missed puzzle with its solution. */
function Over({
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
  const [at, setAt] = useState(0),
    [step, setStep] = useState(1),
    [auto, setAuto] = useState(true),
    opened = useRef(performance.now()),
    line = useRef<HTMLDivElement>(null);
  /** The second half of a double click on "End run" is not meant for here. */
  const meant = (f: () => void) => () => {
    if (performance.now() - opened.current > 450) f();
  };
  const card = cards[at],
    total = card.puzzle.moves.length,
    score = solved(run),
    fresh = record === undefined ? score > 4 : score > record;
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
    line.current?.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  }, [step, at]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") go(step - 1);
      else if (e.key === "ArrowRight") go(step + 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const seconds = pace(run),
    themes = ideasOf(card.puzzle).slice(0, 3);
  return (
    <section className="lesson rush" data-over={run.over}>
      <div className="lesson-board">
        <Board
          key={card.puzzle.id}
          grid={card.line.history[step].board}
          pos={card.line.history[step]}
          theme={skin}
          flip={!card.line.white}
          last={card.puzzle.moves[step - 1]}
          arrows={step === 1 ? [card.puzzle.moves[1]] : []}
        />
      </div>
      <aside className="lesson-panel solve">
        <div className="lesson-title">
          <button title="Back to puzzle rush" onClick={leave}>
            <Icon name="back" />
          </button>
          <h2>{wayOf(run.way).name}</h2>
        </div>
        <div className="rush-end">
          <div className={"rush-hero" + (fresh ? " fresh" : "")}>
            <Guide mood={fresh ? "wow" : score ? "happy" : "calm"} />
            <div>
              <b className="rush-total">{score}</b>
              <h3>{comment(score, record)}</h3>
            </div>
          </div>
          <div className="puzzle-standing">
            <Cell name="Best">{Math.max(score, record || 0)}</Cell>
            <Cell name="Hardest">{peak(run) || "–"}</Cell>
            <Cell name="Per puzzle">
              {seconds === undefined
                ? "–"
                : seconds < 10
                  ? seconds.toFixed(1) + " s"
                  : Math.round(seconds) + " s"}
            </Cell>
          </div>
          <Climb run={run} />
          <div className="rush-cards">
            {cards.map((c, i) => (
              <button
                key={c.puzzle.id}
                aria-pressed={i === at}
                aria-label={
                  "Solution of puzzle " + (i + 1) + ", rated " + c.puzzle.rating
                }
                onClick={() => {
                  setAt(i);
                  setStep(1);
                  setAuto(true);
                }}
              >
                <Diagram
                  p={c.line.history[1]}
                  theme={skin}
                  flip={!c.line.white}
                  last={c.puzzle.moves[0]}
                />
                <span>
                  <i className={c.ok ? "won" : c.move ? "lost" : "rush-open"} />
                  <b>{c.move || c.puzzle.rating}</b>
                </span>
              </button>
            ))}
          </div>
          <div className="rush-line">
            <button
              title="Previous move"
              disabled={!step}
              onClick={() => go(step - 1)}
            >
              <Icon name="back" />
            </button>
            <MoveLine
              ref={line}
              first={card.line.history[0]}
              count={card.line.sans.length}
              cell={(i) => (
                <button
                  className={step === i + 1 ? "on" : ""}
                  onClick={() => go(i + 1)}
                >
                  {card.line.sans[i]}
                </button>
              )}
            />
            <button
              title="Next move"
              disabled={step >= total}
              onClick={() => go(step + 1)}
            >
              <Icon name="next" />
            </button>
          </div>
          <div className="chips">
            <span>{card.puzzle.rating}</span>
            {themes.map((t) => (
              <span key={t!.id}>{t!.name}</span>
            ))}
          </div>
        </div>
        <div className="lesson-actions">
          <button className="primary" autoFocus onClick={meant(again)}>
            Play again
          </button>
          {!!lost.length && (
            <button
              className="outline"
              title="Solve the missed puzzles now"
              onClick={meant(() => retry(lost))}
            >
              Retry missed
            </button>
          )}
          <button className="outline" onClick={meant(leave)}>
            Other mode
          </button>
        </div>
      </aside>
    </section>
  );
}
