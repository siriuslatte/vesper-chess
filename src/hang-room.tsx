// "What hangs here?": positions against the clock, in which the student
// clicks every piece that hangs. The positions come from scan.ts.
import { useEffect, useMemo, useRef, useState } from "react";
import { parseSquare } from "chessops/util";
import { Icon, type Theme as Skin } from "./art";
import { Diagram } from "./board";
import { Guide } from "./coach";
import { sq } from "./game";
import { note } from "./progress";
import { finished, readScan, shown, spots, why, type Spot } from "./scan";
import { sound } from "./sound";
import type { Study } from "./store";
import { points } from "./vision";
import { Field, type Mark } from "./vision-board";
import {
  Dial,
  Ends,
  Figures,
  Rounds,
  Title,
  useEnter,
  Verdict,
} from "./vision-bits";
import "./vision.css";
import "./scan.css";
const LONG = 90000,
  /** How long a position stays once everything in it is found. */
  PAUSE = 450;
type Phase = "ready" | "run" | "told" | "done";
type Missed = { spot: Spot; left: number[] };
type Props = {
  skin: Skin;
  items: Study[];
  me: string;
  leave: () => void;
  watch: (study: string, ply: number) => void;
};
export function Hangs(props: Props) {
  const [round, again] = useState(0);
  return <Round key={round} {...props} again={() => again(round + 1)} />;
}
function Round({
  skin,
  items,
  me,
  leave,
  watch,
  again,
}: Props & { again: () => void }) {
  const kept = useRef(readScan(localStorage.getItem("scan"))),
    before = useRef(kept.current.best.hangs || 0).current,
    list = useMemo(() => spots(items, me, kept.current.seen), []);
  const [phase, setPhase] = useState<Phase>("ready"),
    [left, setLeft] = useState(LONG),
    [at, setAt] = useState(0),
    [found, setFound] = useState<number[]>([]),
    [bad, setBad] = useState<number>(),
    [answers, setAnswers] = useState<boolean[]>([]),
    [missed, setMissed] = useState<Missed[]>([]),
    [look, setLook] = useState<Missed>(),
    [said, say] = useState("");
  const later = useRef<ReturnType<typeof setTimeout>>(undefined),
    score = points(answers, true),
    total = useRef(0),
    begun = useRef(0),
    spot = look?.spot || list[Math.min(at, list.length - 1)],
    rest = Math.ceil(left / 1000);
  total.current = score;
  function keep(next: typeof kept.current) {
    kept.current = next;
    try {
      localStorage.setItem("scan", JSON.stringify(next));
    } catch {}
  }
  useEffect(() => () => clearTimeout(later.current), []);
  // The clock stands still while the coach explains.
  useEffect(() => {
    if (phase !== "run") return;
    const from = performance.now(),
      t = setInterval(() => {
        const now = left - (performance.now() - from);
        setLeft(Math.max(0, now));
        if (now > 0) return;
        clearInterval(t);
        end();
      }, 100);
    return () => clearInterval(t);
  }, [phase]);
  function end() {
    clearTimeout(later.current);
    setPhase("done");
    setFound([]);
    setBad(undefined);
    say("");
    sound("end");
    keep(finished(kept.current, "hangs", total.current));
    note("drills");
  }
  function next() {
    setFound([]);
    setBad(undefined);
    say("");
    if (at + 1 >= list.length) return end();
    setAt(at + 1);
    setPhase("run");
  }
  function start() {
    begun.current = performance.now();
    keep(shown(kept.current, spot.id));
    setPhase("run");
  }
  useEffect(() => {
    if (at) keep(shown(kept.current, spot.id));
  }, [at]);
  function click(square: string) {
    const s = parseSquare(square)!;
    if (
      phase !== "run" ||
      // The second half of a double click on the start is no answer.
      performance.now() - begun.current < 300 ||
      found.length === spot.hangs.length ||
      found.includes(s) ||
      !spot.p.board.has(s) ||
      spot.p.board.getRole(s) === "king"
    )
      return;
    const ok = spot.hangs.includes(s);
    setAnswers((a) => [...a, ok]);
    if (!ok) {
      sound("wrong");
      setBad(s);
      say(why(spot.p, s, spot.side));
      return;
    }
    const all = [...found, s];
    setFound(all);
    setBad(undefined);
    say("");
    sound("move");
    if (all.length === spot.hangs.length)
      later.current = setTimeout(next, PAUSE);
  }
  /** Shows what is still there. Whoever has seen everything never gets here. */
  function giveUp() {
    if (phase !== "run" || found.length === spot.hangs.length) return;
    const gone = spot.hangs.filter((s) => !found.includes(s));
    sound("wrong");
    setAnswers((a) => [...a, false]);
    setMissed((m) => [...m, { spot, left: gone }]);
    setBad(undefined);
    say(gone.map((s) => why(spot.p, s, spot.side)).join(" "));
    setPhase("told");
  }
  useEnter(
    phase === "ready"
      ? start
      : phase === "told"
        ? next
        : phase === "done"
          ? again
          : undefined,
  );
  const hidden = phase === "ready",
    marks: Record<string, Mark> = {};
  for (const s of found) marks[sq(s)] = "good";
  if (bad !== undefined) marks[sq(bad)] = "bad";
  const open = look || (phase === "told" ? missed.at(-1) : undefined);
  for (const s of open?.left || []) marks[sq(s)] = "here";
  const right = answers.filter(Boolean).length;
  return (
    <section
      className="lesson vision-round"
      data-drill="hangs"
      data-spot={spot.id}
    >
      <div className="lesson-board">
        <Field
          key={spot.id}
          {...{ skin, marks }}
          grid={spot.p.board}
          flip={spot.side === "black"}
          blind={hidden}
          due={phase === "run"}
          choose={phase === "run" ? click : undefined}
        />
        {hidden && (
          <button className="vision-start" aria-label="Start" onClick={start}>
            <Icon name="play" size={46} />
          </button>
        )}
      </div>
      <aside className="lesson-panel">
        <Title title="What hangs here?" leave={leave} />
        <div className="lesson-body" aria-live="polite">
          {phase === "ready" && (
            <div className="say">
              <Guide />
              <h3>Click every piece that hangs, yours and theirs.</h3>
            </div>
          )}
          <Dial
            score={score}
            share={phase === "done" ? 1 : left / LONG}
            low={phase !== "done" && rest <= 10}
          >
            {phase !== "done" &&
              Math.floor(rest / 60) + ":" + String(rest % 60).padStart(2, "0")}
          </Dial>
          {phase === "done" && !look && (
            <Verdict best={score > before} none={!right} text="" />
          )}
          {(look || said) && (
            <div className="say">
              <Guide mood={look ? "calm" : "oops"} />
              <p>
                {look
                  ? look.left
                      .map((s) => why(look.spot.p, s, look.spot.side))
                      .join(" ")
                  : said}
              </p>
            </div>
          )}
          {phase !== "ready" && (
            <Figures
              list={[
                ["Best", Math.max(before, phase === "done" ? score : 0) || "–"],
                ["Found", right],
                ["Boards", at + +(phase === "done" || phase === "told")],
              ]}
            />
          )}
          {phase === "done" && !!missed.length && (
            <div className="scan-cards">
              {missed.slice(-6).map((m) => (
                <button
                  key={m.spot.id}
                  aria-label="What you missed"
                  aria-pressed={look === m}
                  onClick={() => setLook(m)}
                >
                  <Diagram
                    p={m.spot.p}
                    theme={skin}
                    flip={m.spot.side === "black"}
                    marks={m.left.map(sq)}
                  />
                </button>
              ))}
            </div>
          )}
          {(phase === "ready" || (phase === "done" && !missed.length)) && (
            <Rounds values={kept.current.recent.hangs || []} />
          )}
        </div>
        <div className="lesson-actions">
          {phase === "ready" ? (
            <button className="primary" autoFocus onClick={start}>
              <Icon name="play" /> Start
            </button>
          ) : phase === "run" ? (
            <button className="outline" onClick={giveUp}>
              I see no more
            </button>
          ) : phase === "told" ? (
            <button className="primary" autoFocus onClick={next}>
              Next <Icon name="arrow" />
            </button>
          ) : (
            <>
              <Ends {...{ again, leave }} />
              {look?.spot.study && (
                <button
                  className="outline"
                  onClick={() => watch(look.spot.study!, look.spot.ply!)}
                >
                  Open game
                </button>
              )}
            </>
          )}
        </div>
      </aside>
    </section>
  );
}
