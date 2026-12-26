import {
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
} from "react";
import type { Chess } from "chessops/chess";
import { Board } from "./board";
import { catalog, named, type Named } from "./training";
import { Piece, Icon, type Theme } from "./art";
import { create, type Study } from "./store";
import { INITIAL_FEN, legal, play as put, type Root } from "./game";
import { gameOf, takenUp, usualRating } from "./mistakes";
import { rivals, rivalById, band, isMirror, kin, type Rival } from "./rivals";
import { recount } from "./afterwards";
import { EFFORT, PATIENCE, warning } from "./aside";
import { Guide } from "./coach";
import { echoFor, levelOf, standing } from "./ladder";
import { written } from "./notation";
import { defaults, type Line } from "./shared";
import { tempo } from "./tempo";
import { Portrait } from "./portraits";
import {
  onDraw,
  greet,
  nudge,
  react,
  remember,
  type Meeting,
  type Past,
} from "./banter";
import { lowTime, soundOf } from "./hear";
import { cost, planned, premoves } from "./premove";
import { sound } from "./sound";
import {
  answer,
  mayOffer,
  offered as asksDraw,
  proposes,
  surrenders,
  type Answer,
} from "./truce";
import {
  newMatch,
  matchFrom,
  matchAfter,
  readMatch,
  begun,
  given,
  sheet,
  viewMatch,
  advance,
  agree,
  flag,
  turn,
  takeBack,
  resign,
  clocks,
  speeds,
  thinkingTime,
  timeLeft,
  stopwatch,
  formatTime,
  matchPgn,
  type Match,
  type Color,
} from "./match";
import "./bots.css";

type Props = {
  items: Study[];
  /** The student's name in imported games. */
  me: string;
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
const restore = () => readMatch(localStorage.getItem(live));
/** A game that was left unfinished, once the player has moved in it. */
export function running() {
  const m = restore();
  return m && takeBack(m) !== m ? m : undefined;
}
/** Sets up a game that goes on from a position. The bots' room opens on it. */
export function takeUp(root: Root, bot: string, side: Color) {
  localStorage.setItem("bot.choice", bot);
  localStorage.setItem(live, JSON.stringify(matchFrom(root, bot, side)));
}
/** Sets up a bot game from an opening. False when a game is still running. */
export function sparring(moves: string[], side: Color) {
  if (running()) return false;
  const bot = localStorage.getItem("bot.choice") || rivals[4].id;
  localStorage.setItem(live, JSON.stringify(matchAfter(moves, bot, side)));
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
  echo: [3, 3, 3, 3],
};
const skills = ["Attack", "Defense", "Tactics", "Endgame"];
/** How a game ended, in the words that follow "You won" or "Draw". */
const endings: Record<string, string> = {
  Checkmate: "by checkmate",
  Resignation: "by resignation",
  "Time out": "on time",
  "Draw agreed": "by agreement",
  Stalemate: "by stalemate",
  "Threefold repetition": "by repetition",
  "Fifty-move draw": "by the fifty-move rule",
  "Insufficient material": "by insufficient material",
  "Time out · insufficient material": "by insufficient material",
  "Move limit": "by the move limit",
};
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
    .filter((s) => s.match && kin(s.match.bot) === kin(bot) && !takenUp(s))
    .sort((a, b) => b.date - a.date);
  const won = games.filter(
      (s) => s.match!.result === (s.match!.side === "White" ? "1-0" : "0-1"),
    ).length,
    drawn = games.filter((s) => s.match!.result === "1/2-1/2").length;
  return { games, won, drawn, lost: games.length - won - drawn };
}
/** What an opponent still knows of an earlier game. */
function meeting(s: Study, result: Past, book: string): Meeting | undefined {
  try {
    const g = gameOf(s),
      sans = [...g.moves.mainline()].map((x) => x.san);
    return {
      result,
      how: g.headers.get("VesperFinish") ?? "",
      moves: Math.ceil(sans.length / 2),
      opening: named(known(book), sans)?.name.split(":")[0],
    };
  } catch {}
}
const letter = { pawn: "p", knight: "n", bishop: "b", rook: "r", queen: "q" };
const worth = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9 };
/** Pieces one side has taken, and how far ahead it is in material. */
function spoils(p: Chess, white: boolean, start: Chess) {
  const taken: string[] = [];
  let lead = 0;
  for (const role of Object.keys(worth) as (keyof typeof worth)[]) {
    const count = (color: "white" | "black", at = p) =>
      at.board[color].intersect(at.board[role]).size();
    const theirs = count(white ? "black" : "white"),
      mine = count(white ? "white" : "black");
    for (let i = theirs; i < count(white ? "black" : "white", start); i++)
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
  const [chosen, pick] = useState(
    () =>
      rivals.find(
        (b) => b.id === (match?.bot || localStorage.getItem("bot.choice")),
      ) || rivals[2],
  );
  // The opponent at the student's level is chosen by name, since its strength
  // may be another one after every game.
  const [even, pickEven] = useState(() =>
    isMirror(match?.bot || localStorage.getItem("bot.choice")),
  );
  const echo = useMemo(
      () => echoFor(props.items, usualRating(props.items, props.me)),
      [props.items, props.me],
    ),
    rank = useMemo(() => standing(props.items), [props.items]),
    bot = even ? echo : chosen;
  const [coach, seat] = useState(
    () => match?.coach ?? localStorage.getItem("bot.coach") === "1",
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
  function begin(game: Match) {
    stored(game, props.tell);
    start(game);
  }
  const choice = (b: Rival) => {
    pickEven(isMirror(b.id));
    if (!isMirror(b.id)) pick(b);
    localStorage.setItem("bot.choice", b.id);
  };
  const launch = (color: Color, helped = coach) =>
    begin({
      ...newMatch(bot.id, color, tc),
      ...(helped && { coach: true as const }),
    });
  if (match)
    return (
      <BoardMatch
        key={match.id}
        initial={match}
        {...props}
        back={() => start(undefined)}
        rematch={() =>
          match.from === undefined
            ? launch(match.side, !!match.coach)
            : // The same position again.
              begin(
                matchFrom(
                  {
                    fen: match.fen ?? INITIAL_FEN,
                    moves: match.moves.slice(0, match.from),
                  },
                  match.bot,
                  match.side,
                  match.clock,
                ),
              )
        }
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
        <div className="level-row" data-ranked={!!rank || undefined}>
          <button
            className="echo-pick"
            style={tone(echo)}
            aria-pressed={even}
            onClick={() => choice(echo)}
          >
            <Portrait b={echo} />
            <span>
              <b>{echo.name}</b>
              <small>{echo.role}</small>
            </span>
            <strong>{echo.elo}</strong>
          </button>
          {rank && (
            <div className="my-rank">
              <span>
                <b>Your rating</b>
                <small>
                  {rank.provisional ? "Provisional" : "Against bots"}
                </small>
              </span>
              <strong>{rank.rating}</strong>
            </div>
          )}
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
                      onClick={() => choice(b)}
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
              className="coach-seat"
              role="switch"
              aria-checked={coach}
              onClick={() => {
                seat(!coach);
                localStorage.setItem("bot.coach", coach ? "0" : "1");
              }}
            >
              <Icon name="coach" />
              Coach beside you
              <i />
            </button>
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
  me,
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
    [ask, confirm] = useState<"" | "draw" | "resign">(""),
    // Moves lined up while the opponent thinks.
    [queue, lineUp] = useState<string[]>([]),
    // A draw that was offered and not answered yet.
    [offer, setOffer] = useState(false),
    [muted, mute] = useState(localStorage.getItem("bot.muted") === "1"),
    [error, fail] = useState(""),
    [tick, refresh] = useState(0),
    // How many moves the board shows while the student looks back.
    [look, setLook] = useState<number>(),
    // A move the coach looks at first, and what he says about it.
    [doubt, setDoubt] = useState<{ move: string; text?: string }>(),
    // The opponent's offer that was turned down, by the number of moves.
    [declined, turnDown] = useState<number>();
  // Earlier games against this opponent, oldest first, and the last of them.
  const { past, before } = useMemo(() => {
    const { games } = record(items, m.bot),
      earlier = games.filter((s) => s.id !== m.id),
      results = earlier.map((s): Past =>
        s.match!.result === "1/2-1/2"
          ? "drawn"
          : (s.match!.result === "1-0") === (s.match!.side === "White")
            ? "won"
            : "lost",
      );
    return {
      past: results.slice().reverse(),
      before: earlier.length
        ? meeting(earlier[0], results[0], book)
        : undefined,
    };
  }, [items, m.bot, book]);
  // What the opponent has said and seen in this game.
  const [chat] = useState(() => {
    const memory = remember(initial);
    return { memory, first: greet(b, initial, memory, past, before) };
  });
  const [speech, speak] = useState({
    text: chat.first,
    at: initial.moves.length,
  });
  const position = useMemo(() => viewMatch(m), [m]);
  const { p, notation, history } = position;
  const moving = turn(m),
    myTurn = moving === m.side;
  const list = useRef<HTMLDivElement>(null),
    latest = useRef<Match | undefined>(initial),
    pausedForError = useRef(false),
    // A game that goes on with a low clock was warned before.
    warned = useRef(
      timeLeft(initial, initial.side, 0) < lowTime(initial.clock),
    ),
    study = useRef<Study | undefined>(undefined),
    offered = useRef(false),
    // The time spent on a move while the coach talks. The clock stands still.
    held = useRef<number>(undefined),
    // The coach's own look at the position, made while the student thinks.
    ready = useRef<{ m: Match; line: Promise<Line | undefined> }>(undefined);
  offered.current = offer;
  const [{ elapsed: ticking, restart, resume }] = useState(stopwatch);
  const elapsed = () => held.current ?? ticking();
  const say = (text?: string) => {
    if (text) speak({ text, at: latest.current?.moves.length ?? 0 });
  };
  const nameOf = (sans: string[]) =>
    m.fen ? undefined : named(known(book), sans)?.name;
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
  /** The game goes on as `next`. A line given here is said in any case. */
  function apply(next: Match, line?: string) {
    if (latest.current !== m || m.end) return;
    restart();
    held.current = undefined;
    setDoubt(undefined);
    latest.current = next;
    pausedForError.current = false;
    refresh(0);
    fail("");
    // A question stays open while the opponent moves.
    if (next.end || turn(next) !== next.side) confirm("");
    if (next.end || next.moves.length < m.moves.length) {
      lineUp([]);
      setOffer(false);
      setLook(undefined);
    }
    set(next);
    try {
      const text = react(b, m, next, chat.memory, {
        past,
        last: before,
        title: nameOf,
      });
      const story = next.end && begun(next) && recount(next, chat.memory.moods);
      say(next.end ? [text, story].filter(Boolean).join(" ") : line || text);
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
    if (begun(next)) {
      const s = create(matchPgn(next));
      s.id = next.id;
      s.match = { bot: next.bot, side: next.side, result: next.end.result };
      if (next.from !== undefined) s.match.from = next.from;
      if (next.coach) s.match.coach = true;
      if (next.backs) s.match.backs = next.backs;
      study.current = s;
      archive(s);
    }
  }
  function play(move: string) {
    if (m.end || latest.current !== m) return;
    apply(advance(m, move, elapsed()));
  }
  /** One short search of the coach. He has nothing to say when it fails. */
  const glance = (moves: string[]) =>
    window.desk
      .search(
        {
          root: { fen: m.fen ?? INITIAL_FEN, moves },
          engine: "sf",
          budget: EFFORT,
          pv: 1,
        },
        { ...defaults, threads: 2, pv: 1 },
      )
      .then(
        (x): Line | undefined => x.lines[0],
        () => undefined,
      );
  /** The student's move. With the coach beside them he looks at it first. */
  async function move(uci: string) {
    if (!m.coach) return play(uci);
    if (m.end || latest.current !== m || doubt || offer) return;
    const spent = elapsed(),
      next = p.clone();
    put(next, uci);
    if (next.isEnd()) return play(uci);
    held.current = spent;
    setDoubt({ move: uci });
    const look = async () => {
      const best = await (ready.current?.m === m
        ? ready.current.line
        : glance(m.moves));
      if (!best || best.pv[0] === uci) return;
      const reply = await glance([...m.moves, uci]);
      return reply && warning(p, uci, best, reply, level, b.name);
    };
    const text = await Promise.race([
      look().catch(() => undefined),
      new Promise<undefined>((ok) => setTimeout(ok, PATIENCE)),
    ]);
    if (latest.current !== m) return;
    if (text) setDoubt({ move: uci, text });
    else play(uci);
  }
  /** The student thinks again after a word from the coach. */
  function reconsider() {
    resume(held.current ?? 0);
    held.current = undefined;
    setDoubt(undefined);
  }
  /** The opponent moves, takes the draw it was offered, offers one, or resigns. */
  function reply(move: string, view?: number) {
    if (m.end || latest.current !== m) return;
    if (!offered.current) {
      const { moods } = chat.memory;
      if (surrenders(b, m, moods))
        return apply(resign(m, m.side === "White" ? "Black" : "White"));
      const next = advance(m, move, elapsed());
      if (next.end || !proposes(b, m, moods)) return apply(next);
      return apply(
        { ...next, asked: next.moves.length },
        onDraw(b, "offer", next, chat.memory),
      );
    }
    setOffer(false);
    const word = answer(b, m, view);
    if (word === "agree") apply(agree(m));
    else
      apply(
        advance({ ...m, refused: m.moves.length }, move, elapsed()),
        onDraw(b, word, m, chat.memory),
      );
  }
  const level = useMemo(
    () => (m.coach ? levelOf(items, usualRating(items, me)) : 0),
    [items, me, m.coach],
  );
  // While the student thinks, the coach has his own look at the position. The
  // opponent has moved by then, so he takes nothing away from its search.
  useEffect(() => {
    if (m.coach && myTurn && !m.end)
      ready.current = { m, line: glance(m.moves) };
  }, [m]);
  useEffect(() => {
    list.current
      ?.querySelector("[data-shown]")
      ?.scrollIntoView({ block: "nearest" });
  }, [look]);
  // Back and forth through the moves. The game goes on meanwhile.
  const total = m.moves.length;
  const show = (at: number) =>
    setLook(at >= total ? undefined : Math.max(0, at));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        document.querySelector(".modal") ||
        (e.target as Element).closest?.("input, textarea, select") ||
        doubt
      )
        return;
      const to = {
        ArrowLeft: (look ?? total) - 1,
        ArrowRight: (look ?? total) + 1,
        Home: 0,
        End: total,
      }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      show(to);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  // The first premove is played as soon as it can be. When it cannot, the
  // position is not the one the others were meant for either.
  useLayoutEffect(() => {
    if (!queue.length || !myTurn || m.end) return;
    const [next, ...rest] = queue;
    if (!legal(p).includes(next)) return lineUp([]);
    lineUp(rest);
    // The board shows it already, so the board stays silent. It is heard right
    // after the move of the opponent.
    const kind = soundOf(p, next);
    setTimeout(() => sound(kind), 130);
    apply(advance(m, next, cost));
  }, [m, queue]);
  // An offer on the player's own turn. The opponent answers from what it saw
  // when it moved, and looks again when it does not remember.
  useEffect(() => {
    if (!offer || !myTurn || m.end) return;
    let alive = true;
    const settle = (view?: number) => {
      if (!alive) return;
      setOffer(false);
      const word: Answer = answer(b, m, view);
      if (word === "agree") return apply(agree(m));
      const refused = { ...m, refused: m.moves.length };
      if (tc.seconds) refused.remaining = timeLeft(m, moving, elapsed());
      apply(refused, onDraw(b, word, m, chat.memory));
    };
    const seen = chat.memory.moods.get(m.moves.length - 1);
    const timer = window.setTimeout(() => {
      if (seen) return settle(seen.picked);
      window.desk
        .botMove(m.bot, m.moves, tc.seconds ? 400 : 1100, m.fen)
        // It looked from the player's side here.
        .then(
          ({ mood }) => settle(mood && -mood.top),
          () => settle(),
        );
    }, 650);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [m, offer]);
  useEffect(() => {
    window.addEventListener("pagehide", savePause);
    return () => {
      savePause();
      latest.current = undefined;
      window.removeEventListener("pagehide", savePause);
      void window.desk.botStop();
    };
  }, []);
  // The last move stays in sight when the list gets less room.
  useEffect(() => {
    const el = list.current!,
      watch = new ResizeObserver(() => {
        el.scrollTop = el.scrollHeight;
      });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
    if (m.end || error) return;
    const timer = tc.seconds
      ? window.setInterval(() => {
          const t = elapsed();
          if (timeLeft(m, moving, t) <= 0) apply(flag(m));
          else {
            // Only when the clock on the screen changes.
            const shown = (at: number) => formatTime(timeLeft(m, moving, at));
            refresh((old) => (shown(old) === shown(t) ? old : t));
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
      const left = timeLeft(m, moving, 0);
      const time = thinkingTime(m.clock, left);
      window.desk.botMove(m.bot, m.moves, time, m.fen).then(
        ({ move, mood }) => {
          waiting = false;
          if (!alive) return;
          const { moods } = chat.memory;
          if (mood) moods.set(m.moves.length, mood);
          // It takes as long as a person would, its search included.
          const pause = tempo(
            b,
            m,
            move,
            left,
            mood,
            moods.get(m.moves.length - 2),
          );
          delay = window.setTimeout(
            () => {
              if (alive) reply(move, mood?.top);
            },
            Math.max(0, pause - elapsed()),
          );
        },
        (e) => {
          waiting = false;
          if (alive) {
            const paused = { ...m, remaining: timeLeft(m, moving, elapsed()) };
            apply(paused);
            pausedForError.current = true;
            lineUp([]);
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
  const opening = useMemo(() => nameOf(notation), [notation.length, book]);
  const plan = useMemo(() => planned(p, queue), [p, queue]),
    options = useMemo(
      () =>
        myTurn || m.end || error || m.coach
          ? []
          : premoves(plan, m.side === "White" ? "white" : "black"),
      [plan, myTurn, m.end, error],
    );
  const player = (side: Color) => {
    const bot = side !== m.side,
      active = !m.end && side === moving,
      { taken, lead } = spoils(p, side === "White", history[0]);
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
            <span>{bot ? b.elo : side}</span>
            {active && <i />}
          </div>
          {!!taken.length && (
            <div className="taken" data-dark={side === "White" || undefined}>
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
  const canUndo = takeBack(m) !== m,
    canOffer = canUndo && !offer && mayOffer(m),
    asked = asksDraw(m) && declined !== m.moves.length;
  // What the board shows: a move of the past, the one the coach looks at, or
  // the game with the moves that are lined up.
  const shown = look !== undefined && look < total ? look : undefined;
  const trial = useMemo(() => {
    if (!doubt) return;
    const q = p.clone();
    put(q, doubt.move);
    return q;
  }, [p, doubt?.move]);
  const board =
    shown !== undefined
      ? {
          pos: history[shown],
          grid: history[shown].board,
          last: m.moves[shown - 1],
        }
      : trial
        ? { pos: trial, grid: trial.board, last: doubt!.move }
        : { pos: p, grid: plan.board, last: m.moves.at(-1) };
  const still = shown !== undefined || !!trial;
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
          {...board}
          move={!m.end && myTurn && !still ? move : undefined}
          ahead={{
            moves: still ? [] : queue,
            options: still ? [] : options,
            add: (move) => lineUp([...queue, move]),
            clear: () => still || lineUp([]),
          }}
        />
        {player(flip ? "Black" : "White")}
      </div>
      <aside className="bot-desk">
        <div className="bot-banner">
          <Portrait b={b} />
          <div>
            <b>{b.name}</b>
            <small>{b.role}</small>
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
        {doubt?.text ? (
          <div className="coach-word" role="alert">
            <Guide mood="oops" />
            <p>{doubt.text}</p>
          </div>
        ) : (
          !muted && (
            <div className="bot-speech" aria-live="polite">
              <blockquote
                key={speech.text}
                data-old={m.moves.length - speech.at >= 4 || undefined}
              >
                {speech.text}
              </blockquote>
            </div>
          )
        )}
        <div className="bot-status" role="status">
          <h2>
            {title}
            {m.end && <span> {endings[m.end.reason] ?? m.end.reason}</span>}
          </h2>
          {offer ? (
            <span>Draw offered</span>
          ) : asked ? (
            <span>{b.name} offers a draw</span>
          ) : (
            // With the chat off nobody says no.
            muted &&
            !m.end &&
            m.refused !== undefined &&
            m.moves.length - m.refused < 2 && <span>Draw declined</span>
          )}
          {m.coach && <small>With coach</small>}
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
                restart();
                fail("");
              }}
            >
              Retry bot move
            </button>
          </div>
        )}
        <div className="bot-log" ref={list}>
          {sheet(m, notation).map(({ n, white, black }) => (
            <div key={n}>
              <small>{n}.</small>
              {[white, black].map((x, i) => (
                <b
                  key={i}
                  data-given={(x && x.i < given(m)) || undefined}
                  data-last={x?.i === total - 1 || undefined}
                  data-shown={(x && x.i + 1 === shown) || undefined}
                >
                  {x ? (
                    <button tabIndex={-1} onClick={() => show(x.i + 1)}>
                      {x.san}
                    </button>
                  ) : i ? (
                    ""
                  ) : (
                    "…"
                  )}
                </b>
              ))}
            </div>
          ))}
        </div>
        <div className="bot-steps" role="group" aria-label="Moves">
          <button
            aria-label="Previous move"
            title="Previous move"
            disabled={!total || shown === 0 || !!doubt}
            onClick={() => show((shown ?? total) - 1)}
          >
            <Icon name="back" />
          </button>
          <button
            aria-label="Next move"
            title="Next move"
            disabled={shown === undefined}
            onClick={() => show(shown! + 1)}
          >
            <Icon name="next" />
          </button>
          {shown !== undefined && (
            <>
              <span>
                {shown
                  ? written(history[shown - 1], [notation[shown - 1]])
                  : "Start"}
              </span>
              <button className="now" onClick={() => setLook(undefined)}>
                Back to the game
              </button>
            </>
          )}
        </div>
        <div className="bot-actions">
          {doubt?.text ? (
            <div>
              <button className="primary" onClick={reconsider}>
                Take it back
              </button>
              <button className="outline" onClick={() => play(doubt.move)}>
                Play it anyway
              </button>
            </div>
          ) : m.end ? (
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
          ) : asked && !ask ? (
            <div>
              <button className="outline" onClick={() => apply(agree(m))}>
                Accept draw
              </button>
              <button
                className="outline"
                onClick={() => turnDown(m.moves.length)}
              >
                Decline
              </button>
            </div>
          ) : ask ? (
            <>
              <b>{ask === "draw" ? "Offer a draw?" : "Resign this game?"}</b>
              <div>
                <button className="outline" onClick={() => confirm("")}>
                  Keep playing
                </button>
                {ask === "draw" ? (
                  <button
                    className="outline"
                    disabled={!canOffer}
                    onClick={() => {
                      confirm("");
                      setOffer(true);
                    }}
                  >
                    Offer draw
                  </button>
                ) : (
                  <button className="outline" onClick={() => apply(resign(m))}>
                    Confirm resignation
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div>
                <button
                  className="outline"
                  disabled={!canUndo}
                  onClick={() =>
                    apply({ ...takeBack(m), backs: (m.backs ?? 0) + 1 })
                  }
                >
                  Take back
                </button>
                {canUndo && (
                  <button
                    className="outline"
                    disabled={!canOffer}
                    onClick={() => confirm("draw")}
                  >
                    Draw
                  </button>
                )}
                <button
                  className="outline"
                  onClick={() => {
                    if (!canUndo) {
                      latest.current = undefined;
                      localStorage.removeItem(live);
                      back();
                    } else confirm("resign");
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
