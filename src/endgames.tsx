import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Chess } from "chessops/chess";
import { Board, Diagram } from "./board";
import { Icon, Piece, type Theme as Skin } from "./art";
import { Guide } from "./coach";
import { EndgameList, Pips, wide } from "./endgame-list";
import { legal, makeFen, play, position, sans as write } from "./game";
import type { Table } from "./online";
import { Cell } from "./puzzle-side";
import { compare } from "./review";
import { defaults, type Query } from "./shared";
import { grade, when, type Book, type Progress } from "./training";
import {
  best,
  holds,
  keeps,
  learned,
  lessons,
  path,
  reply,
  scripted,
  tally,
  upNext,
  verdictOf,
  type Lesson,
} from "./endings";
import { isOwn, over, ownEndgames } from "./own-endgames";
import { loadBook, note } from "./progress";
import { sound } from "./sound";
import { MoveLine } from "./score";
import type { Study } from "./store";
import "./train.css";
const search = (q: Query) => window.desk.search(q, { ...defaults, threads: 4 });
export function Endgames({
  skin,
  start,
  items,
  me,
}: {
  skin: Skin;
  start?: string;
  items: Study[];
  /** The student's name in imported games, if known. */
  me: string;
}) {
  const [book, setBook] = useState(() => loadBook("endgames"));
  const [open, setOpen] = useState<{ id: string; n: number } | undefined>(() =>
    start && lessons.some((l) => l.id === start)
      ? { id: start, n: 0 }
      : undefined,
  );
  const [view, setView] = useState(wide);
  const runs = useRef(0);
  const go = (id: string) => setOpen({ id, n: ++runs.current });
  const own = useMemo(() => ownEndgames(items, me), [items, me]);
  const lesson = [...lessons, ...own].find((l) => l.id === open?.id);
  if (lesson)
    return (
      <Play
        key={open!.n}
        l={lesson}
        skin={skin}
        book={book}
        own={own}
        next={
          isOwn(lesson)
            ? upNext(book, lesson.id, Date.now(), own)
            : upNext(book, lesson.id)
        }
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
  return <EndgameList {...{ book, skin, view, go, own }} look={setView} />;
}
function Play({
  l,
  skin,
  book,
  own,
  next,
  leave,
  go,
  finish,
}: {
  l: Lesson;
  skin: Skin;
  book: Book;
  /** The endgames of the student's games. */
  own: Lesson[];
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
    const end = over(l, q, all, held.current);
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
      let m = scripted(l, moves);
      const t = m ? undefined : await lookup(p);
      // In a drawn position the tablebase has no favorite. Stockfish picks
      // the try that asks the most of the defender.
      if (!m && (!t || t.verdict === "draw" || t.verdict === "unknown")) {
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
        // The review can have been wrong about a game. Where no move keeps the
        // goal, none is a mistake.
        ok =
          !mineIs ||
          keeps(l, mineIs.verdict) ||
          (isOwn(l) &&
            !good.length &&
            (mineIs.verdict !== "loss" ||
              t.moves.every((x) => x.verdict === "loss")));
        losing = mineIs?.verdict === "loss";
        only = ok && good.length === 1 && t.moves.length > 2;
        if (!ok && !after.isEnd()) {
          const then = await lookup(after),
            r = then && reply(then);
          if (r) answer = write(after, [r])[0];
        }
      } else if (m !== scripted(l, moves)) {
        // A study's own move needs no judge: a short search can miss the point.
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
    let m =
      scripted(l, moves) ||
      (table?.at === at && table.t ? best(l, table.t) : undefined);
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
    count = Math.ceil(held.current);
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
          {!isOwn(l) && <Pips level={l.level} />}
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
                  ? l.mate && par
                    ? "Mate in " +
                      count +
                      (count === 1 ? " move" : " moves") +
                      ". Best play needs " +
                      par +
                      "."
                    : slips
                      ? slips +
                        (slips === 1 ? " slip" : " slips") +
                        " on the way."
                      : helped.current
                        ? "With a hint."
                        : "Without a single slip."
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
          <Beside
            {...{ l, skin, book, slips, go, own }}
            back={state === "done" ? result : undefined}
          />
          {/* At the bottom, so a new line of moves pushes nothing down. */}
          <MoveLine
            className="strip endgame-moves"
            first={{ turn: first.turn, fullmoves: 1 }}
            count={listed.length}
            cell={(i) => <span>{listed[i]}</span>}
          />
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
/** The other lessons: first those of the same kind, from this one onward. */
function others(l: Lesson, own: Lesson[]) {
  if (isOwn(l)) return [...own.filter((x) => x.id !== l.id), ...path];
  const at = path.indexOf(l),
    order = [...path.slice(at + 1), ...path.slice(0, at)];
  return [
    ...order.filter((x) => x.group === l.group),
    ...order.filter((x) => x.group !== l.group),
  ];
}
// The two boxes and the space below them, the name under a small board and the
// space between boards, as puzzle-side.css and endgame-list.css draw them.
const BOXES = 68,
  SPACE = 12,
  NAME = 22,
  GAP = 9;
/**
 * How far this kind is learned and how the lesson goes, then as many full rows
 * of other lessons as the panel has room for.
 */
const Beside = memo(function Beside({
  l,
  skin,
  book,
  slips,
  back,
  go,
  own,
}: {
  l: Lesson;
  own: Lesson[];
  skin: Skin;
  book: Book;
  slips: number;
  /** When the lesson comes back, once it is done. */
  back?: Progress;
  go: (id: string) => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    [{ w, h }, measure] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = root.current!,
      read = () => measure({ w: el.clientWidth, h: el.clientHeight }),
      eye = new ResizeObserver(read);
    read();
    eye.observe(el);
    return () => eye.disconnect();
  }, []);
  const { known, all } = tally(book).find((x) => x.kind === l.group) || {
      known: own.filter((x) => learned(book[x.id])).length,
      all: own.length,
    },
    card = (w - 2 * GAP) / 3 + NAME,
    rows = Math.max(0, Math.floor((h - BOXES - SPACE + GAP) / (card + GAP)));
  return (
    <div className="endgame-beside" ref={root} aria-live="off">
      {h >= BOXES && (
        <div className="puzzle-standing">
          <Cell name={l.group}>
            {known} / {all}
          </Cell>
          {back ? (
            <Cell name="Comes back">{when(back)}</Cell>
          ) : (
            <Cell name="Slips">{slips}</Cell>
          )}
        </div>
      )}
      {rows > 0 && (
        <div className="endgame-others">
          {others(l, own)
            .slice(0, 3 * rows)
            .map((x) => (
              <button key={x.id} title={x.title} onClick={() => go(x.id)}>
                <Diagram
                  p={position(x.fen)}
                  theme={skin}
                  flip={x.side === "black"}
                />
                <b>{x.title}</b>
              </button>
            ))}
        </div>
      )}
    </div>
  );
});
