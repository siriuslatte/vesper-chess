// Guess the move: a shelf of famous games, and one of them on the board.
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { Theme as Skin } from "./art";
import { Badge } from "./badge";
import { Board } from "./board";
import {
  again,
  answered,
  badgeOf,
  classics,
  faulty,
  full,
  judge,
  length,
  look,
  master,
  moments,
  plyOf,
  readShelf,
  reason,
  record,
  remember,
  share,
  state,
  surname,
  total,
  unroll,
  upNext,
  type Classic,
  type Kept,
  type Shelf,
  type Turn,
} from "./classics";
import { Guide } from "./coach";
import { sans as line } from "./game";
import { Rest, Rows, Say, Stage, useKeys } from "./kit";
import { note } from "./progress";
import { ScoreSheet, turn as unit } from "./score";
import { defaults, type Query } from "./shared";
import { sound } from "./sound";
import { spelled } from "./training";
import { verdicts } from "./voice";
import "./guess.css";
const search = (q: Query) => window.desk.search(q, { ...defaults, threads: 4 });
/**
 * The check has something against a move the master played as well. It earns
 * full points all the same, and nobody is blamed for it.
 */
const praised = (turn: Turn, found: boolean) => found && faulty(turn);
/** "17. Bc5" or "17...Be6". */
const written = (c: Classic, ply: number, san = unroll(c).sans[ply]) =>
  (ply >> 1) + 1 + (ply % 2 ? "..." : ". ") + san;
const openingOf = (c: Classic) => spelled(c.opening.split(":")[0]);
const loser = (c: Classic) =>
  surname(c[c.winner === "white" ? "black" : "white"]);
export function Guess({ skin, leave }: { skin: Skin; leave: () => void }) {
  const [shelf, setShelf] = useState(() =>
      readShelf(localStorage.getItem("classics")),
    ),
    [open, setOpen] = useState<{ c: Classic; n: number }>();
  // An answer of the engine may arrive after its game was closed.
  const latest = useRef(shelf),
    // The way back to the list leads to the game it was left for.
    last = useRef<Classic>(undefined);
  function save(next: Shelf) {
    latest.current = next;
    setShelf(next);
    try {
      localStorage.setItem("classics", JSON.stringify(next));
    } catch {}
  }
  function start(c: Classic) {
    last.current = c;
    setOpen({ c, n: (open?.n || 0) + 1 });
  }
  /** Goes on with a game. One that is finished begins anew. */
  function play(c: Classic) {
    if (state(c, latest.current[c.id]) === "done")
      save(again(latest.current, c));
    start(c);
  }
  if (!open)
    return (
      <Games
        first={last.current || upNext(shelf)}
        {...{ shelf, skin, leave, start, play }}
      />
    );
  const { c } = open;
  return (
    <Play
      key={open.n}
      {...{ c, skin }}
      kept={shelf[c.id]}
      add={(n, turn) => {
        const turns = latest.current[c.id]?.turns.length || 0;
        if (turns !== n) return;
        save(answered(latest.current, c, turn));
        if (n + 1 < length(c)) return;
        note("drills");
        sound("end");
      }}
      restart={() => play(c)}
      next={() => play(upNext(latest.current, c.id))}
      leave={() => setOpen(undefined)}
    />
  );
}
/** All games as rows, and the chosen one on the board. */
function Games({
  shelf,
  first,
  skin,
  leave,
  start,
  play,
}: {
  shelf: Shelf;
  /** The one that is chosen to begin with. */
  first: Classic;
  skin: Skin;
  leave: () => void;
  /** Opens a game as it was left, also one that is finished. */
  start: (c: Classic) => void;
  play: (c: Classic) => void;
}) {
  const [c, choose] = useState(first),
    list = useRef<HTMLDivElement>(null),
    { at, ucis } = unroll(c),
    kept = shelf[c.id],
    stage = state(c, kept),
    { games, average } = record(shelf),
    found = classics.reduce((s, c) => s + (shelf[c.id]?.best?.found || 0), 0);
  useLayoutEffect(() => {
    list
      .current!.querySelector("[aria-pressed=true]")!
      .scrollIntoView({ block: "center" });
  }, []);
  useKeys({ Escape: leave, Enter: () => play(c) });
  return (
    <Stage
      name="guess"
      field={
        // The position before the most famous move, from the winner's side.
        <Board
          key={c.id}
          grid={at[c.key].board}
          pos={at[c.key]}
          theme={skin}
          flip={c.winner === "black"}
          last={ucis[c.key - 1]}
        />
      }
    >
      <Say
        who={<Guide mood="happy" />}
        title={
          c.winner === "white" ? (
            <>
              {c.white} <small>– {c.black}</small>
            </>
          ) : (
            <>
              <small>{c.white} –</small> {c.black}
            </>
          )
        }
        least={4}
        foot={
          <div className="sum">
            {games ? (
              <span>
                <b>{games}</b> of {classics.length} games
              </span>
            ) : (
              classics.length + " games"
            )}
            {average !== undefined && (
              <span title={found + " moves of the masters found"}>
                {average}% <i>on </i>average
                <span>
                  , {found} <i>moves </i>found
                </span>
              </span>
            )}
          </div>
        }
      >
        {"You have " +
          master(c) +
          "’s pieces. " +
          c.event +
          ", " +
          c.year +
          ". " +
          openingOf(c) +
          "." +
          (kept?.best ? " Your best is " + share(kept.best) + "%." : "")}
      </Say>
      <Bars c={c} turns={kept?.turns || []} />
      <Rest label="Games" ref={list}>
        {classics.map((x) => {
          const k = shelf[x.id],
            best = k?.best;
          return (
            <button
              key={x.id}
              className="entry"
              data-game={x.id}
              aria-pressed={x === c}
              onClick={() => (x === c ? start(x) : choose(x))}
            >
              <span className="lead">{x.year}</span>
              <b>{master(x)}</b>
              <span className="soft">{loser(x)}</span>
              {state(x, k) === "open" ? (
                <span className="note">
                  {k.turns.length} of {length(x)}
                </span>
              ) : (
                best && (
                  <span
                    className="note"
                    title={
                      "Best result, " +
                      best.points +
                      " of " +
                      best.of +
                      " points"
                    }
                  >
                    {share(best)}%
                  </span>
                )
              )}
            </button>
          );
        })}
      </Rest>
      <div className="acts">
        <button title="Back to the puzzles" onClick={leave}>
          Puzzles
        </button>
        {stage === "done" && <button onClick={() => start(c)}>Result</button>}
        <button className="go" onClick={() => play(c)}>
          {stage === "new"
            ? "Start"
            : stage === "open"
              ? "Continue"
              : "Play again"}
        </button>
      </div>
    </Stage>
  );
}
/** A bar for every guess, as high as its points, and room for the others. */
function Bars({
  c,
  turns,
  shown,
  show,
}: {
  c: Classic;
  turns: Turn[];
  /** The guess that is looked at again. */
  shown?: number;
  show?: (ply: number) => void;
}) {
  return (
    <div className="bars" aria-hidden>
      {Array.from({ length: length(c) }, (_, i) => {
        const t = turns[i],
          ply = plyOf(c, i);
        return (
          <i
            key={i}
            data-mark={
              t
                ? shown === ply + 1
                  ? "shown"
                  : t.points >= 5
                    ? "right"
                    : "wrong"
                : i === turns.length
                  ? "now"
                  : undefined
            }
            style={
              t &&
              ({
                "--part": 12 + 88 * (t.points / full) + "%",
              } as CSSProperties)
            }
            title={t && written(c, ply) + " · " + t.points}
            onClick={t && show && (() => show(ply + 1))}
          />
        );
      })}
    </div>
  );
}
/** What the guesses came to so far, on the coach's line. */
function Sum({ c, turns }: { c: Classic; turns: Turn[] }) {
  const score = total(c, turns);
  return (
    <div className="sum" data-points={score.points}>
      <span title="Moves of the master you found">
        <b>{score.found}</b> of {length(c)} like {master(c)}
      </span>
      {!!score.of && (
        <span>
          {score.points}
          <i> of {score.of}</i> points
        </span>
      )}
    </div>
  );
}
/** A guess on its way: the move, and what the check made of it. */
type Answer = {
  n: number;
  move: string;
  turn?: Turn;
  why?: string;
  badge?: string;
  failed?: boolean;
};
const cheers = (who: string) => [
  "Just like " + who + "!",
  who + " played it too!",
  "That’s the move!",
  "You think like " + who + "!",
];
const closing = (percent: number, who: string) =>
  percent >= 80
    ? who + " would be proud of you!"
    : percent >= 60
      ? "You kept up with " + who + "!"
      : percent >= 40
        ? "You found your way through it."
        : who + " saw things you’ll see next time.";
function Play({
  c,
  kept,
  skin,
  add,
  restart,
  next,
  leave,
}: {
  c: Classic;
  kept?: Kept;
  skin: Skin;
  add: (n: number, turn: Turn) => void;
  restart: () => void;
  next: () => void;
  leave: () => void;
}) {
  const { at, ucis, sans } = unroll(c),
    turns = kept?.turns || [],
    count = length(c),
    who = master(c);
  const ask = useMemo(() => remember(search), [c]);
  const [answer, setAnswer] = useState<Answer>(),
    [view, setView] = useState<number>(),
    // The last moves of the opening are played out before a new game begins.
    [lead, setLead] = useState(() =>
      turns.length || matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : Math.min(8, c.from),
    );
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const n = answer?.n ?? turns.length,
    done = !answer && turns.length >= count,
    ply = done ? ucis.length : plyOf(c, n) - lead + (answer ? 1 : 0),
    shown = view ?? ply,
    mine = !answer && !done && !lead && view === undefined;
  useEffect(() => {
    if (!lead) return;
    const t = setTimeout(() => setLead(lead - 1), lead === 8 ? 420 : 210);
    return () => clearTimeout(t);
  }, [lead]);
  // The check is under way while the student is still thinking, for this move
  // and for the next one.
  useEffect(() => {
    for (const i of [turns.length, turns.length + 1])
      if (i < count)
        look(c, plyOf(c, i), ucis[plyOf(c, i)], ask).catch(() => {});
  }, [turns.length]);
  async function guess(move: string) {
    const real = move === ucis[plyOf(c, n)];
    setAnswer({ n, move });
    setView(undefined);
    try {
      const { turn, played } = await judge(c, plyOf(c, n), move, ask);
      add(n, turn);
      if (!alive.current) return;
      if (move) sound(turn.points >= 5 ? "right" : "wrong");
      setAnswer({
        n,
        move,
        turn,
        why: reason(c, played, real),
        badge: badgeOf(played),
      });
    } catch {
      if (alive.current) setAnswer({ n, move, failed: true });
    }
  }
  // Another button takes the place of the one that was pressed, and a found
  // move goes on by itself. A click meant for the old button does nothing.
  const since = useRef(0),
    swap = (then: () => void) => {
      since.current = performance.now();
      then();
    },
    meant = (then: () => void) => () => {
      if (performance.now() - since.current > 500) then();
    };
  const go = () =>
      swap(() => {
        setAnswer(undefined);
        setView(undefined);
      }),
    found = !!answer && answer.move === ucis[plyOf(c, n)],
    ready = !!answer?.turn;
  // A found move goes on by itself, with time to read a sentence.
  useEffect(() => {
    if (!found || !ready || view !== undefined) return;
    const t = setTimeout(go, 1500 + 26 * (answer?.why?.length || 0));
    return () => clearTimeout(t);
  }, [found, ready, view]);
  const back = () => swap(() => setView(undefined)),
    show = (to: number) => setView(to >= ply ? undefined : Math.max(0, to));
  useKeys({
    ArrowLeft: () => show(shown - 1),
    ArrowRight: () => show(shown + 1),
    Escape: view === undefined ? leave : back,
    Enter: done
      ? meant(next)
      : view !== undefined
        ? back
        : ready
          ? go
          : answer?.failed
            ? () => void guess(answer.move)
            : undefined,
  });
  // The guess behind the position on the board, if one of the student's moves
  // led there.
  const nth = (shown - 1 - c.from) / 2,
    live = answer?.n === nth ? answer : undefined,
    old = live ? undefined : turns[nth],
    real = ucis[shown - 1],
    mark = live
      ? live.badge
      : old && old.move === real && !praised(old, true)
        ? old.label
        : undefined,
    tried = (live || old)?.move;
  const foot = <Sum {...{ c, turns }} />,
    // Not every panel has room for "World Championship, " before the place.
    place = c.event.split(", ").at(-1)!,
    cup = c.event.slice(0, -place.length);
  return (
    <Stage
      name="guess"
      night={c.winner === "black"}
      field={
        <div data-game={c.id}>
          <Board
            grid={at[shown].board}
            pos={at[shown]}
            theme={skin}
            flip={c.winner === "black"}
            last={real}
            badge={mark}
            arrows={tried && tried !== real ? [tried] : []}
            move={mine ? guess : undefined}
          />
        </div>
      }
    >
      {done ? (
        <End {...{ c, turns, kept, foot }} />
      ) : (
        <Talk
          {...{ c, answer, found, who, foot }}
          ply={shown}
          lead={!!lead}
          back={view !== undefined}
          past={old}
        />
      )}
      <Bars {...{ c, turns, show }} shown={view} />
      {done && <Moments {...{ c, turns, view }} show={setView} />}
      <p
        className="where"
        title={`${c.white} – ${c.black}, ${c.event}, ${c.year}`}
      >
        {surname(c.white)} – {surname(c.black)}, <i>{cup}</i>
        <span>{place}, </span>
        {c.year}
      </p>
      <Sheet {...{ c, turns, answer, shown, show }} until={ply} />
      <div className="acts">
        <button title="Back to the games" onClick={leave}>
          All games
        </button>
        {done ? (
          <>
            <button onClick={meant(restart)}>Play again</button>
            <button className="go" onClick={meant(next)}>
              Next game
            </button>
          </>
        ) : view !== undefined ? (
          <button className="go" onClick={back}>
            Back to the game
          </button>
        ) : answer?.failed ? (
          <button className="go" onClick={() => guess(answer.move)}>
            Try again
          </button>
        ) : answer ? (
          <button
            key="next"
            className="go"
            disabled={!ready}
            onClick={meant(go)}
          >
            {n + 1 < count ? "Next move" : "Result"}
          </button>
        ) : (
          // Enter, pressed once too often, must not give a move away.
          <button key="show" disabled={!mine} onClick={meant(() => guess(""))}>
            Show the move
          </button>
        )}
      </div>
    </Stage>
  );
}
/** What the check says about a guess, in one sentence. */
function Tried({
  c,
  ply,
  turn,
}: {
  c: Classic;
  /** Half-moves before the guess. */
  ply: number;
  turn: Turn;
}) {
  const { at, ucis } = unroll(c),
    fine = praised(turn, turn.move === ucis[ply]);
  return (
    <p className="tried" data-label={turn.label}>
      {turn.label && !fine && <Badge name={turn.label} />}
      <b>{line(at[ply], [turn.move])[0]}</b>{" "}
      {fine
        ? "is what " + master(c) + " played"
        : (verdicts[turn.label] || "is just as good").replace("!", "")}
      .
    </p>
  );
}
/** The coach on the move that was just guessed, or on whose turn it is. */
function Talk({
  c,
  answer,
  found,
  who,
  foot,
  ply,
  lead,
  back,
  past,
}: {
  c: Classic;
  answer?: Answer;
  found: boolean;
  who: string;
  foot: ReactNode;
  /** Half-moves played on the board. */
  ply: number;
  lead: boolean;
  /** An earlier position is on the board. */
  back: boolean;
  /** The guess that was made there. */
  past?: Turn;
}) {
  const { sans } = unroll(c),
    now = back ? undefined : answer,
    turn = back ? past : now?.turn,
    tried = !!turn?.move && (
      <Tried {...{ c, turn }} ply={now ? plyOf(c, now.n) : ply - 1} />
    ),
    white = c.winner === "white";
  const title = back
    ? ply
      ? (ply % 2 === +white ? who : loser(c)) + " played " + sans[ply - 1]
      : openingOf(c)
    : !now
      ? lead
        ? openingOf(c)
        : "What did " + who + " play?"
      : found
        ? cheers(who)[now.n % 4]
        : who + " played " + sans[plyOf(c, now.n)];
  return (
    <Say
      who={
        <Guide
          mood={
            !now || !now.move
              ? "calm"
              : found
                ? now.badge === "Brilliant"
                  ? "wow"
                  : "happy"
                : !turn
                  ? "think"
                  : turn.points >= 8
                    ? "happy"
                    : turn.points
                      ? "calm"
                      : "oops"
          }
        />
      }
      title={<span aria-live="polite">{title}</span>}
      score={turn?.move ? (turn.points ? "+" : "") + turn.points : undefined}
      news={title}
      least={4}
      foot={foot}
    >
      <div aria-live="polite">
        {/* The sentence about the master's move follows its name. */}
        {found && tried}
        {now?.failed ? (
          <p>Stockfish didn’t answer.</p>
        ) : now ? (
          now.why && <p>{now.why}</p>
        ) : (
          !back &&
          !lead && (
            <p>
              {loser(c)} played {sans[ply - 1]}.
            </p>
          )
        )}
        {!found && tried}
      </div>
    </Say>
  );
}
/** What the coach says about the whole game. */
function End({
  c,
  turns,
  kept,
  foot,
}: {
  c: Classic;
  turns: Turn[];
  kept?: Kept;
  foot: ReactNode;
}) {
  const percent = share(total(c, turns)),
    top = kept?.best ? share(kept.best) : percent;
  return (
    <Say
      who={<Guide mood={percent >= 60 ? "happy" : "calm"} />}
      title={
        <>
          {percent}% <small>of the points</small>
        </>
      }
      least={4}
      foot={foot}
    >
      {closing(percent, master(c)) +
        (top > percent ? " Your best is " + top + "%." : "")}
    </Say>
  );
}
/** The two moves worth another look. */
function Moments({
  c,
  turns,
  view,
  show,
}: {
  c: Classic;
  turns: Turn[];
  view?: number;
  /** Nothing shows the last position again. */
  show: (ply?: number) => void;
}) {
  const { at, sans, ucis } = unroll(c),
    { best, worst } = moments(c, turns);
  return (
    <Rows label="Moments">
      {(
        [
          ["Best", best],
          ["Worst", worst],
        ] as const
      ).map(([name, i]) => {
        if (i === undefined) return;
        const ply = plyOf(c, i),
          { move, label } = turns[i],
          real = move === ucis[ply],
          on = view === ply + 1;
        return (
          <button
            key={name}
            className="entry"
            aria-pressed={on}
            onClick={() => show(on ? undefined : ply + 1)}
          >
            <span className="lead">{(ply >> 1) + 1}.</span>
            <b>
              {name}
              <i> moment</i>
            </b>
            <span className="note">
              {label && !praised(turns[i], real) && <Badge name={label} />}
              <b>{line(at[ply], [move])[0]}</b>
              {!real && " instead of " + sans[ply]}
            </span>
          </button>
        );
      })}
    </Rows>
  );
}
/** The game so far, with every guess and its points next to it. */
function Sheet({
  c,
  turns,
  answer,
  until,
  shown,
  show,
}: {
  c: Classic;
  turns: Turn[];
  answer?: Answer;
  /** Half-moves that may be seen. */
  until: number;
  shown: number;
  show: (ply: number) => void;
}) {
  const { sans, ucis, at } = unroll(c),
    box = useRef<HTMLDivElement>(null);
  // The latest move, or the one looked at, stays in sight.
  useLayoutEffect(() => {
    const now = box.current!.querySelector("[aria-current]");
    if (now) now.scrollIntoView({ block: "nearest" });
    else box.current!.scrollTop = 0;
  }, [shown, until, answer]);
  return (
    <Rest unit={unit} label="Moves" ref={box}>
      <ScoreSheet
        first={at[0]}
        count={until}
        cell={(ply) => {
          const n = (ply - c.from) / 2,
            turn = turns[n] || (answer?.n === n ? answer.turn : undefined);
          return (
            <>
              <button
                className={ply < c.from ? "soft" : ""}
                aria-current={ply === shown - 1 || undefined}
                onClick={() => show(ply + 1)}
              >
                {sans[ply]}
              </button>
              {turn && (
                <>
                  <span>
                    {turn.move && turn.move !== ucis[ply] && (
                      <>
                        {turn.label && <Badge name={turn.label} />}
                        {line(at[ply], [turn.move])[0]}
                      </>
                    )}
                  </span>
                  <em
                    className={
                      turn.points >= 8 ? "good" : turn.points < 5 ? "bad" : ""
                    }
                  >
                    {turn.points}
                  </em>
                </>
              )}
            </>
          );
        }}
      />
    </Rest>
  );
}
