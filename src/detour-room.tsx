// Practice against an opponent who leaves the learned line. The student plays
// the line until the other side does something else that people really play,
// and then answers a few moves without it. The choices are made in detour.ts.
import { useEffect, useMemo, useRef, useState } from "react";
import type { Chess } from "chessops/chess";
import replyData from "../assets/replies.json";
import { Icon, type Theme } from "./art";
import { Board } from "./board";
import { Guide } from "./coach";
import { answer, detours, pick, sensible, type Detour as Turn } from "./detour";
import { INITIAL_FEN, legal, play, sans as write } from "./game";
import { boardNote, noteAt } from "./lessons";
import { note as count } from "./progress";
import { Marks } from "./puzzle-side";
import { compare, quality, type Row } from "./review";
import { ScoreSheet } from "./score";
import { defaults, type Query } from "./shared";
import { sound } from "./sound";
import { after } from "./sense";
import { plain, talk } from "./talk";
import {
  courseFor,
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
    [said, say] = useState<{ good: boolean; text: string }>(),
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
        say({ good: false, text: "Your line goes " + line.sans[ply] + "." });
      }
      return;
    }
    const good = (text: string) => {
      say({ good: true, text });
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
        text:
          "Not " +
          san +
          ". " +
          plain(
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
      good(san + ". I cannot check that one right now.");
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
  return (
    <section className="lesson" data-detour={turn.san} data-ply={turn.ply}>
      <div className="lesson-board">
        <Board
          grid={p.board}
          pos={p}
          theme={theme}
          flip={side === "black"}
          last={ucis.at(-1)}
          move={mine && !busy && legal(p).length ? move : undefined}
          arrows={mine && best ? [best] : []}
        />
      </div>
      <aside className="lesson-panel">
        <div className="lesson-title">
          <button title="Back to the opening" onClick={leave}>
            <Icon name="back" />
          </button>
          <h2>{line.drill.name}</h2>
        </div>
        <Marks list={marks} now={!over} />
        <div className="lesson-body" aria-live="polite">
          {over ? (
            <div className="say">
              <Guide mood={clean === marks.length ? "wow" : "happy"} />
              <div>
                <h3>
                  {!marks.length
                    ? "That is as far as I can take it"
                    : clean === marks.length
                      ? "You knew what to do without the book"
                      : clean + " of " + marks.length + " at the first try"}
                </h3>
                <p>
                  {Math.round(100 * turn.share)}% play {turn.san} here instead
                  of {line.sans[turn.ply]}.
                </p>
              </div>
            </div>
          ) : (
            <>
              {said?.text && (
                <p className={"verdict " + (said.good ? "right" : "wrong")}>
                  {said.text}
                </p>
              )}
              {mine && (
                <div className="say">
                  <Guide mood={ply === turn.ply + 1 ? "oops" : "calm"} />
                  <div>
                    <h3>
                      {busy
                        ? "Let me look at that…"
                        : ply === turn.ply + 1
                          ? foe + " leaves your line with " + turn.san
                          : "Your move"}
                    </h3>
                    {ply === turn.ply + 1 && !busy && <p>{note}</p>}
                  </div>
                </div>
              )}
            </>
          )}
          <ScoreSheet
            className="lesson-moves"
            first={line.history[0]}
            count={ply}
            cell={(i) => (
              <b data-last={i === ply - 1 || undefined}>{sans[i]}</b>
            )}
          />
        </div>
        <div className="lesson-actions">
          {over ? (
            <>
              <button className="primary" onClick={again}>
                Another one <Icon name="arrow" />
              </button>
              <button className="outline" onClick={() => analyze(sans)}>
                Analyze
              </button>
            </>
          ) : (
            <button
              className="outline"
              disabled={!mine || busy || !!best}
              onClick={async () => {
                if (!out) return setBest(line.ucis[ply]);
                check(true);
                let m: string | undefined;
                try {
                  m = (
                    await search({ root, engine: "sf", budget: 200000, pv: 1 })
                  ).lines[0]?.pv[0];
                } catch {}
                if (!alive.current) return;
                check(false);
                slip(slips + 1);
                setBest(m);
              }}
            >
              Show move
            </button>
          )}
        </div>
      </aside>
    </section>
  );
}
