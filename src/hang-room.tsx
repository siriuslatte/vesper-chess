// "What hangs here?": positions against the clock, in which the student
// clicks every piece that hangs. The positions come from scan.ts.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { makePiece } from "chessops/fen";
import { parseSquare } from "chessops/util";
import type { Theme as Skin } from "./art";
import { Guide } from "./coach";
import { Man } from "./figures";
import { sq } from "./game";
import { Row, Rows, Say, Stage, useKeys } from "./kit";
import { note } from "./progress";
import { finished, readScan, shown, spots, why, type Spot } from "./scan";
import { sound } from "./sound";
import type { Study } from "./store";
import { points } from "./vision";
import { Clock, Past, Results, useVerdict } from "./vision-bits";
import { Field, type Mark } from "./vision-board";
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
  /** The rows that lead to the other ways to train. */
  modes: ReactNode;
  watch: (study: string, ply: number) => void;
};
export function Hangs(props: Props) {
  const [round, again] = useState(0);
  return (
    <Round
      key={round}
      {...props}
      first={!round}
      again={() => again(round + 1)}
    />
  );
}
const counts = ["No", "One", "Two", "Three", "Four"];
/** "Knight on f5", or two of them. More are only counted. */
const named = ({ spot, left }: Missed) => {
  const list = left.map((s) => spot.p.board.getRole(s) + " on " + sq(s)),
    text =
      list.length > 2
        ? list[0] + " and " + (list.length - 1) + " more"
        : list.join(", ");
  return text[0].toUpperCase() + text.slice(1);
};
const reasons = ({ spot, left }: Missed) =>
  left.map((s) => why(spot.p, s, spot.side)).join(" ");
function Round({
  skin,
  items,
  me,
  leave,
  watch,
  modes,
  first,
  again,
}: Props & {
  /** It waits for the student. The next ones begin at once. */
  first: boolean;
  again: () => void;
}) {
  const kept = useRef(readScan(localStorage.getItem("scan"))),
    before = useRef(kept.current.best.hangs || 0).current,
    list = useMemo(() => spots(items, me, kept.current.seen), []),
    last = list.length - 1;
  const [phase, setPhase] = useState<Phase>(first ? "ready" : "run"),
    [left, setLeft] = useState(LONG),
    [at, setAt] = useState(0),
    [found, setFound] = useState<number[]>([]),
    [bad, setBad] = useState<number>(),
    [answers, setAnswers] = useState<boolean[]>([]),
    // Whether everything was found, for each position.
    [boards, setBoards] = useState<boolean[]>([]),
    [missed, setMissed] = useState<Missed[]>([]),
    [look, setLook] = useState<Missed>(),
    [said, say] = useState("");
  const later = useRef<ReturnType<typeof setTimeout>>(undefined),
    score = points(answers, true),
    total = useRef(0),
    begun = useRef(performance.now()),
    playing = phase !== "ready",
    past = kept.current.recent.hangs,
    // One round alone has nothing to be compared with.
    few = (past?.length || 0) < 2,
    done = phase === "done",
    open =
      phase === "told"
        ? missed.at(-1)
        : done
          ? look || (few ? missed[0] : undefined)
          : undefined,
    // Before the first rounds the last position shows what is meant.
    spot = (done && open?.spot) || list[playing ? Math.min(at, last) : last],
    right = answers.filter(Boolean).length,
    verdict = useVerdict(score > before, !score);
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
    setPhase("run");
  }
  useEffect(() => {
    if (playing) keep(shown(kept.current, spot.id));
  }, [at, playing]);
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
    if (all.length < spot.hangs.length) return;
    setBoards((b) => [...b, true]);
    later.current = setTimeout(next, PAUSE);
  }
  /** Shows what is still there. Whoever has seen everything never gets here. */
  function giveUp() {
    if (phase !== "run" || found.length === spot.hangs.length) return;
    sound("wrong");
    setAnswers((a) => [...a, false]);
    setBoards((b) => [...b, false]);
    setMissed((m) => [
      ...m,
      { spot, left: spot.hangs.filter((s) => !found.includes(s)) },
    ]);
    setBad(undefined);
    say("");
    setPhase("told");
  }
  useKeys({
    Escape: leave,
    Enter: { ready: start, run: undefined, told: next, done: again }[phase],
  });
  const marks: Record<string, Mark> = {};
  for (const s of found) marks[sq(s)] = "good";
  if (bad !== undefined) marks[sq(bad)] = "bad";
  for (const s of playing ? open?.left || [] : spot.hangs)
    marks[sq(s)] = "here";
  const hidden = spot.hangs.length - found.length,
    board =
      !few && (!playing || (done && !open)) ? (
        <Past values={past} />
      ) : (
        <Field
          key={spot.id}
          {...{ skin, marks }}
          grid={spot.p.board}
          flip={spot.side === "black"}
          due={phase === "run"}
          choose={phase === "run" ? click : undefined}
        />
      );
  return (
    <Stage
      name="drill hangs"
      field={
        <div
          className="vision-round"
          data-drill="hangs"
          data-spot={spot.id}
          data-phase={phase}
        >
          {playing ? (
            board
          ) : (
            <button
              className="vision-start"
              aria-label="Start"
              tabIndex={-1}
              onClick={start}
            >
              {board}
            </button>
          )}
        </div>
      }
    >
      <Say
        who={
          <Guide
            mood={
              said || phase === "told"
                ? "oops"
                : done && score > before
                  ? "happy"
                  : "calm"
            }
          />
        }
        title={
          phase === "ready" ? (
            "Tap every piece that hangs"
          ) : phase === "told" ? (
            open!.left.length > 1 ? (
              "Here they are"
            ) : (
              "Here it is"
            )
          ) : done ? (
            <>
              {score} <small>{score === 1 ? "point" : "points"}</small>
            </>
          ) : !hidden ? (
            "All found"
          ) : found.length ? (
            counts[hidden] + " more"
          ) : (
            counts[hidden] + (hidden > 1 ? " pieces hang" : " piece hangs")
          )
        }
      >
        <p aria-live="polite">
          {done && !look
            ? verdict +
              (missed.length
                ? ""
                : " " +
                  right +
                  " found on " +
                  (at + 1) +
                  (at ? " boards." : " board.") +
                  (score > before || !before
                    ? ""
                    : " Your best is " + before + "."))
            : open
              ? reasons(open)
              : phase === "ready"
                ? "Yours and theirs."
                : said || (!found.length && "Both sides count.")}
        </p>
        {done && !look && open && <p>{reasons(open)}</p>}
      </Say>
      {!done && (
        <Clock
          small
          left={left}
          of={LONG}
          score={playing ? score : undefined}
          unit="point"
          still={phase === "told"}
        />
      )}
      {done && !!missed.length && (
        <Rows label="This round">
          {!!right && <Row lead={right}>Found</Row>}
          <Row lead={at + 1}>{at ? "Boards" : "Board"}</Row>
          {before > score && <Row lead={before}>Best</Row>}
        </Rows>
      )}
      <Results marks={boards} now={phase === "run" && !!hidden} />
      {/* The best result of this room may be another one at the end. */}
      <div className="ways" key={+done}>
        {done && missed.length ? (
          <Rows tall={missed.length < 4} label="What you missed">
            {missed.slice(-6).map((m) => (
              <Row
                key={m.spot.id}
                lead={<Man k={makePiece(m.spot.p.board.get(m.left[0])!)} />}
                on={open === m}
                press={() => setLook(look === m ? undefined : m)}
              >
                <span className="bad">{named(m)}</span>
              </Row>
            ))}
          </Rows>
        ) : (
          modes
        )}
      </div>
      <div className="acts">
        <button title="All exercises" onClick={leave}>
          Puzzles
        </button>
        {phase === "ready" ? (
          <button className="go" autoFocus onClick={start}>
            Start
          </button>
        ) : phase === "run" ? (
          <button onClick={giveUp}>Solution</button>
        ) : phase === "told" ? (
          <button className="go" autoFocus onClick={next}>
            Next
          </button>
        ) : (
          <>
            {open?.spot.study && (
              <button onClick={() => watch(open.spot.study!, open.spot.ply!)}>
                Open game
              </button>
            )}
            <button className="go" autoFocus onClick={again}>
              Play again
            </button>
          </>
        )}
      </div>
    </Stage>
  );
}
