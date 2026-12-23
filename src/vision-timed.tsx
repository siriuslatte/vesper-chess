// The rounds of board vision that go against the clock.
import { useEffect, useRef, useState } from "react";
import { Board as Grid } from "chessops/board";
import { parseSquare } from "chessops/util";
import { Icon, Piece } from "./art";
import { Guide } from "./coach";
import { sq } from "./game";
import { sound } from "./sound";
import { Field, secs, warmth, type Mark } from "./vision-board";
import {
  Call,
  Dial,
  Ends,
  Figures,
  Rounds,
  Tile,
  Title,
  useEnter,
  Verdict,
  type RoundProps,
} from "./vision-bits";
import {
  heat,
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
/** What the coach says before the clock runs. */
const calls = {
  squares: "I name a square, you click it.",
  colors: "I name a square, you tell me its color.",
  knight: "Take the knight to the flag, the shortest way.",
};
/** One answer of a round. */
type Answer = { square: string; ok: boolean; ms: number };
type Phase = "ready" | "run" | "done";
const mean = (list: number[]) => list.reduce((s, x) => s + x, 0) / list.length;
/** The three rounds that go against the clock. */
export function Timed({
  drill,
  title,
  sight,
  skin,
  flip,
  finish,
  found,
  leave,
  again,
}: RoundProps & {
  drill: Exclude<Drill, "follow">;
  /** A square was found, after so many milliseconds. */
  found: (square: string, ms: number) => void;
}) {
  const [phase, setPhase] = useState<Phase>("ready"),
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
    since = useRef(0),
    clear = useRef<ReturnType<typeof setTimeout>>(undefined),
    pause = useRef(0);
  const right = answers.filter((a) => a.ok).length,
    missed = answers.length - right,
    score = points(
      answers.map((a) => a.ok),
      drill !== "squares",
    ),
    total = useRef(0);
  total.current = score;
  function start() {
    since.current = performance.now();
    setPhase("run");
  }
  useEffect(() => {
    if (phase !== "run") return;
    const from = performance.now(),
      t = setInterval(() => {
        const rest = SECONDS * 1000 - (performance.now() - from);
        tick(Math.max(0, rest));
        if (rest > 0) return;
        clearInterval(t);
        mark({});
        setPhase("done");
        sound("end");
        finish(total.current);
      }, 100);
    return () => clearInterval(t);
  }, [phase]);
  useEffect(() => () => clearTimeout(clear.current), []);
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
    if (phase !== "run" || early()) return;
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
    if (phase !== "run" || now < pause.current || early()) return;
    const ok = isLight(asked[0]) === light;
    answer(asked[0], ok);
    flash({ [asked[0]]: ok ? "good" : "bad" }, ok ? 260 : 800);
    if (ok) return next();
    pause.current = now + 800;
    setTimeout(next, 800);
  }
  function jump(square: string) {
    const now = performance.now();
    if (phase !== "run" || now < pause.current || early()) return;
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
      const done = right + 1,
        fresh = trip(done, way.color, Math.random);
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
    if (drill !== "colors" || phase !== "run") return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      if (!e.repeat) paint(e.key === "ArrowLeft");
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEnter(phase === "ready" ? start : phase === "done" ? again : undefined);
  const grid = Grid.empty(),
    colored = Object.entries(marks)[0];
  if (drill === "knight" && phase !== "ready")
    for (const n of way.pawns)
      grid.set(n, {
        role: "pawn",
        color: way.color === "white" ? "black" : "white",
      });
  // How the round went, square by square.
  const last: Record<string, [number, number]> = {};
  for (const a of answers) if (a.ok) last[a.square] = [1, a.ms];
  const warm = heat({ ...sight, squares: last }),
    longest = answers.reduce<Answer | undefined>(
      (a, b) => (b.ok && b.ms > (a?.ms || 0) ? b : a),
      undefined,
    );
  const rest = Math.ceil(left / 1000);
  const board =
    drill === "colors" && phase !== "done" ? (
      <div className="vision-field vision-halves">
        {[true, false].map((light) => (
          // The right half lights up, and the wrong one if it was taken.
          <button
            key={String(light)}
            aria-label={light ? "Light" : "Dark"}
            className={
              colored
                ? isLight(colored[0]) === light
                  ? "good"
                  : colored[1] === "bad"
                    ? "bad"
                    : ""
                : ""
            }
            style={{ backgroundColor: light ? skin.light : skin.dark }}
            onPointerDown={() => paint(light)}
            onClick={(e) => {
              // A click without a pointer comes from the keyboard.
              if (!e.detail) paint(light);
            }}
          >
            <Icon name={light ? "back" : "next"} size={34} />
          </button>
        ))}
        {phase === "run" && <Call key={asked[0]} text={asked[0]} />}
      </div>
    ) : (
      <Field
        {...{ skin, flip, grid }}
        due={phase === "run"}
        plain={drill === "squares" && phase !== "done"}
        choose={
          phase === "run" ? (drill === "squares" ? find : jump) : undefined
        }
        marks={
          drill === "knight" && phase !== "ready"
            ? { [sq(way.to)]: "goal", ...marks }
            : drill === "colors" && phase === "done"
              ? Object.fromEntries(
                  answers.map((a) => [a.square, a.ok ? "good" : "bad"]),
                )
              : marks
        }
        walker={
          drill === "knight" && phase !== "ready"
            ? { square: sq(at), k: way.color === "white" ? "N" : "n" }
            : undefined
        }
        route={drill === "knight" && phase === "done" ? shortest(way, at) : []}
        tint={
          drill === "squares" && phase === "done"
            ? Object.fromEntries(
                Object.entries(last).map(([k, [, ms]]) => [
                  k,
                  { color: warmth(warm[k] ?? 0.5), text: secs(ms) },
                ]),
              )
            : undefined
        }
      >
        {drill === "squares" && phase === "run" && (
          <Call key={asked[0] + right} text={asked[0]} next={asked[1]} />
        )}
      </Field>
    );
  return (
    <section className="lesson vision-round" data-drill={drill}>
      <div className="lesson-board">
        {board}
        {phase === "ready" && (
          <button className="vision-start" aria-label="Start" onClick={start}>
            <Icon name="play" size={46} />
          </button>
        )}
      </div>
      <aside className="lesson-panel">
        <Title {...{ title, leave }} />
        <div className="lesson-body" aria-live="polite">
          {phase === "ready" && (
            <div className="say">
              <Guide />
              <h3>{calls[drill]}</h3>
            </div>
          )}
          {phase === "done" ? (
            <Dial {...{ score }} />
          ) : (
            <Dial {...{ score }} share={left / SECONDS / 1000} low={rest <= 10}>
              {Math.floor(rest / 60)}:{String(rest % 60).padStart(2, "0")}
            </Dial>
          )}
          {phase === "done" ? (
            <Verdict
              best={score > before}
              none={!right}
              text={
                !right
                  ? "Try again."
                  : drill === "squares" && right > 7
                    ? "You looked for " + longest!.square + " the longest."
                    : !missed
                      ? "Not a single miss."
                      : ""
              }
            />
          ) : (
            said && (
              <div className="say">
                <Guide mood="oops" />
                <h3>{said}</h3>
              </div>
            )
          )}
          {phase === "run" && drill === "knight" && !said && (
            <div className="vision-hops" aria-label={way.hops + " hops"}>
              {Array.from({ length: way.hops }, (_, i) => (
                <i
                  key={i}
                  className={
                    i < way.hops - (hopsTo(way).get(at) || 0) ? "on" : ""
                  }
                >
                  <Piece k="N" />
                </i>
              ))}
            </div>
          )}
          {phase !== "ready" && (
            <>
              <Figures
                list={[
                  [
                    "Best",
                    Math.max(before, phase === "done" ? score : 0) || "–",
                  ],
                  ["Missed", missed],
                  [
                    "Average",
                    right
                      ? secs(
                          mean(answers.filter((a) => a.ok).map((a) => a.ms)),
                        ) + " s"
                      : "–",
                  ],
                ]}
              />
              <div className="vision-log">
                {answers
                  .slice(-28)
                  .reverse()
                  .map((a, i) => (
                    <Tile
                      key={answers.length - i}
                      square={a.square}
                      skin={skin}
                      ok={a.ok}
                    />
                  ))}
              </div>
            </>
          )}
          {phase !== "run" && <Rounds values={sight.recent[drill] || []} />}
        </div>
        <div className="lesson-actions">
          {phase === "ready" ? (
            <button className="primary" autoFocus onClick={start}>
              <Icon name="play" /> Start
            </button>
          ) : phase === "run" ? (
            <button className="outline" onClick={again}>
              Restart
            </button>
          ) : (
            <Ends {...{ again, leave }} />
          )}
        </div>
      </aside>
    </section>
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
