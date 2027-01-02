// The rounds of board vision that go against the clock.
import { useEffect, useRef, useState } from "react";
import { Board as Grid } from "chessops/board";
import { parseSquare } from "chessops/util";
import { Guide } from "./coach";
import { sq } from "./game";
import { Say, Stage, useKeys } from "./kit";
import { sound } from "./sound";
import { Field, Halves, HeatMap, secs, type Mark } from "./vision-board";
import {
  Call,
  Clock,
  Rounds,
  useVerdict,
  type RoundProps,
} from "./vision-bits";
import {
  hop,
  hopsTo,
  isLight,
  nextSquare,
  points,
  SECONDS,
  trip,
  type Drill,
  type Trip,
} from "./vision";
/** One answer of a round. */
type Answer = { square: string; ok: boolean; ms: number };
const mean = (list: number[]) => list.reduce((s, x) => s + x, 0) / list.length;
/** The latest answers fill squares, so many in a line, and so many lines. */
const ROW = 12,
  LINES = 3;
/** The three rounds that go against the clock. */
export function Timed({
  drill,
  sight,
  skin,
  flip,
  list,
  finish,
  found,
  leave,
  again,
}: RoundProps & {
  drill: Exclude<Drill, "follow">;
  /** A square was found, after so many milliseconds. */
  found: (square: string, ms: number) => void;
}) {
  const [done, setDone] = useState(false),
    [left, tick] = useState(SECONDS * 1000),
    [answers, setAnswers] = useState<Answer[]>([]),
    [marks, mark] = useState<Record<string, Mark>>({}),
    [asked, ask] = useState(() => {
      const first = nextSquare(sight, [], Math.random);
      return [first, nextSquare(sight, [first], Math.random)];
    }),
    [way, setWay] = useState<Trip>(() =>
      trip(0, flip ? "black" : "white", Math.random),
    ),
    [at, stand] = useState(way.from),
    [said, say] = useState("");
  // The best before this round, to know a new one.
  const before = useRef(sight.best[drill] || 0).current,
    since = useRef(performance.now()),
    clear = useRef<ReturnType<typeof setTimeout>>(undefined),
    pause = useRef(0);
  const right = answers.filter((a) => a.ok),
    missed = answers.length - right.length,
    score = points(
      answers.map((a) => a.ok),
      drill !== "squares",
    ),
    total = useRef(0),
    verdict = useVerdict(score > before, !score);
  total.current = score;
  useEffect(() => {
    const from = performance.now(),
      t = setInterval(() => {
        const rest = SECONDS * 1000 - (performance.now() - from);
        tick(Math.max(0, rest));
        if (rest > 0) return;
        clearInterval(t);
        clearTimeout(clear.current);
        mark({});
        setDone(true);
        sound("end");
        finish(total.current);
      }, 100);
    return () => {
      clearInterval(t);
      clearTimeout(clear.current);
    };
  }, []);
  /** Nobody reads a square that fast: it is the rest of a double click. */
  const early = () =>
    performance.now() - since.current < 200 &&
    (drill === "colors" || !answers.length);
  /** Shows for a moment how a click went. */
  function flash(shown: Record<string, Mark>, ms = 380) {
    clearTimeout(clear.current);
    mark(shown);
    clear.current = setTimeout(() => mark({}), ms);
  }
  function answer(square: string, ok: boolean) {
    const now = performance.now(),
      ms = now - since.current;
    setAnswers((a) => [...a, { square, ok, ms }]);
    sound(ok ? "move" : "wrong");
    return ms;
  }
  const next = () => {
    // What was just asked stays away for a while.
    const old = [...asked, ...answers.slice(-5).map((a) => a.square)];
    ask(([, b]) => [b, nextSquare(sight, old, Math.random)]);
    since.current = performance.now();
  };
  function find(square: string) {
    if (done || early()) return;
    const ok = square === asked[0],
      ms = answer(ok ? square : asked[0], ok);
    flash({ [square]: ok ? "good" : "bad" });
    if (!ok) return;
    found(square, ms);
    next();
  }
  function paint(light: boolean) {
    const now = performance.now();
    // A wrong answer stays for a moment, long enough to see the color.
    if (done || now < pause.current || early()) return;
    const ok = isLight(asked[0]) === light;
    answer(asked[0], ok);
    flash({ [asked[0]]: ok ? "good" : "bad" }, ok ? 260 : 800);
    if (ok) return next();
    pause.current = now + 800;
    setTimeout(next, 800);
  }
  function jump(square: string) {
    const now = performance.now();
    if (done || now < pause.current || early()) return;
    const n = parseSquare(square)!,
      { result, pawn } = hop(way, at, n);
    if (n === at) return;
    if (result === "closer" || result === "there") {
      say("");
      stand(n);
      if (result === "closer") {
        flash({});
        sound("move");
        return;
      }
      answer(square, true);
      flash({ [square]: "good" });
      const fresh = trip(right.length + 1, way.color, Math.random);
      pause.current = now + 260;
      setTimeout(() => {
        setWay(fresh);
        stand(fresh.from);
        since.current = performance.now();
      }, 260);
      return;
    }
    answer(square, false);
    flash({
      [square]: "bad",
      ...(pawn !== undefined && { [sq(pawn)]: "bad" }),
    });
    say(
      result === "taken"
        ? pawn === n
          ? "Leave that pawn alone."
          : "The pawn on " + sq(pawn!) + " takes you there."
        : result === "detour"
          ? "That is not the shortest way."
          : "A knight does not jump like that.",
    );
  }
  useEffect(() => {
    if (drill !== "colors" || done) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      if (!e.repeat) paint(e.key === "ArrowLeft");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useKeys({ Escape: leave, Enter: done ? again : undefined });
  const grid = Grid.empty(),
    [lit] = Object.entries(marks);
  if (drill === "knight")
    for (const n of way.pawns)
      grid.set(n, {
        role: "pawn",
        color: way.color === "white" ? "black" : "white",
      });
  // How the round went, square by square.
  const last: Record<string, [number, number]> = {};
  for (const a of right) last[a.square] = [1, a.ms];
  const longest = right.reduce<Answer | undefined>(
      (a, b) => (b.ms > (a?.ms || 0) ? b : a),
      undefined,
    ),
    // Among a few of them the longest look says nothing.
    compares = drill === "squares" && right.length > 7,
    // The last one stays until the next way is there.
    hops = hopsTo(way).get(at) || 1,
    unit = drill === "squares" ? "square" : "point",
    // Full squares move up by a line, so there is always one to fill.
    from = ROW * Math.max(0, Math.floor(answers.length / ROW) - LINES + 1);
  return (
    <Stage
      name="drill vision"
      field={
        <div
          className="vision-round"
          data-drill={drill}
          data-phase={done ? "done" : "run"}
        >
          {drill === "colors" && !done ? (
            <Halves
              asked={lit?.[0]}
              missed={lit?.[1] === "bad"}
              paint={paint}
            />
          ) : drill === "squares" && done ? (
            <HeatMap
              sight={{ ...sight, squares: last }}
              times={Object.keys(last)}
              flip={flip}
              sure
            />
          ) : (
            <Field
              {...{ skin, flip, grid }}
              due={!done}
              plain={drill === "squares"}
              choose={done ? undefined : drill === "squares" ? find : jump}
              marks={
                drill === "colors"
                  ? Object.fromEntries(
                      answers.map((a) => [a.square, a.ok ? "good" : "bad"]),
                    )
                  : marks
              }
              {...(drill === "knight" && {
                goal: at === way.to ? undefined : sq(way.to),
                walker: {
                  square: sq(at),
                  k: way.color === "white" ? "N" : "n",
                },
                route: done ? shortest(way, at) : [],
              })}
            />
          )}
        </div>
      }
    >
      <Say
        who={
          <Guide
            mood={
              done && score > before ? "happy" : said && !done ? "oops" : "calm"
            }
          />
        }
        title={
          done ? (
            <>
              {score} <small>{unit + (score === 1 ? "" : "s")}</small>
            </>
          ) : undefined
        }
        foot={
          done && (
            <p className="sum">
              {(!!missed || compares) && (
                <span>
                  <b>{missed}</b> missed
                </span>
              )}
              {!!right.length && (
                <span>
                  <b>{secs(mean(right.map((a) => a.ms)))}</b> s on average
                </span>
              )}
            </p>
          )
        }
      >
        {done ? (
          <p aria-live="polite">
            {verdict +
              (!score
                ? " Try again."
                : compares
                  ? " You looked for " + longest!.square + " the longest."
                  : !missed
                    ? " Not a single miss."
                    : "")}
          </p>
        ) : drill === "knight" ? (
          <>
            <Call before="Knight to ">{sq(way.to)}</Call>
            <p aria-live="polite">
              {said || hops + (hops === 1 ? " hop" : " hops")}
            </p>
          </>
        ) : drill === "squares" ? (
          <>
            <Call before="Tap ">{asked[0]}</Call>
            <p>Then {asked[1]}</p>
          </>
        ) : (
          <>
            <Call>{asked[0]}</Call>
            <p>Light or dark?</p>
          </>
        )}
      </Say>
      {done ? (
        <Rounds values={sight.recent[drill]} />
      ) : (
        <Clock {...{ left, score }} of={SECONDS * 1000} unit={unit} />
      )}
      <div
        className="climb"
        role="img"
        aria-label={right.length + " of " + answers.length + " right"}
      >
        {Array.from({ length: LINES }, (_, line) => (
          <div key={line} className="track">
            {Array.from({ length: ROW }, (_, file) => {
              const i = from + ROW * line + file,
                a = answers[i];
              return (
                <span
                  key={file}
                  data-mark={
                    a
                      ? a.ok
                        ? "right"
                        : "wrong"
                      : i === answers.length && !done
                        ? "now"
                        : undefined
                  }
                >
                  {a?.square}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      {list}
      <div className="acts">
        <button title="All exercises" onClick={leave}>
          Board vision
        </button>
        {done ? (
          <button className="go" autoFocus onClick={again}>
            Play again
          </button>
        ) : (
          <button onClick={again}>Restart</button>
        )}
      </div>
    </Stage>
  );
}
/** The squares of one shortest way from here. */
function shortest(t: Trip, at: number) {
  const far = hopsTo(t),
    out = [sq(at) as string];
  for (let n = at; n !== t.to;) {
    const next = [...far].find(
      ([m]) => far.get(m)! < far.get(n)! && hop(t, n, m).result !== "no",
    );
    if (!next) break;
    n = next[0];
    out.push(sq(n));
  }
  return out;
}
