// Guess the move: a shelf of famous games, and one of them on the board.
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, Piece, type Theme as Skin } from "./art";
import { Badge, colorOf } from "./badge";
import { Ring } from "./bits";
import { Board, Diagram } from "./board";
import {
  again,
  answered,
  badgeOf,
  classics,
  eras,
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
import { note } from "./progress";
import { defaults, type Query } from "./shared";
import { sound } from "./sound";
import type { Mood } from "./voice";
import "./guess.css";
const search = (q: Query) => window.desk.search(q, { ...defaults, threads: 4 });
const Crown = () => (
  <svg
    className="guess-crown"
    viewBox="0 0 24 24"
    role="img"
    aria-label="Found"
  >
    <path d="M3 7.500l4.700 3.800L12 4.500l4.300 6.800L21 7.500l-1.900 10.300H4.900z" />
  </svg>
);
/**
 * The badge of a guess. A move of the master wears a crown instead where the
 * check has something against it: it earns full points all the same.
 */
const crowned = (turn: Turn, found: boolean) =>
  found && turn.loss > defaults.cuts[1];
const Mark = ({ turn, found }: { turn: Turn; found: boolean }) =>
  crowned(turn, found) ? <Crown /> : turn.label && <Badge name={turn.label} />;
/** "17. Bc5" or "17...Be6". */
const written = (c: Classic, ply: number, san = unroll(c).sans[ply]) =>
  (ply >> 1) + 1 + (ply % 2 ? "..." : ". ") + san;
const tint = (points: number) =>
  points >= 8 ? "high" : points >= 5 ? "mid" : points ? "fair" : "low";
export function Guess({ skin, leave }: { skin: Skin; leave: () => void }) {
  const [shelf, setShelf] = useState(() =>
      readShelf(localStorage.getItem("classics")),
    ),
    [open, setOpen] = useState<{ c: Classic; n: number }>();
  // An answer of the engine may arrive after its game was closed.
  const latest = useRef(shelf);
  function save(next: Shelf) {
    latest.current = next;
    setShelf(next);
    try {
      localStorage.setItem("classics", JSON.stringify(next));
    } catch {}
  }
  const start = (c: Classic) => setOpen({ c, n: (open?.n || 0) + 1 });
  /** Goes on with a game. One that is finished begins anew. */
  function play(c: Classic) {
    if (state(c, latest.current[c.id]) === "done")
      save(again(latest.current, c));
    start(c);
  }
  if (!open) return <Games {...{ shelf, skin, leave, start, play }} />;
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
function Names({ c }: { c: Classic }) {
  return (
    <span className="guess-names">
      {(["white", "black"] as const).map((side) => (
        <b key={side} className={side === c.winner ? "won" : ""}>
          <Piece k={side === "white" ? "K" : "k"} />
          <span>{c[side]}</span>
        </b>
      ))}
    </span>
  );
}
/** The position before the most famous move, from the winner's side. */
function Famous({ c, skin }: { c: Classic; skin: Skin }) {
  const { at, ucis } = unroll(c);
  return (
    <Diagram
      p={at[c.key]}
      theme={skin}
      flip={c.winner === "black"}
      last={ucis[c.key - 1]}
    />
  );
}
function Games({
  shelf,
  skin,
  leave,
  start,
  play,
}: {
  shelf: Shelf;
  skin: Skin;
  leave: () => void;
  /** Opens a game as it was left, also one that is finished. */
  start: (c: Classic) => void;
  play: (c: Classic) => void;
}) {
  const next = upNext(shelf),
    { games, average } = record(shelf);
  // Next to the game that comes first, the latest one that is still new.
  const recent = classics.findLast(
      (c) => c !== next && !shelf[c.id]?.plays && !shelf[c.id]?.turns.length,
    ),
    leads = recent ? [next, recent] : [next];
  const found = classics.reduce(
    (s, c) => s + (shelf[c.id]?.best?.found || 0),
    0,
  );
  return (
    <section className="openings train guess-shelf">
      <div className="openings-head">
        <button title="Back to the puzzles" onClick={leave}>
          <Icon name="back" />
        </button>
        <h1>Guess the move</h1>
      </div>
      <div className="train-scroll">
        <div className="guess-top">
          {leads.map((c) => {
            const turns = shelf[c.id]?.turns || [],
              open = state(c, shelf[c.id]) === "open";
            return (
              <button key={c.id} className="guess-lead" onClick={() => play(c)}>
                <Famous c={c} skin={skin} />
                <span className="guess-about">
                  <Names c={c} />
                  <small>
                    {c.event}, {c.year}
                  </small>
                  <small>{c.opening}</small>
                  {open && <Bars c={c} turns={turns} />}
                  <i>
                    {open ? "Continue" : "Play"} <Icon name="arrow" />
                  </i>
                </span>
              </button>
            );
          })}
          <div className="card guess-record">
            <div>
              <Ring done={games} goal={classics.length} />
              <small>Games</small>
            </div>
            <div>
              <b>{average === undefined ? "–" : average + "%"}</b>
              <small>Average</small>
            </div>
            <div>
              <b>
                <Crown /> {found}
              </b>
              <small>Found</small>
            </div>
          </div>
        </div>
        {eras.map((era) => (
          <div key={era.name}>
            <h2>{era.name}</h2>
            <div className="guess-grid">
              {era.games.map((c) => (
                <Card
                  key={c.id}
                  {...{ c, skin }}
                  kept={shelf[c.id]}
                  start={() => start(c)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
function Card({
  c,
  kept,
  skin,
  start,
}: {
  c: Classic;
  kept?: Kept;
  skin: Skin;
  start: () => void;
}) {
  const open = state(c, kept) === "open",
    best = kept?.best;
  return (
    <button className="guess-card" data-game={c.id} onClick={start}>
      <Famous c={c} skin={skin} />
      {open && (
        <i
          className="guess-way"
          style={{ width: (100 * kept!.turns.length) / length(c) + "%" }}
        />
      )}
      <span>
        <Names c={c} />
        <span className="guess-foot">
          <small>
            {c.year} · {c.opening.split(":")[0]}
          </small>
          {best && (
            <em
              className={
                share(best) >= 65 ? "high" : share(best) >= 40 ? "mid" : "low"
              }
              title={
                "Best result, " + best.points + " of " + best.of + " points"
              }
            >
              {share(best)}%
            </em>
          )}
        </span>
      </span>
    </button>
  );
}
/** The points of every move so far, and room for the ones to come. */
function Bars({
  c,
  turns,
  shown,
  show,
}: {
  c: Classic;
  turns: Turn[];
  /** The half-moves played on the board. */
  shown?: number;
  show?: (ply: number) => void;
}) {
  return (
    <span className="guess-bars" aria-hidden>
      {Array.from({ length: length(c) }, (_, i) => {
        const t = turns[i],
          ply = plyOf(c, i) + 1;
        return (
          <i
            key={i}
            className={
              (t ? tint(t.points) : "") + (shown === ply ? " now" : "")
            }
            style={{ height: t ? 12 + 88 * (t.points / full) + "%" : "12%" }}
            title={t && written(c, ply - 1) + " · " + t.points}
            onClick={t && show && (() => show(ply))}
          />
        );
      })}
    </span>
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
    who = master(c),
    rival = surname(c[c.winner === "white" ? "black" : "white"]);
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
  const show = (to: number) => setView(to >= ply ? undefined : Math.max(0, to));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // Keys belong to a window that is open above the game.
      if (document.querySelector(".modal")) return;
      if (e.key === "ArrowLeft") show(shown - 1);
      else if (e.key === "ArrowRight") show(shown + 1);
      // A button that has the focus is pressed by Enter itself.
      else if (
        e.key === "Enter" &&
        !e.repeat &&
        (ready || done) &&
        !(document.activeElement instanceof HTMLButtonElement)
      ) {
        if (done) meant(next)();
        else go();
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  // The guess behind the position on the board, if one of the student's moves
  // led there.
  const nth = (shown - 1 - c.from) / 2,
    live = answer?.n === nth ? answer : undefined,
    old = live ? undefined : turns[nth],
    real = ucis[shown - 1],
    mark = live
      ? live.badge
      : old && old.move === real && !crowned(old, true)
        ? old.label
        : undefined,
    tried = (live || old)?.move;
  const score = total(c, turns);
  return (
    <section className="lesson" data-game={c.id}>
      <div className="lesson-board">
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
      <aside className={"lesson-panel guess-panel" + (done ? " done" : "")}>
        <div className="lesson-title">
          <button title="Back to the games" onClick={leave}>
            <Icon name="back" />
          </button>
          <h2 title={c.white + " – " + c.black}>
            {surname(c.white)} – {surname(c.black)}
            <small>
              {c.event}, {c.year}
            </small>
          </h2>
        </div>
        <div className="guess-tally">
          <div>
            <b data-points={score.points}>{score.points}</b>
            {!!score.of && <small>/ {score.of}</small>}
          </div>
          <Bars c={c} turns={turns} shown={shown} show={show} />
          <div title="Moves of the master you found">
            <Crown />
            <b>{score.found}</b>
          </div>
        </div>
        <div className="lesson-body">
          {done ? (
            <End {...{ c, turns, kept, skin, show }} />
          ) : (
            <Talk
              {...{ c, answer, found, who, rival }}
              ply={shown}
              lead={!!lead}
              back={view !== undefined}
            />
          )}
          <Sheet {...{ c, turns, answer, shown, show }} until={ply} />
        </div>
        <div className="lesson-actions">
          {done ? (
            <>
              <button className="outline" onClick={meant(restart)}>
                <Icon name="undo" /> Play again
              </button>
              <button className="primary" onClick={meant(next)}>
                Next game <Icon name="arrow" />
              </button>
            </>
          ) : view !== undefined ? (
            <button
              className="primary"
              onClick={() => swap(() => setView(undefined))}
            >
              Back to the game
            </button>
          ) : answer?.failed ? (
            <button className="primary" onClick={() => guess(answer.move)}>
              Try again
            </button>
          ) : answer ? (
            <button
              key="next"
              className="primary"
              disabled={!ready}
              onClick={meant(go)}
            >
              {n + 1 < count ? "Next move" : "Result"} <Icon name="arrow" />
            </button>
          ) : (
            // Enter, pressed once too often, must not give a move away.
            <button
              key="show"
              className="outline"
              disabled={!mine}
              onClick={meant(() => guess(""))}
            >
              Show the move
            </button>
          )}
        </div>
      </aside>
    </section>
  );
}
/** The coach on the move that was just guessed, or on whose turn it is. */
function Talk({
  c,
  answer,
  found,
  who,
  rival,
  ply,
  lead,
  back,
}: {
  c: Classic;
  answer?: Answer;
  found: boolean;
  who: string;
  rival: string;
  /** Half-moves played on the board. */
  ply: number;
  lead: boolean;
  /** An earlier position is on the board. */
  back: boolean;
}) {
  const { sans, at } = unroll(c),
    turn = answer?.turn,
    white = c.winner === "white";
  const mood: Mood = !answer
    ? "calm"
    : found
      ? answer.badge === "Brilliant"
        ? "wow"
        : "happy"
      : !turn || !answer.move
        ? "calm"
        : turn.points >= 8
          ? "happy"
          : turn.points
            ? "calm"
            : "oops";
  if (back)
    return (
      <div className="say">
        <Guide />
        <h3>
          {ply
            ? (ply % 2 === +white ? who : rival) + " played " + sans[ply - 1]
            : c.opening.split(":")[0]}
        </h3>
      </div>
    );
  const guessed = answer?.move
    ? line(at[plyOf(c, answer.n)], [answer.move])[0]
    : undefined;
  return (
    <div aria-live="polite">
      <div className="say">
        <Guide mood={mood} />
        <div>
          <h3>
            {!answer ? (
              <>
                <Piece k={white ? "K" : "k"} />
                {lead ? c.opening.split(":")[0] : "You are " + who}
              </>
            ) : found ? (
              cheers(who)[answer.n % 4]
            ) : (
              who + " played " + sans[plyOf(c, answer.n)]
            )}
          </h3>
          {answer?.failed ? (
            <p>Stockfish didn’t answer.</p>
          ) : answer?.why ? (
            <p>{answer.why}</p>
          ) : (
            !answer &&
            !lead && (
              <p>
                {rival} played {sans[ply - 1]}.
              </p>
            )
          )}
        </div>
      </div>
      {guessed && !answer?.failed && (
        <div
          className={"guess-verdict " + (turn ? tint(turn.points) : "wait")}
          data-label={turn?.label}
        >
          {turn ? (
            <Mark {...{ turn, found }} />
          ) : (
            <span className="guess-wait" />
          )}
          <b>{guessed}</b>
          {turn && (
            <>
              {!crowned(turn, found) && (
                <span style={{ color: colorOf(turn.label) }}>{turn.label}</span>
              )}
              <strong>+{turn.points}</strong>
            </>
          )}
        </div>
      )}
    </div>
  );
}
/** The result, with the two moves worth another look. */
function End({
  c,
  turns,
  kept,
  skin,
  show,
}: {
  c: Classic;
  turns: Turn[];
  kept?: Kept;
  skin: Skin;
  show: (ply: number) => void;
}) {
  const score = total(c, turns),
    percent = share(score),
    { best, worst } = moments(c, turns);
  return (
    <>
      <div className="say">
        <Guide mood={percent >= 60 ? "happy" : "calm"} />
        <div>
          <h3>{closing(percent, master(c))}</h3>
        </div>
      </div>
      <div className="outcome">
        <div>
          <small>Result</small>
          <b>{percent}%</b>
        </div>
        <div>
          <small>Found</small>
          <b>
            {score.found}
            <small>/ {score.moves}</small>
          </b>
        </div>
        <div>
          <small>Best</small>
          <b>{share(kept?.best || score)}%</b>
        </div>
      </div>
      <div className="guess-moments">
        {(
          [
            ["Best moment", best],
            ["Worst moment", worst],
          ] as const
        ).map(
          ([name, i]) =>
            i !== undefined && (
              <Moment
                key={name}
                {...{ c, name, skin }}
                turn={turns[i]}
                ply={plyOf(c, i)}
                show={() => show(plyOf(c, i) + 1)}
              />
            ),
        )}
      </div>
    </>
  );
}
function Moment({
  c,
  name,
  turn,
  ply,
  skin,
  show,
}: {
  c: Classic;
  name: string;
  turn: Turn;
  ply: number;
  skin: Skin;
  show: () => void;
}) {
  const { at, ucis } = unroll(c);
  // The square the student chose is marked, not the one of the master.
  return (
    <button onClick={show}>
      <Diagram
        p={at[ply]}
        theme={skin}
        flip={c.winner === "black"}
        last={turn.move}
      />
      <span>
        <small>{name}</small>
        <b>
          <Mark turn={turn} found={turn.move === ucis[ply]} />
          {written(c, ply, line(at[ply], [turn.move])[0])}
        </b>
        {turn.move !== ucis[ply] && (
          <b>
            <Crown /> {written(c, ply)}
          </b>
        )}
      </span>
    </button>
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
  useEffect(() => {
    const row = box.current?.querySelector<HTMLElement>(".now")?.parentElement;
    if (!row || !box.current) return;
    const { offsetTop: top, offsetHeight: height } = row,
      b = box.current;
    if (top < b.scrollTop) b.scrollTop = top;
    else if (top + height > b.scrollTop + b.clientHeight)
      b.scrollTop = top + height - b.clientHeight;
  }, [shown, until, answer]);
  const cell = (ply: number) =>
    ply < until ? (
      <button
        className={ply === shown - 1 ? "now" : ""}
        onClick={() => show(ply + 1)}
      >
        {sans[ply]}
      </button>
    ) : (
      <span />
    );
  return (
    <div className="guess-sheet" ref={box}>
      {Array.from({ length: Math.ceil(until / 2) }, (_, row) => {
        const ply = 2 * row + +(c.winner === "black"),
          n = (ply - c.from) / 2,
          turn =
            n < 0 ? undefined : turns[n] || (answer?.n === n && answer.turn),
          real = turn && turn.move === ucis[ply];
        return (
          <div key={row} className={n < 0 ? "known" : ""}>
            <small>{row + 1}</small>
            {cell(2 * row)}
            {cell(2 * row + 1)}
            <span className="guess-mine">
              {turn &&
                (real ? (
                  <Crown />
                ) : (
                  turn.move && (
                    <>
                      <Mark turn={turn} found={false} />
                      {line(at[ply], [turn.move])[0]}
                    </>
                  )
                ))}
            </span>
            {turn ? (
              <em className={tint(turn.points)}>{turn.points}</em>
            ) : (
              <span />
            )}
          </div>
        );
      })}
    </div>
  );
}
