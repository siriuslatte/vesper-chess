// "Tactic or not?": first the student says whether there is anything to win,
// and only then plays it. Quiet positions come from reviewed games, the
// others from the puzzle set and the same games. The rules are in scan.ts.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { parseBoardFen } from "chessops/fen";
import { Icon, type Theme as Skin } from "./art";
import { Board } from "./board";
import { Squares } from "./chart";
import { Guide } from "./coach";
import { play, sans } from "./game";
import { Go, Say, Stage, useKeys } from "./kit";
import { note } from "./progress";
import {
  cases,
  finished,
  fits,
  LENGTH,
  readScan,
  session,
  shown,
  verdict,
  type Case,
} from "./scan";
import { sound } from "./sound";
import { puzzles } from "./stash";
import type { Study } from "./store";
import { aside, right, unfold, type Kept } from "./tactics";
import { Past, Results } from "./vision-bits";
import { Field } from "./vision-board";
type Props = {
  skin: Skin;
  items: Study[];
  me: string;
  leave: () => void;
  /** The rows that lead to the other ways to train. */
  modes: ReactNode;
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
/** The two answers, which wait for the position. */
const Answers = ({ choose }: { choose?: (tactic: boolean) => void }) => (
  <>
    <button disabled={!choose} onClick={() => choose!(false)}>
      Nothing here
    </button>
    <button disabled={!choose} onClick={() => choose!(true)}>
      There is
    </button>
  </>
);
/** Puts a session together. Puzzles of the set may take a moment. */
function Load(props: Props & { again: () => void }) {
  const { skin, items, me, kept, leave, modes } = props,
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
  return list && list !== "none" ? (
    <Round {...props} list={list} />
  ) : (
    <Empty {...{ skin, leave, modes }} waits={!list} />
  );
}
/** White wins a pawn, as Légal did. On the board when there are no others. */
const legal = parseBoardFen(
  "r2qkbnr/ppp2ppp/2np4/4p2b/2B1P3/2N2N1P/PPPP1PP1/R1BQK2R",
).unwrap();
/** While the positions are picked, or when there are not enough of them. */
function Empty({
  skin,
  leave,
  modes,
  waits,
}: Pick<Props, "skin" | "leave" | "modes"> & { waits: boolean }) {
  useKeys({ Escape: leave });
  return (
    <Stage
      name="drill tactic"
      field={
        waits ? <Squares /> : <Field skin={skin} grid={legal} flip={false} />
      }
    >
      <Say
        className={waits ? "waits" : ""}
        title={
          waits ? "Picking positions…" : "I need more of your games for this"
        }
      >
        {waits ? "" : "Review a few and come back."}
      </Say>
      {waits && <Results marks={[]} size={LENGTH} now={false} />}
      <div className="ways">{modes}</div>
      <div className="acts" data-pair={waits || undefined}>
        <button title="All exercises" onClick={leave}>
          Puzzles
        </button>
        {waits && <Answers />}
      </div>
    </Stage>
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
  modes,
  kept,
  keep,
}: Props & { list: Case[]; again: () => void }) {
  const [at, setAt] = useState(0),
    [phase, setPhase] = useState<Phase>("ask"),
    [step, setStep] = useState(1),
    [own, setOwn] = useState<string>(),
    [marks, mark] = useState<boolean[]>([]),
    [head, setHead] = useState(""),
    // At the end, a position that is on the board again.
    [look, setLook] = useState<number>();
  const now = list[look ?? Math.min(at, list.length - 1)],
    over = at >= list.length,
    told = phase === "told" || look !== undefined,
    line = useMemo(() => unfold(now.puzzle)!, [now]),
    total = now.tactic ? now.puzzle.moves.length : 1,
    base = line.history[Math.min(step, total)],
    memory = useRef(kept),
    why = useMemo(() => (told ? verdict(now) : ""), [told, now]);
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
    if (!now.tactic) return decide(!tactic, tactic ? "Not this time" : "Right");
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
  useKeys({ Escape: leave });
  const score = marks.filter(Boolean).length,
    past = over ? saved().recent.tactic : undefined,
    // Which of the two kinds the wrong answers were about.
    jumpy = list.filter((c, i) => !c.tactic && marks[i] === false).length,
    blind = list.filter((c, i) => c.tactic && marks[i] === false).length;
  return (
    <Stage
      name="drill tactic"
      field={
        <div
          className="vision-round"
          data-drill="tactic"
          data-task={over ? undefined : now.id}
          data-phase={over ? "over" : phase}
        >
          {past && past.length > 1 && !told ? (
            <Past values={past} most={LENGTH} />
          ) : (
            <Board
              key={now.id}
              grid={p.board}
              pos={p}
              theme={skin}
              flip={!line.white}
              last={own || now.puzzle.moves[step - 1]}
              move={phase === "play" && step % 2 ? move : undefined}
              arrows={
                told && now.tactic && step < total && !own
                  ? [now.puzzle.moves[step]]
                  : []
              }
            />
          )}
        </div>
      }
    >
      <Say
        who={
          <Guide
            mood={
              over
                ? score >= 0.8 * list.length
                  ? "happy"
                  : "calm"
                : phase === "told"
                  ? marks.at(-1)
                    ? "happy"
                    : "oops"
                  : "calm"
            }
          />
        }
        news={phase === "told" ? at : -1}
        title={
          over ? (
            <>
              {score} <small>of {list.length}</small>
            </>
          ) : phase === "told" ? (
            head
          ) : phase === "play" ? (
            "Then play it"
          ) : (
            (line.white ? "White" : "Black") + " to move"
          )
        }
      >
        {told
          ? why
          : over
            ? jumpy > blind
              ? "You saw ghosts more often than you missed something."
              : blind > jumpy
                ? "You missed more than you imagined. Look at checks and captures first."
                : score === list.length
                  ? "Not one wrong. That is how it is done."
                  : "Even on both sides. Keep at it."
            : phase === "ask" && "Is there something to win?"}
      </Say>
      {over ? (
        <div
          className="track"
          role="group"
          aria-label={score + " of " + list.length + " right"}
        >
          {marks.map((ok, i) => (
            <button
              key={i}
              data-mark={ok ? "right" : "wrong"}
              aria-label={"Position " + (i + 1) + (ok ? ", right" : ", wrong")}
              aria-pressed={i === look}
              onClick={() => setLook(i === look ? undefined : i)}
            >
              <Icon name={ok ? "check" : "close"} />
            </button>
          ))}
        </div>
      ) : (
        <Results marks={marks} size={list.length} now={phase !== "told"} />
      )}
      {/* The best result of this room may be another one at the end. */}
      <div className="ways" key={+over}>
        {modes}
      </div>
      <div className="acts" data-pair={(!over && phase === "ask") || undefined}>
        <button title="All exercises" onClick={leave}>
          Puzzles
        </button>
        {told && now.study && (
          <button onClick={() => watch(now.study!, now.ply!)}>Open game</button>
        )}
        {over ? (
          <Go key="again" eager press={again}>
            Play again
          </Go>
        ) : phase === "told" ? (
          <Go press={next}>Next</Go>
        ) : phase === "play" ? (
          <button
            disabled={step % 2 === 0}
            onClick={() => decide(false, "Here it is")}
          >
            Solution
          </button>
        ) : (
          <Answers choose={choose} />
        )}
      </div>
    </Stage>
  );
}
