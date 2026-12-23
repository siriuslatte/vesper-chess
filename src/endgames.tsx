import { useEffect, useMemo, useRef, useState } from "react";
import type { Chess } from "chessops/chess";
import { Board, Diagram } from "./board";
import { Icon, Piece, type Theme as Skin } from "./art";
import { Guide } from "./coach";
import { legal, makeFen, play, position, sans as write } from "./game";
import type { Table } from "./online";
import { compare } from "./review";
import { defaults, type Query } from "./shared";
import { grade, isDue, when, type Progress } from "./training";
import {
  best,
  ended,
  holds,
  keeps,
  learned,
  lessons,
  levels,
  reply,
  upNext,
  verdictOf,
  type Lesson,
} from "./endings";
import { loadBook, note } from "./progress";
import { sound } from "./sound";
import "./train.css";
const search = (q: Query) => window.desk.search(q, { ...defaults, threads: 4 });
export function Endgames({ skin, start }: { skin: Skin; start?: string }) {
  const [book, setBook] = useState(() => loadBook("endgames"));
  const [open, setOpen] = useState<{ id: string; n: number } | undefined>(() =>
    start && lessons.some((l) => l.id === start)
      ? { id: start, n: 0 }
      : undefined,
  );
  const runs = useRef(0);
  const go = (id: string) => setOpen({ id, n: ++runs.current });
  const lesson = lessons.find((l) => l.id === open?.id);
  if (lesson)
    return (
      <Play
        key={open!.n}
        l={lesson}
        skin={skin}
        old={book[lesson.id]}
        next={upNext(book, lesson.id)}
        leave={() => setOpen(undefined)}
        go={go}
        finish={(mistakes) => {
          const next = {
            ...book,
            [lesson.id]: grade(book[lesson.id], mistakes),
          };
          setBook(next);
          try {
            localStorage.setItem("endgames", JSON.stringify(next));
          } catch {}
          note("endgames");
          return next[lesson.id];
        }}
      />
    );
  const groups = [...new Set(lessons.map((l) => l.group))],
    known = lessons.filter((l) => learned(book[l.id])).length;
  return (
    <section className="openings train">
      <div className="openings-head">
        <h1>Endgames</h1>
        <div className="spacer" />
        <div className="level" title="Lessons played without a mistake">
          <small>Learned</small>
          <b>
            {known} / {lessons.length}
          </b>
        </div>
      </div>
      <div className="train-scroll">
        {groups.map((g) => (
          <div key={g}>
            <h2>{g}</h2>
            <div className="endgame-grid">
              {lessons
                .filter((l) => l.group === g)
                .map((l) => {
                  const p = book[l.id];
                  return (
                    <button key={l.id} onClick={() => go(l.id)}>
                      <Diagram
                        p={position(l.fen)}
                        theme={skin}
                        flip={l.side === "black"}
                      />
                      <span>
                        <b>{l.title}</b>
                        <small>
                          {levels[l.level]} ·{" "}
                          {l.goal === "win" ? "Win" : "Hold the draw"}
                        </small>
                        {p && (
                          <em
                            className={
                              !learned(p) ? "low" : isDue(p) ? "mid" : "high"
                            }
                          >
                            {!learned(p)
                              ? "Try again"
                              : isDue(p)
                                ? "Repeat"
                                : "Learned"}
                          </em>
                        )}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
function Play({
  l,
  skin,
  old,
  next,
  leave,
  go,
  finish,
}: {
  l: Lesson;
  skin: Skin;
  old?: Progress;
  next?: Lesson;
  leave: () => void;
  go: (id: string) => void;
  finish: (mistakes: number) => Progress;
}) {
  const first = useMemo(() => position(l.fen), [l.id]);
  const [history, setHistory] = useState<Chess[]>([first]),
    [moves, setMoves] = useState<string[]>([]),
    [table, setTable] = useState<{ at: number; t?: Table }>(),
    [slips, slip] = useState(0),
    [hint, setHint] = useState(""),
    [said, say] = useState<{ good: boolean; text: string }>(),
    [busy, check] = useState(false),
    [state, setState] = useState<"done" | "failed">(),
    [result, setResult] = useState<Progress>(),
    [exact, setExact] = useState(first.board.occupied.size() <= 7),
    [par, setPar] = useState<number>();
  const held = useRef(0),
    helped = useRef(false),
    alive = useRef(true),
    pending = useRef<Promise<Table | undefined>>(undefined);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const p = history.at(-1)!,
    at = moves.length,
    mine = !state && p.turn === l.side,
    root = { fen: l.fen, moves };
  /** The exact result of a position, as long as the tablebase answers. */
  async function lookup(q: Chess) {
    if (!exact || q.board.occupied.size() > 7) return;
    try {
      return await window.desk.tablebase(makeFen(q.toSetup()));
    } catch {
      if (alive.current) setExact(false);
    }
  }
  function apply(m: string, own: boolean) {
    const q = p.clone();
    play(q, m);
    const all = [...history, q];
    if (own) held.current++;
    setHistory(all);
    setMoves([...moves, m]);
    setHint("");
    const end = ended(l, q, all, held.current);
    if (end) {
      sound(end === "done" ? "right" : "wrong");
      setState(end);
      setResult(
        finish(end === "done" ? slips + +helped.current : Math.max(3, slips)),
      );
    }
  }
  useEffect(() => {
    if (state) return;
    let live = true;
    if (p.turn === l.side) {
      // Known ahead of the move, so the answer to it comes at once.
      const job = lookup(p);
      pending.current = job;
      void job.then((t) => {
        if (!live) return;
        setTable({ at, t });
        if (t?.dtm && par === undefined && l.mate)
          setPar(Math.ceil(Math.abs(t.dtm) / 2) + Math.floor(at / 2));
      });
      return () => {
        live = false;
      };
    }
    const started = performance.now();
    void (async () => {
      const t = await lookup(p);
      let m: string | undefined;
      // In a drawn position the tablebase has no favorite. Stockfish picks
      // the try that asks the most of the defender.
      if (!t || t.verdict === "draw" || t.verdict === "unknown") {
        try {
          const [line] = (
            await search({
              root,
              engine: "sf",
              budget: t ? 60000 : 250000,
              pv: 1,
            })
          ).lines;
          m = line?.pv[0];
        } catch {}
      }
      if (t) m = reply(t, m) || m;
      m ||= legal(p)[0];
      const wait = Math.max(0, 520 - (performance.now() - started));
      setTimeout(() => live && m && apply(m, false), wait);
    })();
    return () => {
      live = false;
    };
  }, [at, state]);
  async function move(m: string) {
    if (!mine || busy) return;
    const san = write(p, [m])[0],
      after = p.clone();
    play(after, m);
    check(true);
    let ok = true,
      only = false,
      losing = false,
      answer = "";
    try {
      const t = table?.at === at ? table.t : await pending.current;
      if (t) {
        const good = t.moves.filter((x) => keeps(l, x.verdict)),
          mineIs = t.moves.find((x) => x.uci === m);
        ok = !mineIs || keeps(l, mineIs.verdict);
        losing = mineIs?.verdict === "loss";
        only = ok && good.length === 1 && t.moves.length > 2;
        if (!ok && !after.isEnd()) {
          const then = await lookup(after),
            r = then && reply(then);
          if (r) answer = write(after, [r])[0];
        }
      } else {
        const judged = await compare(root, m, "sf", 250000, search);
        ok = holds(l, judged.best, judged.actual);
        losing = verdictOf(judged.actual) === "loss";
        if (!ok && judged.actual.pv[1])
          answer = write(after, [judged.actual.pv[1]])[0];
      }
    } catch {}
    if (!alive.current) return;
    check(false);
    if (ok) {
      say(
        only
          ? { good: true, text: san + " is the only move. Well found!" }
          : undefined,
      );
      apply(m, true);
      return;
    }
    sound("wrong");
    slip(slips + 1);
    const lost = losing ? "loses" : "lets the win slip";
    say({
      good: false,
      text: after.isStalemate()
        ? san + " is stalemate. Leave the king a square."
        : san +
          " " +
          lost +
          (answer
            ? ". The answer is " +
              answer +
              (losing ? "." : ", and it is a draw.")
            : ".") +
          " Look again.",
    });
  }
  async function showHint() {
    helped.current = true;
    let m = table?.at === at && table.t ? best(l, table.t) : undefined;
    if (!m) {
      check(true);
      try {
        m = (await search({ root, engine: "sf", budget: 250000, pv: 1 }))
          .lines[0]?.pv[0];
      } catch {}
      if (!alive.current) return;
      check(false);
    }
    if (m) setHint(m);
  }
  const side = l.side === "white" ? "White" : "Black",
    listed = write(first, moves),
    count = Math.ceil(held.current),
    firstMove = first.turn === "white" ? 0 : 1;
  return (
    <section className="lesson">
      <div className="lesson-board">
        <Board
          grid={p.board}
          pos={p}
          theme={skin}
          flip={l.side === "black"}
          last={moves.at(-1)}
          move={mine && !busy ? move : undefined}
          arrows={mine && hint ? [hint] : []}
        />
      </div>
      <aside className="lesson-panel solve">
        <div className="lesson-title">
          <button title="All endgames" onClick={leave}>
            <Icon name="back" />
          </button>
          <h2>{l.title}</h2>
          <span className={"aim " + l.goal}>
            {l.goal === "win" ? "Win" : "Draw"}
          </span>
        </div>
        <div className="lesson-body" aria-live="polite">
          <div className="say">
            <Guide
              mood={
                state === "done"
                  ? "happy"
                  : state === "failed" || (said && !said.good)
                    ? "oops"
                    : "calm"
              }
            />
            <div>
              <h3>
                {state === "done" ? (
                  l.goal === "win" ? (
                    p.isCheckmate() ? (
                      "Checkmate!"
                    ) : (
                      "That’s won"
                    )
                  ) : (
                    "Draw held!"
                  )
                ) : state === "failed" ? (
                  p.isCheckmate() ? (
                    "Checkmate"
                  ) : (
                    "Only a draw"
                  )
                ) : (
                  <>
                    <Piece k={l.side === "white" ? "K" : "k"} />
                    {side} to{" "}
                    {l.goal === "win" ? (l.mate ? "mate" : "win") : "draw"}
                  </>
                )}
              </h3>
              <p>
                {state === "done"
                  ? (l.mate && par
                      ? "Mate in " +
                        count +
                        (count === 1 ? " move" : " moves") +
                        ". Best play needs " +
                        par +
                        ". "
                      : slips
                        ? slips +
                          (slips === 1 ? " slip" : " slips") +
                          " on the way. "
                        : helped.current
                          ? "With a hint. "
                          : "Without a single slip. ") +
                    (result
                      ? "Comes back: " + when(result).toLowerCase() + "."
                      : "")
                  : state === "failed"
                    ? l.goal === "win"
                      ? "The win was there. Try it once more."
                      : "That one got away. Try it once more."
                    : l.idea}
              </p>
            </div>
          </div>
          {said?.text && !state && (
            <p className={"verdict " + (said.good ? "right" : "wrong")}>
              {said.text}
            </p>
          )}
          {!!listed.length && (
            <div className="strip">
              {listed.map((x, i) => (
                <span key={i}>
                  {(i + firstMove) % 2 === 0
                    ? (i + firstMove) / 2 + 1 + ". "
                    : i === 0
                      ? "1... "
                      : ""}
                  {x}
                </span>
              ))}
            </div>
          )}
          {!exact && first.board.occupied.size() <= 7 && (
            <div className="warn">
              <span>No connection. Stockfish is judging the moves.</span>
            </div>
          )}
        </div>
        <div className="lesson-actions">
          {state === "done" ? (
            <>
              {next ? (
                <button
                  className="primary"
                  title={next.title}
                  onClick={() => go(next.id)}
                >
                  Next endgame <Icon name="arrow" />
                </button>
              ) : (
                <button className="primary" onClick={leave}>
                  Done
                </button>
              )}
              <button className="outline" onClick={() => go(l.id)}>
                Again
              </button>
            </>
          ) : state === "failed" ? (
            <>
              <button className="primary" onClick={() => go(l.id)}>
                Try again
              </button>
              <button className="outline" onClick={leave}>
                Back
              </button>
            </>
          ) : (
            <>
              <button
                className="outline"
                disabled={!at}
                onClick={() => go(l.id)}
              >
                Restart
              </button>
              <button
                className="outline"
                disabled={!mine || busy || !!hint}
                onClick={() => void showHint()}
              >
                Hint
              </button>
            </>
          )}
        </div>
      </aside>
    </section>
  );
}
