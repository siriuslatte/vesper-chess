// "Tactic or not?": first the student says whether there is anything to win,
// and only then plays it. Quiet positions come from reviewed games, the
// others from the puzzle set and the same games. The rules are in scan.ts.
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, Piece, type Theme as Skin } from "./art";
import { Board } from "./board";
import { Guide } from "./coach";
import { play, sans } from "./game";
import { note } from "./progress";
import {
  cases,
  finished,
  fits,
  readScan,
  session,
  shown,
  verdict,
  type Case,
} from "./scan";
import { Marks } from "./puzzle-side";
import { sound } from "./sound";
import { puzzles } from "./stash";
import type { Study } from "./store";
import { aside, right, unfold, type Kept } from "./tactics";
import { Ends, Rounds, Title, useEnter } from "./vision-bits";
import "./vision.css";
import "./scan.css";
type Props = {
  skin: Skin;
  items: Study[];
  me: string;
  leave: () => void;
  watch: (study: string, ply: number) => void;
  kept: Kept;
  keep: (k: Kept) => void;
};
export function Tactics(props: Props) {
  const [round, again] = useState(0);
  return <Load key={round} {...props} again={() => again(round + 1)} />;
}
const saved = () => readScan(localStorage.getItem("scan"));
function store(next: ReturnType<typeof readScan>) {
  try {
    localStorage.setItem("scan", JSON.stringify(next));
  } catch {}
}
/** Puts a session together. Puzzles of the set may take a moment. */
function Load(props: Props & { again: () => void }) {
  const { items, me, kept, leave } = props,
    [list, setList] = useState<Case[] | "none">();
  useEffect(() => {
    let live = true;
    void (async () => {
      const own = cases(items, me),
        seen = new Set(kept.seen),
        set = new Map<string, Awaited<ReturnType<typeof puzzles>>[0]>();
      // Without a quiet position there is no question, so nothing is asked for.
      for (let i = 0; i < 3 && set.size < 7 && own.some((x) => !x.tactic); i++)
        try {
          for (const p of await puzzles(
            Math.round(kept.rating),
            "",
            new Set([...seen, ...set.keys()]),
          ))
            if (!seen.has(p.id) && fits(p) && unfold(p)) set.set(p.id, p);
        } catch {
          break;
        }
      if (live)
        setList(session(own, [...set.values()], saved().seen) || "none");
    })();
    return () => {
      live = false;
    };
  }, []);
  if (list && list !== "none") return <Round {...props} list={list} />;
  return (
    <section className="lesson loading">
      <Guide />
      <h2>
        {list
          ? "I need more of your games for this. Review a few and come back."
          : "Picking positions…"}
      </h2>
      <button className="outline" onClick={leave}>
        Back
      </button>
    </section>
  );
}
/** "ask" for the question, "play" for the moves, "told" once it is decided. */
type Phase = "ask" | "play" | "told";
function Round({
  skin,
  list,
  leave,
  again,
  watch,
  kept,
  keep,
}: Props & { list: Case[]; again: () => void }) {
  const [at, setAt] = useState(0),
    [phase, setPhase] = useState<Phase>("ask"),
    [step, setStep] = useState(1),
    [own, setOwn] = useState<string>(),
    [marks, mark] = useState<boolean[]>([]),
    [head, setHead] = useState("");
  const now = list[Math.min(at, list.length - 1)],
    over = at >= list.length,
    line = useMemo(() => unfold(now.puzzle)!, [now]),
    total = now.tactic ? now.puzzle.moves.length : 1,
    base = line.history[Math.min(step, total)],
    memory = useRef(kept),
    told = useMemo(() => (phase === "told" ? verdict(now) : ""), [phase, now]);
  const p = useMemo(() => {
    if (!own) return base;
    const q = base.clone();
    play(q, own);
    return q;
  }, [base, own]);
  function decide(ok: boolean, text: string) {
    sound(ok ? "right" : "wrong");
    mark((m) => [...m, ok]);
    setHead(text);
    setPhase("told");
    store(shown(saved(), now.id));
    if (now.set) {
      memory.current = aside(memory.current, now.puzzle, ok);
      keep(memory.current);
      if (ok) note("puzzles");
    }
  }
  function choose(tactic: boolean) {
    if (phase !== "ask" || over) return;
    if (!now.tactic)
      return decide(
        !tactic,
        tactic ? "There is nothing this time" : "Right, nothing there",
      );
    if (!tactic) return decide(false, "There was something");
    sound("move");
    setPhase("play");
  }
  function move(m: string) {
    const expected = now.puzzle.moves[step];
    if (phase !== "play" || step % 2 === 0) return;
    if (m === expected) {
      setStep(step + 1);
      if (step + 1 >= total) decide(true, "Seen and played");
    } else if (right(base, expected, m)) {
      setOwn(m);
      decide(true, "Seen and played");
    } else decide(false, "There is one, but not " + sans(base, [m])[0]);
  }
  // The other side answers by itself.
  useEffect(() => {
    if (phase !== "play" || step % 2 || step >= total) return;
    const t = setTimeout(() => setStep(step + 1), 450);
    return () => clearTimeout(t);
  }, [phase, step]);
  function next() {
    if (at + 1 >= list.length) {
      store(finished(saved(), "tactic", marks.filter(Boolean).length));
      note("drills");
      sound("end");
    }
    setAt(at + 1);
    setPhase("ask");
    setStep(1);
    setOwn(undefined);
    setHead("");
  }
  useEnter(over ? again : phase === "told" ? next : undefined);
  const side = line.white ? "White" : "Black",
    score = marks.filter(Boolean).length,
    ok = marks.at(-1),
    // Which of the two kinds the wrong answers were about.
    jumpy = list.filter((c, i) => !c.tactic && marks[i] === false).length,
    blind = list.filter((c, i) => c.tactic && marks[i] === false).length;
  return (
    <section
      className="lesson vision-round"
      data-drill="tactic"
      data-task={over ? undefined : now.id}
      data-phase={over ? "over" : phase}
    >
      <div className="lesson-board">
        <Board
          key={now.id}
          grid={p.board}
          pos={p}
          theme={skin}
          flip={!line.white}
          last={own || now.puzzle.moves[step - 1]}
          move={phase === "play" && step % 2 ? move : undefined}
          arrows={
            phase === "told" && now.tactic && step < total && !own
              ? [now.puzzle.moves[step]]
              : []
          }
        />
      </div>
      <aside className="lesson-panel">
        <Title title="Tactic or not?" leave={leave} />
        <Marks list={marks} now={!over && phase !== "told"} />
        <div className="lesson-body" aria-live="polite">
          <div className="say">
            <Guide
              mood={
                over
                  ? score >= 0.8 * list.length
                    ? "happy"
                    : "calm"
                  : phase === "told"
                    ? ok
                      ? "happy"
                      : "oops"
                    : "calm"
              }
            />
            <div>
              <h3>
                {over ? (
                  jumpy > blind ? (
                    "You saw ghosts more often than you missed something."
                  ) : blind > jumpy ? (
                    "You missed more than you imagined. Look at checks and captures first."
                  ) : score === list.length ? (
                    "Not one wrong. That is how it is done."
                  ) : (
                    "Even on both sides. Keep at it."
                  )
                ) : phase === "told" ? (
                  head
                ) : (
                  <>
                    <Piece k={line.white ? "K" : "k"} />
                    {phase === "play"
                      ? "Then play it"
                      : side + " to move. Is there a tactic?"}
                  </>
                )}
              </h3>
              {phase === "told" && !over && <p>{told}</p>}
            </div>
          </div>
          {over ? (
            <>
              <div className="scan-total">
                <b>{score}</b>
                <small>of {list.length}</small>
              </div>
              <Rounds values={saved().recent.tactic || []} />
            </>
          ) : (
            phase === "ask" && (
              <div className="scan-ask">
                <button onClick={() => choose(true)}>Tactic</button>
                <button onClick={() => choose(false)}>Nothing</button>
              </div>
            )
          )}
        </div>
        <div className="lesson-actions">
          {over ? (
            <Ends {...{ again, leave }} />
          ) : phase === "told" ? (
            <>
              <button className="primary" onClick={next}>
                Next <Icon name="arrow" />
              </button>
              {now.study && (
                <button
                  className="outline"
                  onClick={() => watch(now.study!, now.ply!)}
                >
                  Open game
                </button>
              )}
            </>
          ) : (
            <button
              className="outline"
              disabled={phase !== "play" || step % 2 === 0}
              onClick={() => decide(false, "Here it is")}
            >
              Solution
            </button>
          )}
        </div>
      </aside>
    </section>
  );
}
