import {
  useState,
  useEffect,
  useMemo,
  useRef,
  type CSSProperties,
} from "react";
import type { Chess } from "chessops/chess";
import { Board } from "./board";
import { catalog, named, type Named } from "./training";
import { Piece, Icon, type Theme } from "./art";
import { create, type Study } from "./store";
import { rivals, rivalById, band, type Rival } from "./rivals";
import { Portrait } from "./portraits";
import { lowTime } from "./hear";
import { sound } from "./sound";
import { greet, nudge, react, remember, type Past } from "./banter";
import {
  newMatch,
  viewMatch,
  advance,
  flag,
  turn,
  takeBack,
  resign,
  clocks,
  speeds,
  thinkingTime,
  timeLeft,
  formatTime,
  matchPgn,
  type Match,
  type Color,
} from "./match";
import "./bots.css";

type Props = {
  items: Study[];
  theme: Theme;
  /** The list of named openings. */
  book: string;
  /** Opens the opening trainer on a line. */
  train: (entry: { sans: string[]; side: "white" | "black" }) => void;
  archive: (s: Study) => void;
  review: (s: Study) => void;
  tell: (message: string) => void;
  leave: () => void;
};
const live = "bot.live";
function restore(): Match | undefined {
  try {
    const m = JSON.parse(localStorage.getItem(live) || "null");
    if (
      m &&
      clocks[m.clock] &&
      ["White", "Black"].includes(m.side) &&
      !m.end &&
      Array.isArray(m.times) &&
      m.times.length === m.moves.length &&
      m.moves.length <= 1024
    ) {
      rivalById(m.bot);
      viewMatch(m);
      return m;
    }
  } catch {}
}
/** Sets up a bot game from an opening. False when a game is still running. */
export function sparring(moves: string[], side: Color) {
  if (restore()?.moves.length) return false;
  const bot = localStorage.getItem("bot.choice") || rivals[4].id;
  const game = moves.reduce((m, u) => advance(m, u, 0), newMatch(bot, side, 0));
  localStorage.setItem(live, JSON.stringify(game));
  return true;
}
function stored(m: Match, tell: Props["tell"]) {
  try {
    localStorage.setItem(live, JSON.stringify(m));
  } catch {
    tell("Couldn’t save this match. Check local storage space.");
  }
}
const tone = (b: Rival) => ({ "--tone": b.tone }) as CSSProperties;
/** How each character plays, out of five. Attack, defense, tactics, endgame. */
const traits: Record<Rival["style"], number[]> = {
  collector: [2, 1, 1, 1],
  builder: [1, 2, 1, 1],
  trickster: [3, 1, 3, 1],
  racer: [3, 2, 2, 2],
  guardian: [2, 4, 2, 3],
  gambiteer: [5, 2, 4, 2],
  squeezer: [2, 4, 3, 5],
  hunter: [5, 3, 5, 3],
  strategist: [3, 5, 4, 5],
  calculator: [5, 5, 5, 5],
};
const skills = ["Attack", "Defense", "Tactics", "Endgame"];
let names: { book: string; all: Named[] } | undefined;
/** Named openings, read once. */
function known(book: string) {
  if (names?.book !== book) names = { book, all: catalog(book) };
  return names.all;
}
/** The openings a bot likes, by their usual names. */
function favorites(b: Rival, book: string) {
  const out = new Map<string, { sans: string[]; side: "white" | "black" }>();
  for (const line of b.lines) {
    const sans = line.split(" "),
      o = named(known(book), sans);
    if (!o) continue;
    const name = o.name.includes(": ")
      ? o.name.split(": ")[1].split(",")[0]
      : o.name;
    if (!out.has(name))
      out.set(name, {
        sans: o.sans,
        side: o.sans.length % 2 ? "white" : "black",
      });
  }
  return [...out].slice(0, 3);
}
/** What happened against one bot so far. */
function record(items: Study[], bot: string) {
  const games = items
    .filter((s) => s.match?.bot === bot)
    .sort((a, b) => b.date - a.date);
  const won = games.filter(
      (s) => s.match!.result === (s.match!.side === "White" ? "1-0" : "0-1"),
    ).length,
    drawn = games.filter((s) => s.match!.result === "1/2-1/2").length;
  return { games, won, drawn, lost: games.length - won - drawn };
}
const first = { pawn: 8, knight: 2, bishop: 2, rook: 2, queen: 1 } as const;
const letter = { pawn: "p", knight: "n", bishop: "b", rook: "r", queen: "q" };
const worth = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9 };
/** Pieces one side has taken, and how far ahead it is in material. */
function spoils(p: Chess, white: boolean) {
  const taken: string[] = [];
  let lead = 0;
  for (const role of Object.keys(first) as (keyof typeof first)[]) {
    const count = (color: "white" | "black") =>
      p.board[color].intersect(p.board[role]).size();
    const theirs = count(white ? "black" : "white"),
      mine = count(white ? "white" : "black");
    for (let i = theirs; i < first[role]; i++)
      taken.push(white ? letter[role] : letter[role].toUpperCase());
    lead += (mine - theirs) * worth[role];
  }
  return { taken, lead };
}
const bands = [...new Set(rivals.map(band))];
export function BotIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.9"
      strokeLinecap="round"
    >
      <rect x="4" y="7" width="16" height="13" rx="4" />
      <path d="M2 12v3m20-3v3M9 12v2m6-2v2m-5 3h4M12 3v4" />
      <circle cx="12" cy="3" r="1.2" />
    </svg>
  );
}
export function BotRoom(props: Props) {
  const [match, start] = useState(restore);
  const [bot, pick] = useState(
    () =>
      rivals.find(
        (b) => b.id === (match?.bot || localStorage.getItem("bot.choice")),
      ) || rivals[2],
  );
  const [side, choose] = useState<Color | "Random">(
    () => match?.side || "White",
  );
  const [tc, setTc] = useState(match?.clock || 0);
  const mine = record(props.items, bot.id),
    last = mine.games[0];
  const all = useMemo(
    () => rivals.map((b) => record(props.items, b.id)),
    [props.items],
  );
  const beaten = all.filter((r) => r.won).length,
    top = all.findLastIndex((r) => r.won),
    // The next rung of the ladder, once the climb has begun.
    next = beaten && top < rivals.length - 1 ? rivals[top + 1] : undefined;
  const likes = useMemo(() => favorites(bot, props.book), [bot, props.book]);
  function launch(color: Color) {
    const game = newMatch(bot.id, color, tc);
    stored(game, props.tell);
    start(game);
  }
  if (match)
    return (
      <BoardMatch
        key={match.id}
        initial={match}
        {...props}
        back={() => start(undefined)}
        rematch={() => launch(match.side)}
      />
    );
  return (
    <section className="bot-page" style={tone(bot)}>
      <div className="roster">
        <div className="bot-heading">
          <div>
            <h1>Choose an opponent</h1>
          </div>
          <div className="roster-progress">
            <span>
              <b>
                {beaten} / {rivals.length}
              </b>{" "}
              defeated
            </span>
            <progress
              value={beaten}
              max={rivals.length}
              aria-label="Opponents defeated"
            />
          </div>
        </div>
        <div className="rival-grid">
          {bands.map((level) => (
            <section className="rival-tier" key={level} aria-label={level}>
              <h2>{level}</h2>
              {rivals.map(
                (b, i) =>
                  band(b) === level && (
                    <button
                      key={b.id}
                      style={tone(b)}
                      aria-pressed={b === bot}
                      onClick={() => {
                        pick(b);
                        localStorage.setItem("bot.choice", b.id);
                      }}
                    >
                      <span className="rival-art">
                        <Portrait b={b} />
                      </span>
                      <span className="rival-label">
                        <span className="rival-name">
                          <b>{b.name}</b>
                          <strong>{b.elo}</strong>
                        </span>
                        <small>{b.role}</small>
                      </span>
                      {all[i].won ? (
                        <em
                          className="beaten"
                          title={all[i].won + " victories"}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="m5 12 4 4L19 6" />
                          </svg>
                          {all[i].won}
                        </em>
                      ) : b === next ? (
                        <em className="next">Next</em>
                      ) : null}
                    </button>
                  ),
              )}
            </section>
          ))}
        </div>
      </div>
      <section className="bot-profile" aria-label="Selected opponent">
        <div className="profile-art">
          <Portrait b={bot} />
          <div className="profile-name">
            <small>{band(bot)}</small>
            <h2>{bot.name}</h2>
            <span>{bot.role}</span>
            <strong>{bot.elo}</strong>
          </div>
        </div>
        <div className="profile-body">
          <div className="profile-details">
            <blockquote>“{bot.intro}”</blockquote>
            <div className="profile-facts">
              <div>
                <h3>Playing style</h3>
                {skills.map((k, i) => (
                  <div key={k} className="trait">
                    <span>{k}</span>
                    {Array.from({ length: 5 }, (_, n) => (
                      <i
                        key={n}
                        className={n < traits[bot.style][i] ? "on" : ""}
                      />
                    ))}
                  </div>
                ))}
              </div>
              <div>
                <h3>Favorite openings</h3>
                <div className="likes">
                  {likes.map(([name, entry]) => (
                    <button
                      key={name}
                      title="Practice this opening"
                      onClick={() => props.train(entry)}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
              {!!mine.games.length && (
                <div>
                  <h3>Your record</h3>
                  <div className="tallies">
                    <b>{mine.won}</b>
                    <small>won</small>
                    <b>{mine.drawn}</b>
                    <small>drawn</small>
                    <b>{mine.lost}</b>
                    <small>lost</small>
                  </div>
                  <button
                    className="last-game"
                    onClick={() => props.review(last)}
                  >
                    Review the last game <Icon name="arrow" size={15} />
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="profile-controls">
            <div className="bot-sides" aria-label="Play as">
              {(["White", "Random", "Black"] as const).map((s) => (
                <button
                  key={s}
                  aria-pressed={s === side}
                  onClick={() => choose(s)}
                >
                  {s === "Random" ? (
                    <Icon name="flip" />
                  ) : (
                    <Piece k={s === "White" ? "K" : "k"} />
                  )}
                  {s}
                </button>
              ))}
            </div>
            <Clocks value={tc} set={setTc} />
            <button
              className="primary"
              onClick={() =>
                launch(
                  side === "Random"
                    ? Math.random() < 0.5
                      ? "White"
                      : "Black"
                    : side,
                )
              }
            >
              Play {bot.name} <Icon name="arrow" />
            </button>
          </div>
        </div>
      </section>
    </section>
  );
}

const speedArt = {
  // A bullet, a bolt of lightning and a stopwatch.
  Bullet:
    "M20 4c-4 0-7 1-9.500 3.500L5 13l6 6 5.500-5.500C19 11 20 8 20 4ZM4.500 15.500 3 21l5.500-1.500z",
  Blitz: "M13 2 5 13h5l-1 9 8-12h-5z",
  Rapid: "M12 21a8 8 0 1 1 0-16 8 8 0 0 1 0 16M12 9v4l3 2M9 2h6",
};
/** The clock for the next game: none, or one of the usual ones by speed. */
function Clocks({ value, set }: { value: number; set: (i: number) => void }) {
  const [open, show] = useState(false),
    box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) show(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") show(false);
    };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", key);
    };
  }, [open]);
  const kind = speeds.find((s) =>
    (s.clocks as readonly number[]).includes(value),
  );
  const option = (i: number) => (
    <button
      key={i}
      aria-pressed={i === value}
      onClick={() => {
        set(i);
        show(false);
      }}
    >
      {clocks[i].name}
    </button>
  );
  return (
    <div className="clock-pick" ref={box}>
      <button
        className="clock-now"
        aria-label="Time control"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => show(!open)}
      >
        <Icon name="clock" />
        <b>{clocks[value].name}</b>
        {kind && <small>{kind.name}</small>}
        <span className="spacer" />
        <Icon name="down" size={16} />
      </button>
      {open && (
        <div className="clock-menu" role="dialog" aria-label="Time controls">
          {option(0)}
          {speeds.map((s) => (
            <section key={s.name} data-speed={s.name}>
              <h3>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={speedArt[s.name]} />
                </svg>
                {s.name}
              </h3>
              <div>{s.clocks.map(option)}</div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function BoardMatch({
  initial,
  items,
  theme,
  book,
  archive,
  review,
  back,
  rematch,
  leave,
  tell,
}: Props & { initial: Match; back: () => void; rematch: () => void }) {
  const [m, set] = useState(initial),
    b = rivalById(m.bot),
    tc = clocks[m.clock];
  const [flip, setFlip] = useState(m.side === "Black"),
    [ask, confirm] = useState(false),
    [muted, mute] = useState(localStorage.getItem("bot.muted") === "1"),
    [error, fail] = useState(""),
    [tick, refresh] = useState(0);
  // Earlier games against this opponent, oldest first.
  const past = useMemo(
    () =>
      record(items, m.bot)
        .games.map((s): Past =>
          s.match!.result === "1/2-1/2"
            ? "drawn"
            : (s.match!.result === "1-0") === (s.match!.side === "White")
              ? "won"
              : "lost",
        )
        .reverse(),
    [items, m.bot],
  );
  // What the opponent has said and seen in this game.
  const [chat] = useState(() => {
    const memory = remember(initial);
    return { memory, first: greet(b, initial, memory, past) };
  });
  const [speech, speak] = useState({
    text: chat.first,
    at: initial.moves.length,
  });
  const position = useMemo(() => viewMatch(m), [m]);
  const { p, notation } = position;
  const moving = turn(m),
    myTurn = moving === m.side;
  const list = useRef<HTMLDivElement>(null),
    latest = useRef<Match | undefined>(initial),
    since = useRef(performance.now()),
    pausedForError = useRef(false),
    // A game that goes on with a low clock was warned before.
    warned = useRef(
      timeLeft(initial, initial.side, 0) < lowTime(initial.clock),
    ),
    study = useRef<Study | undefined>(undefined);
  const elapsed = () => Math.max(0, performance.now() - since.current);
  const say = (text?: string) => {
    if (text) speak({ text, at: latest.current?.moves.length ?? 0 });
  };
  const nameOf = (sans: string[]) => named(known(book), sans)?.name;
  const savePause = () => {
    const game = latest.current;
    if (game && !game.end)
      stored(
        tc.seconds
          ? {
              ...game,
              remaining: timeLeft(
                game,
                turn(game),
                pausedForError.current ? 0 : elapsed(),
              ),
            }
          : game,
        tell,
      );
  };
  function apply(next: Match) {
    if (latest.current !== m || m.end) return;
    since.current = performance.now();
    latest.current = next;
    pausedForError.current = false;
    refresh(0);
    fail("");
    confirm(false);
    set(next);
    try {
      say(react(b, m, next, chat.memory, { past, title: nameOf }));
    } catch (e) {
      // Chat is decoration. A game never stops because of it.
      console.error(e);
    }
    if (!next.end) {
      stored(next, tell);
      return;
    }
    sound("end");
    localStorage.removeItem(live);
    void window.desk.botStop();
    if (next.moves.length) {
      const s = create(matchPgn(next));
      s.id = next.id;
      s.match = { bot: next.bot, side: next.side, result: next.end.result };
      study.current = s;
      archive(s);
    }
  }
  function play(move: string) {
    if (m.end || latest.current !== m) return;
    apply(advance(m, move, elapsed()));
  }
  useEffect(() => {
    window.addEventListener("pagehide", savePause);
    return () => {
      savePause();
      latest.current = undefined;
      window.removeEventListener("pagehide", savePause);
      void window.desk.botStop();
    };
  }, []);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
    if (m.end || error) return;
    const timer = tc.seconds
      ? window.setInterval(() => {
          const t = elapsed();
          if (timeLeft(m, moving, t) <= 0) apply(flag(m));
          else {
            refresh(t);
            const low = timeLeft(m, moving, t) < lowTime(m.clock);
            if (myTurn && low && !warned.current) {
              warned.current = true;
              sound("low");
            }
            // Not in the fastest games, where a low clock is the normal state.
            if (tc.seconds >= 180 && timeLeft(m, moving, t) < 20000)
              say(nudge(b, m, chat.memory, myTurn ? "hurry" : "rush"));
          }
        }, 100)
      : undefined;
    // A long think gets a word from the opponent.
    const slow = myTurn
      ? window.setTimeout(
          () => say(nudge(b, m, chat.memory, "slow")),
          tc.seconds ? Math.max(25000, tc.seconds * 120) : 75000,
        )
      : undefined;
    let alive = true,
      waiting = false,
      delay = 0;
    if (!myTurn) {
      waiting = true;
      // A short pause makes it feel like a person. In a fast game there is
      // less of it, and almost none when its own clock runs low.
      const left = timeLeft(m, moving, 0),
        pause = 430 + Math.random() * 380;
      const minDelay = !tc.seconds
        ? pause
        : left < 3500
          ? 60
          : Math.min(pause, left / 60);
      window.desk.botMove(m.bot, m.moves, thinkingTime(m.clock, left)).then(
        ({ move, mood }) => {
          waiting = false;
          if (!alive) return;
          if (mood) chat.memory.moods.set(m.moves.length, mood);
          delay = window.setTimeout(
            () => {
              if (alive) play(move);
            },
            Math.max(0, minDelay - elapsed()),
          );
        },
        (e) => {
          waiting = false;
          if (alive) {
            const paused = { ...m, remaining: timeLeft(m, moving, elapsed()) };
            apply(paused);
            pausedForError.current = true;
            fail(String(e).split("Error: ").at(-1) || "Bot couldn’t move.");
          }
        },
      );
    }
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.clearTimeout(delay);
      window.clearTimeout(slow);
      if (waiting) void window.desk.botStop();
    };
  }, [m, error]);
  const opening = useMemo(
    () => named(known(book), notation)?.name,
    [notation.length, book],
  );
  const player = (side: Color) => {
    const bot = side !== m.side,
      active = !m.end && side === moving,
      { taken, lead } = spoils(p, side === "White");
    return (
      <div className="bot-player" data-active={active}>
        {bot ? (
          <Portrait b={b} />
        ) : (
          <div className="you-icon">
            <Piece theme={theme} k={side === "White" ? "K" : "k"} />
          </div>
        )}
        <div className="bot-who">
          <div>
            <b>{bot ? b.name : "You"}</b>
            <span>{bot ? "~" + b.elo : side}</span>
            {active && <i />}
          </div>
          {!!taken.length && (
            <div className="taken">
              {taken.map((k, i) => (
                <Piece key={i} k={k} theme={theme} />
              ))}
              {lead > 0 && <small>+{lead}</small>}
            </div>
          )}
        </div>
        <div className="spacer" />
        {!!tc.seconds && <strong>{formatTime(timeLeft(m, side, tick))}</strong>}
      </div>
    );
  };
  const canUndo = takeBack(m) !== m;
  const title = m.end
    ? m.end.result === "1/2-1/2"
      ? "Draw"
      : (m.end.result === "1-0") === (m.side === "White")
        ? "You won"
        : b.name + " won"
    : error
      ? "Game paused"
      : myTurn
        ? p.isCheck()
          ? "You’re in check"
          : "Your move"
        : b.name + " is thinking…";
  return (
    <section className="bot-game" style={tone(b)}>
      <div className="bot-board">
        {player(flip ? "White" : "Black")}
        <Board
          theme={theme}
          flip={flip}
          grid={p.board}
          pos={p}
          last={m.moves.at(-1)}
          move={!m.end && myTurn ? play : undefined}
        />
        {player(flip ? "Black" : "White")}
      </div>
      <aside className="bot-desk">
        <div className="bot-banner">
          <Portrait b={b} />
          <div>
            <b>{b.name}</b>
            <small>
              {b.role} · {b.elo}
            </small>
          </div>
          <div className="spacer" />
          <button
            onClick={() => {
              mute(!muted);
              localStorage.setItem("bot.muted", muted ? "0" : "1");
            }}
            aria-pressed={!muted}
            title="Toggle bot chat"
          >
            <Icon name="coach" />
            Chat {muted ? "off" : "on"}
          </button>
          <button title="Flip board" onClick={() => setFlip(!flip)}>
            <Icon name="flip" />
          </button>
        </div>
        {!muted && (
          <div className="bot-speech" aria-live="polite">
            <blockquote
              key={speech.text}
              data-old={m.moves.length - speech.at >= 4 || undefined}
            >
              {speech.text}
            </blockquote>
          </div>
        )}
        <div className="bot-status" role="status">
          <h2>{title}</h2>
          {m.end && <span>{m.end.reason}</span>}
        </div>
        {opening && (
          <small className="bot-opening">
            <Icon name="books" size={15} />
            {opening}
          </small>
        )}
        {error && (
          <div className="opponent-error">
            <p>{error}</p>
            <button
              className="outline"
              onClick={() => {
                pausedForError.current = false;
                since.current = performance.now();
                fail("");
              }}
            >
              Retry bot move
            </button>
          </div>
        )}
        <div className="bot-log" ref={list}>
          {notation.map((san, i) =>
            i % 2 ? null : (
              <div key={i}>
                <small>{i / 2 + 1}.</small>
                <b>{san}</b>
                <b>{notation[i + 1]}</b>
              </div>
            ),
          )}
        </div>
        <div className="bot-actions">
          {m.end ? (
            <>
              {study.current && (
                <button
                  className="primary"
                  onClick={() => review(study.current!)}
                >
                  <Icon name="review" />
                  Review game
                </button>
              )}
              <div>
                <button className="outline" onClick={rematch}>
                  Rematch
                </button>
                <button className="outline" onClick={back}>
                  Change opponent
                </button>
              </div>
            </>
          ) : ask ? (
            <>
              <b>Resign this game?</b>
              <div>
                <button className="outline" onClick={() => confirm(false)}>
                  Keep playing
                </button>
                <button className="outline" onClick={() => apply(resign(m))}>
                  Confirm resignation
                </button>
              </div>
            </>
          ) : (
            <>
              <div>
                <button
                  className="outline"
                  disabled={!canUndo}
                  onClick={() => apply(takeBack(m))}
                >
                  <Icon name="undo" />
                  Take back
                </button>
                <button
                  className="outline"
                  onClick={() => {
                    if (!canUndo) {
                      latest.current = undefined;
                      localStorage.removeItem(live);
                      back();
                    } else confirm(true);
                  }}
                >
                  {canUndo ? "Resign" : "Change opponent"}
                </button>
              </div>
              <button onClick={leave}>
                <Icon name="save" />
                Save &amp; leave
              </button>
            </>
          )}
        </div>
      </aside>
    </section>
  );
}
