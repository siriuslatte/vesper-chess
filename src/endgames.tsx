// The room of the endgames: the list, and a lesson that is played out.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Chess } from "chessops/chess";
import { Icon, type Theme as Skin } from "./art";
import { Board } from "./board";
import { Guide } from "./coach";
import {
  EndgameList,
  placed,
  shares,
  spoken,
  wide,
  type View,
} from "./endgame-list";
import {
  best,
  holds,
  keeps,
  learned,
  lessons,
  path,
  reply,
  scripted,
  upNext,
  verdictOf,
  type Lesson,
} from "./endings";
import { legal, makeFen, play, position, sans as write } from "./game";
import { Rest, Say, Stage, useKeys } from "./kit";
import type { Table } from "./online";
import { isOwn, over, ownEndgames } from "./own-endgames";
import { loadBook, note } from "./progress";
import { compare } from "./review";
import { ScoreSheet, turn as unit } from "./score";
import { defaults, type Query } from "./shared";
import { sound } from "./sound";
import type { Study } from "./store";
import { grade, when, type Book, type Progress } from "./training";
import "./endgames.css";
const search = (q: Query) => window.desk.search(q, { ...defaults, threads: 4 });
export function Endgames({
  skin,
  start,
  items,
  me,
  turn,
}: {
  skin: Skin;
  start?: string;
  items: Study[];
  /** The student's name in imported games, if known. */
  me: string;
  /** To the openings, the other half of this place. */
  turn: () => void;
}) {
  const [book, setBook] = useState(() => loadBook("endgames"));
  const [open, setOpen] = useState<
    { id: string; n: number; begin?: string } | undefined
  >(() =>
    start && lessons.some((l) => l.id === start)
      ? { id: start, n: 0 }
      : undefined,
  );
  const [view, setView] = useState<View>(wide);
  const runs = useRef(0);
  const go = (id: string, begin?: string) =>
    setOpen({ id, n: ++runs.current, begin });
  const own = useMemo(() => ownEndgames(items, me), [items, me]);
  const lesson = [...lessons, ...own].find((l) => l.id === open?.id);
  if (lesson)
    return (
      <Play
        key={open!.n}
        l={lesson}
        begin={open!.begin}
        skin={skin}
        book={book}
        own={own}
        place={placed(lesson, items)}
        next={
          isOwn(lesson)
            ? upNext(book, lesson.id, Date.now(), own)
            : upNext(book, lesson.id)
        }
        leave={() => {
          setOpen(undefined);
          // The way may have led on to a lesson that the list did not show.
          const seen = lesson.id === view.pick;
          setView({
            ...view,
            level:
              seen || isOwn(lesson) || lesson.level === view.level
                ? view.level
                : 0,
            kind: seen || view.kind === "" ? view.kind : lesson.group,
            pick: lesson.id,
            back: true,
          });
        }}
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
  return (
    <EndgameList
      {...{ book, skin, view, go, turn, own, items }}
      look={setView}
    />
  );
}
/** What the coach says about a move. The point of it is in color. */
function Verdict({ good, text }: { good: boolean; text: string }) {
  const end = text.indexOf(". ") + 1;
  return (
    <p className={"verdict " + (good ? "right" : "wrong")}>
      <b className={good ? "good" : "bad"}>{text.slice(0, end)}</b>
      {text.slice(end)}
    </p>
  );
}
function Play({
  l,
  begin,
  skin,
  book,
  own,
  place,
  next,
  leave,
  go,
  finish,
}: {
  l: Lesson;
  /** The first move, when it was made on the board of the list. */
  begin?: string;
  skin: Skin;
  book: Book;
  /** The endgames of the student's games. */
  own: Lesson[];
  /** Its level, or the day of the game. */
  place: string;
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
  useEffect(() => {
    if (begin) void move(begin);
  }, []);
  const sheet = useRef<HTMLDivElement>(null),
    yellow = useRef<HTMLButtonElement>(null),
    onward =
      state === "failed"
        ? () => go(l.id)
        : state && (next ? () => go(next.id) : leave);
  // The latest moves are in sight.
  useLayoutEffect(() => {
    sheet.current!.scrollTop = sheet.current!.scrollHeight;
  }, [at]);
  useEffect(() => {
    if (state) yellow.current?.focus({ preventScroll: true });
  }, [state]);
  useKeys({ Escape: leave, Enter: onward || undefined });
  const title =
      state === "done"
        ? l.goal === "draw"
          ? "Draw held!"
          : p.isCheckmate()
            ? "Checkmate!"
            : "That’s won"
        : state === "failed"
          ? p.isCheckmate()
            ? "Checkmate"
            : "Only a draw"
          : (l.side === "white" ? "White to " : "Black to ") +
            (l.goal === "draw" ? "draw" : l.mate ? "mate" : "win"),
    listed = write(first, moves),
    tries = slips === 1 ? "1 slip" : slips + " slips",
    steps = (n: number) => n + (n === 1 ? " move" : " moves"),
    wanted = l.hold || 10,
    // A mate is measured against the best play.
    measured = state === "done" && l.mate && par,
    // What the lesson asks for, and how it goes.
    standing = [
      !state &&
        (l.goal === "draw"
          ? held.current
            ? "Held " + held.current + " of " + wanted
            : "Hold " + steps(wanted)
          : l.mate && par && "Best play: " + steps(par)),
      // After any other win the coach says how many there were.
      (state !== "done" || measured) && slips && tries,
    ]
      .filter(Boolean)
      .join(", "),
    { known, all } = shares(book, own).find((x) => x.kind === l.group)!,
    near = isOwn(l) ? own : path.filter((x) => x.group === l.group);
  return (
    <Stage
      name="endgames"
      field={
        <Board
          grid={p.board}
          pos={p}
          theme={skin}
          flip={l.side === "black"}
          last={moves.at(-1)}
          move={mine && !busy ? move : undefined}
          arrows={mine && hint ? [hint] : []}
        />
      }
    >
      <Say
        who={
          <Guide
            mood={
              state === "done"
                ? "happy"
                : state === "failed" || said?.good === false
                  ? "oops"
                  : said
                    ? "wow"
                    : "calm"
            }
          />
        }
        least={5}
        score={standing}
        news={slips + (state || "")}
        title={<span aria-live="polite">{title}</span>}
        foot={l.title + ", " + place}
      >
        <div aria-live="polite">
          {said && !state ? (
            <Verdict {...said} />
          ) : (
            <p>
              {state === "done"
                ? (measured
                    ? "Mate in " +
                      steps(held.current) +
                      ". Best play needs " +
                      par +
                      "."
                    : slips
                      ? tries + " on the way."
                      : helped.current
                        ? "With a hint."
                        : "Without a single slip.") +
                  (result
                    ? " It comes back " + when(result).toLowerCase() + "."
                    : "")
                : state === "failed"
                  ? l.goal === "win"
                    ? "The win was there. Try it once more."
                    : "That one got away. Try it once more."
                  : l.idea}
            </p>
          )}
        </div>
      </Say>
      <p className="unseen" role="status">
        {listed.at(-1)}
      </p>
      <Rest label="Moves" unit={unit} ref={sheet}>
        <ScoreSheet
          first={{ turn: first.turn, fullmoves: 1 }}
          count={listed.length}
          cell={(i) => (
            <span aria-current={i === at - 1 || undefined}>{listed[i]}</span>
          )}
        />
      </Rest>
      {!exact && first.board.occupied.size() <= 7 && (
        <p className="offline" role="status">
          No connection. Stockfish judges the moves.
        </p>
      )}
      <div className="entry kind">
        <span className="lead">
          {known} of {all}
        </span>
        <b>{l.group}</b>
      </div>
      {all > 1 && (
        <div
          className="track"
          role="group"
          aria-label={l.group + ", " + known + " of " + all + " learned"}
        >
          {near.map((x) => (
            <button
              key={x.id}
              title={x.title}
              aria-label={spoken(x, book[x.id])}
              aria-current={x.id === l.id || undefined}
              disabled={x.id === l.id}
              data-mark={learned(book[x.id]) ? "right" : undefined}
              onClick={() => go(x.id)}
            >
              {learned(book[x.id]) && <Icon name="check" />}
            </button>
          ))}
        </div>
      )}
      <div className="acts">
        {(!state || state === "failed" || next) && (
          <button title="All endgames" onClick={leave}>
            Endgames
          </button>
        )}
        {state === "failed" ? (
          <button className="go" ref={yellow} onClick={onward}>
            Try again
          </button>
        ) : state ? (
          <>
            <button onClick={() => go(l.id)}>Again</button>
            <button
              className="go"
              title={next?.title}
              ref={yellow}
              onClick={onward}
            >
              {next ? "Next endgame" : "Done"}
            </button>
          </>
        ) : (
          <>
            <button disabled={!at && !slips && !hint} onClick={() => go(l.id)}>
              Restart
            </button>
            <button
              disabled={!mine || busy || !!hint}
              onClick={() => void showHint()}
            >
              Hint
            </button>
          </>
        )}
      </div>
    </Stage>
  );
}
