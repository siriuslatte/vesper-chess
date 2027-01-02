// Practice against an opponent who leaves the learned line. The student plays
// the line until the other side does something else that people really play,
// and then answers a few moves without it. The choices are made in detour.ts.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Chess } from "chessops/chess";
import replyData from "../assets/replies.json";
import { Icon, type Theme } from "./art";
import { Board } from "./board";
import { Guide } from "./coach";
import { answer, detours, pick, sensible, type Detour as Turn } from "./detour";
import { INITIAL_FEN, legal, play, sans as write } from "./game";
import { Rest, Say, Stage, Track, useKeys, type Mark } from "./kit";
import { boardNote, noteAt } from "./lessons";
import { note as count } from "./progress";
import { compare, quality, type Row } from "./review";
import { ScoreSheet, turn as unit } from "./score";
import { defaults, type Query } from "./shared";
import { sound } from "./sound";
import { after } from "./sense";
import { plain, talk } from "./talk";
import {
  courseFor,
  spelled,
  type Drill,
  type Lesson,
  type Replies,
  type Side,
} from "./training";
const replies = replyData as unknown as Replies;
const search = (q: Query) => window.desk.search(q, { ...defaults, threads: 4 });
/** Answers of the student after the surprise. */
const ANSWERS = 3,
  /** Moves of the line the student still plays before it. */
  BEFORE = 2;
export type Known = Pick<Lesson, "history" | "sans" | "ucis"> & {
  drill: Drill;
  nodes?: Lesson["nodes"];
};
export const surprises = (line: Known, side: Side) =>
  detours(replies, line, side);
/** What was said last stays while the other side moves. */
export function useLast<T>(now: T | undefined) {
  const last = useRef(now);
  if (now !== undefined) last.current = now;
  return last.current;
}
/** The moves so far, with the latest ones in sight. */
export function Moves({ first, sans }: { first: Chess; sans: string[] }) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    list.current!.scrollTop = list.current!.scrollHeight;
  }, [sans.length]);
  return (
    <Rest className="moves" label="Moves" unit={unit} ref={list}>
      <ScoreSheet
        first={first}
        count={sans.length}
        cell={(i) => (
          <span aria-current={i === sans.length - 1 || undefined}>
            {sans[i]}
          </span>
        )}
      />
    </Rest>
  );
}
/** How each answer went, with the next one in a frame. */
export const Steps = ({ marks, label }: { marks: Mark[]; label: string }) => (
  <Track marks={marks} label={label}>
    {(i) =>
      (marks[i] === "right" || marks[i] === "wrong") && (
        <Icon name={marks[i] === "right" ? "check" : "close"} />
      )
    }
  </Track>
);
/** What was good or not about a move: the move itself, and the reason. */
export type Word = { good: boolean; head: string; text: string };
export const Verdict = ({ good, head, text }: Word) => (
  <p className={"verdict " + (good ? "right" : "wrong")}>
    <b className={good ? "good" : "bad"}>{head}</b> {text}
  </p>
);
type Props = {
  line: Known;
  theme: Theme;
  leave: () => void;
  analyze: (sans: string[]) => void;
};
export function Detour(props: Props) {
  const had = useRef<Turn[]>([]),
    [round, again] = useState(0);
  const turn = useMemo(() => {
    const list = surprises(props.line, props.line.drill.side),
      next = pick(list, had.current)!;
    // Once all of them were played, they start over.
    if (had.current.length >= list.length) had.current = [];
    had.current.push(next);
    return next;
  }, [round]);
  return (
    <Round key={round} {...props} turn={turn} again={() => again(round + 1)} />
  );
}
function Round({
  line,
  theme,
  leave,
  analyze,
  turn,
  again,
}: Props & { turn: Turn; again: () => void }) {
  const side = line.drill.side,
    course = courseFor(line.drill),
    // The moves before the last few are on the board already.
    start = Math.max(0, turn.ply - 2 * BEFORE);
  const [history, setHistory] = useState<Chess[]>(() =>
      line.history.slice(0, start + 1),
    ),
    [ucis, setUcis] = useState(() => line.ucis.slice(0, start)),
    [sans, setSans] = useState(() => line.sans.slice(0, start)),
    [marks, mark] = useState<boolean[]>([]),
    [slips, slip] = useState(0),
    [best, setBest] = useState<string>(),
    [said, say] = useState<Word>(),
    [busy, check] = useState(false),
    [short, cut] = useState(false);
  const alive = useRef(true),
    ply = ucis.length,
    p = history[ply],
    out = ply > turn.ply,
    over = short || marks.length >= ANSWERS || p.isEnd(),
    mine = !over && p.turn === side,
    foe = side === "white" ? "Black" : "White",
    root = { fen: INITIAL_FEN, moves: ucis };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  function apply(m: string) {
    const q = p.clone(),
      san = play(q, m);
    setHistory([...history, q]);
    setUcis([...ucis, m]);
    setSans([...sans, san]);
    setBest(undefined);
    slip(0);
  }
  // The other side: the line, then the surprise, then what people play.
  useEffect(() => {
    if (over || mine) return;
    let live = true;
    const from = performance.now();
    void (async () => {
      let m =
        ply < turn.ply
          ? line.ucis[ply]
          : ply === turn.ply
            ? turn.uci
            : answer(replies, p);
      if (!m)
        try {
          m = (await search({ root, engine: "sf", budget: 120000, pv: 1 }))
            .lines[0]?.pv[0];
        } catch {}
      setTimeout(
        () => {
          if (!live) return;
          // Without the engine nobody can go on for the other side.
          if (m) apply(m);
          else cut(true);
        },
        Math.max(0, 650 - (performance.now() - from)),
      );
    })();
    return () => {
      live = false;
    };
  }, [ply, over]);
  const ended = useRef(false);
  useEffect(() => {
    if (!over || ended.current) return;
    ended.current = true;
    sound("right");
    count("drills");
  }, [over]);
  async function move(m: string) {
    if (!mine || busy) return;
    const [san] = write(p, [m]);
    if (!out) {
      if (m === line.ucis[ply]) {
        say(undefined);
        apply(m);
      } else {
        sound("wrong");
        setBest(line.ucis[ply]);
        say({
          good: false,
          head: "Your line goes " + line.sans[ply] + ".",
          text: "",
        });
      }
      return;
    }
    const good = (text: string, head = san + ".") => {
      say({ good: true, head, text });
      mark([...marks, !slips]);
      apply(m);
    };
    const words = () => {
      const q = p.clone();
      play(q, m);
      return (
        noteAt(q, san, side, course) || boardNote(p, [m], sans.at(-1), side)
      );
    };
    if (sensible(replies, p, m)) return good(words());
    check(true);
    try {
      const judged = await compare(root, m, "sf", 200000, search);
      if (!alive.current) return;
      check(false);
      if (judged.loss <= 0.05) return good(words());
      const row: Row = {
        ...judged,
        i: ply,
        white: p.turn === "white",
        engine: "sf",
        budget: 200000,
        label: quality(judged.loss, defaults.cuts),
        refined: true,
        phase: "Opening",
        tags: [],
        marks: [],
      };
      sound("wrong");
      slip(slips + 1);
      if (slips) setBest(judged.best.pv[0]);
      say({
        good: false,
        head: "Not " + san + ".",
        text: plain(
          talk({
            p,
            r: row,
            prev: sans.at(-1),
            you: p.turn,
            mode: "short",
          }).why,
        ),
      });
    } catch {
      if (!alive.current) return;
      check(false);
      // A move nobody could judge is no mistake.
      good("I cannot check that one right now.");
    }
  }
  const clean = marks.filter(Boolean).length,
    note = useMemo(
      () =>
        noteAt(
          after(line.history[turn.ply], turn.uci),
          turn.san,
          side,
          course,
        ) ||
        boardNote(
          line.history[turn.ply],
          [turn.uci],
          line.sans[turn.ply - 1],
          side,
        ),
      [turn],
    );
  const met = mine && ply === turn.ply + 1,
    title = useLast(
      over
        ? !marks.length
          ? "That is as far as I can take it"
          : clean === marks.length
            ? "You knew what to do without the book"
            : clean + " of " + marks.length + " at the first try"
        : busy
          ? "Let me look at that…"
          : met
            ? foe + " leaves your line with " + turn.san
            : mine
              ? "Your move"
              : undefined,
    );
  useKeys({ Escape: leave, Enter: over ? again : undefined });
  async function show() {
    if (!out) return setBest(line.ucis[ply]);
    check(true);
    let m: string | undefined;
    try {
      m = (await search({ root, engine: "sf", budget: 200000, pv: 1 })).lines[0]
        ?.pv[0];
    } catch {}
    if (!alive.current) return;
    check(false);
    slip(slips + 1);
    setBest(m);
  }
  return (
    <Stage
      name="openings drill"
      field={
        <Board
          grid={p.board}
          pos={p}
          theme={theme}
          flip={side === "black"}
          last={ucis.at(-1)}
          move={mine && !busy && legal(p).length ? move : undefined}
          arrows={mine && best ? [best] : []}
        />
      }
    >
      <Say
        who={
          <Guide
            mood={
              over
                ? clean === marks.length
                  ? "wow"
                  : "happy"
                : busy
                  ? "think"
                  : met || said?.good === false
                    ? "oops"
                    : "calm"
            }
          />
        }
        title={title || ""}
        news={title}
        foot={spelled(line.drill.name)}
      >
        <div aria-live="polite">
          {over ? (
            <p>
              {Math.round(100 * turn.share)}% play {turn.san} here instead of{" "}
              {line.sans[turn.ply]}.
            </p>
          ) : (
            <>
              {said && <Verdict {...said} />}
              {met && !busy && <p>{note}</p>}
            </>
          )}
        </div>
      </Say>
      <div data-detour={turn.san} data-ply={turn.ply}>
        <Steps
          marks={Array.from({ length: ANSWERS }, (_, i): Mark =>
            marks[i] === undefined
              ? i === marks.length && out && !over
                ? "now"
                : ""
              : marks[i]
                ? "right"
                : "wrong",
          )}
          label={clean + " of " + marks.length + " right"}
        />
      </div>
      <Moves first={line.history[0]} sans={sans} />
      <div className="acts">
        <button aria-label="Back to the opening" onClick={leave}>
          Opening
        </button>
        {over ? (
          <>
            <button onClick={() => analyze(sans)}>Analyze</button>
            <button className="go" onClick={again}>
              Another one
            </button>
          </>
        ) : (
          <button disabled={!mine || busy || !!best} onClick={show}>
            Show move
          </button>
        )}
      </div>
    </Stage>
  );
}
