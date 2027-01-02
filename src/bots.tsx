import {
  Fragment,
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import type { Chess } from "chessops/chess";
import { Board } from "./board";
import { catalog, named, spelled, type Named } from "./training";
import { Icon, type Theme } from "./art";
import { create, type Study } from "./store";
import { Face, Man, Poster } from "./figures";
import { Choice, Go, Rest, Say, Stage, useColors } from "./kit";
import { spoils, Taken } from "./spoils";
import { ScoreSheet, turn as line } from "./score";
import { INITIAL_FEN, legal, play as put, terminal, type Root } from "./game";
import { gameOf, takenUp, usualRating } from "./mistakes";
import { rivals, rivalById, band, isMirror, kin, type Rival } from "./rivals";
import { recount } from "./afterwards";
import { EFFORT, PATIENCE, thrown, warning } from "./aside";
import { Guide } from "./coach";
import { echoFor, levelOf, rung, standing } from "./ladder";
import { written } from "./notation";
import { defaults, type Line } from "./shared";
import { tempo } from "./tempo";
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
import { KEY, readStudent } from "./student";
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
/** What was chosen for the last game, for the next one. */
const keep = (what: string, value: string) =>
  localStorage.setItem("bot." + what, value);
const last = (what: string) => localStorage.getItem("bot." + what);
const setUp = (
  bot: string,
  side: Color | "Random",
  clock: number,
  coach: boolean,
): Match => ({
  ...newMatch(
    bot,
    side === "Random" ? (Math.random() < 0.5 ? "White" : "Black") : side,
    clock,
  ),
  ...(coach && { coach }),
});
/** The side and the clock of the last game. */
const usualSide = () =>
  (["Random", "Black"] as const).find((s) => s === last("side")) || "White";
const usualClock = () => (clocks[Number(last("clock"))] ? +last("clock")! : 0);
/** Begins a game like the last one was, unless another is still running. */
export function challenge(bot: string) {
  if (running()) return;
  keep("choice", bot);
  const game = setUp(bot, usualSide(), usualClock(), last("coach") === "1");
  localStorage.setItem(live, JSON.stringify(game));
}
/** "3 won, 1 drawn, 5 lost", without what never happened. */
const score = ({
  won,
  drawn,
  lost,
}: Omit<ReturnType<typeof record>, "games">) =>
  [won && won + " won", drawn && drawn + " drawn", lost && lost + " lost"]
    .filter(Boolean)
    .join(", ");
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
  // A game that began somewhere else does not change what is chosen here.
  const [side, choose] = useState<Color | "Random">(usualSide);
  const [tc, setTc] = useState(usualClock);
  const mine = record(props.items, bot.id);
  const all = useMemo(
    () => rivals.map((b) => record(props.items, b.id)),
    [props.items],
  );
  // The next rung of the ladder, once the climb has begun.
  const next = useMemo(() => rung(props.items), [props.items]);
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
  const launch = (color: Color | "Random", helped = coach, clock = tc) =>
    begin(setUp(bot.id, color, clock, helped));
  if (match)
    return (
      <BoardMatch
        key={match.id}
        initial={match}
        {...props}
        back={() => start(undefined)}
        rematch={() =>
          match.from === undefined
            ? launch(match.side, !!match.coach, match.clock)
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
  const time = (s: (typeof speeds)[number]) =>
    [...s.clocks, ...(s.name === "Long" ? [0] : [])].map(
      (i) => [String(i), clocks[i].name] as const,
    );
  return (
    <Stage
      name="rivals"
      field={
        <div className="wall" role="group" aria-label="Opponents">
          {[...rivals, echo].map((b, i) => (
            <button
              key={kin(b.id)}
              className={isMirror(b.id) ? "echo-pick" : undefined}
              data-id={kin(b.id)}
              aria-pressed={b === bot}
              onClick={() => choice(b)}
            >
              <Poster id={b.id} />
              <span className="name">
                <b>{b.name}</b>
                {b.elo}
              </span>
              {all[i]?.won ? (
                <span
                  className="beaten"
                  title={
                    all[i].won + (all[i].won > 1 ? " victories" : " victory")
                  }
                >
                  <Icon name="check" />
                </span>
              ) : (
                b === next && <b className="next">Next</b>
              )}
            </button>
          ))}
        </div>
      }
    >
      <Say
        who={<Face id={bot.id} />}
        title={
          <>
            {bot.name} <small>{bot.elo}</small>
          </>
        }
      >
        <p>{bot.intro}</p>
        {(!!mine.games.length || (even && rank)) && (
          <p className="soft">
            {!!mine.games.length && (
              <button
                className="said"
                title="Review the last game"
                onClick={() => props.review(mine.games[0])}
              >
                {score(mine)}
              </button>
            )}
            {even && rank && (
              <span className="my-rank">
                {mine.games.length ? ". " : ""}Your rating here is{" "}
                {rank.provisional ? "about " : ""}
                <b>{rank.rating}</b>.
              </span>
            )}
          </p>
        )}
      </Say>
      <Choice
        label="Play as"
        name="You play"
        value={side}
        options={[
          ["White", "White"],
          ["Random", "Random"],
          ["Black", "Black"],
        ]}
        choose={(s) => {
          choose(s);
          keep("side", s);
        }}
      />
      {speeds.map((s) => (
        <Choice
          key={s.name}
          label={s.name}
          value={String(tc)}
          options={time(s)}
          choose={(i) => {
            setTc(+i);
            keep("clock", i);
          }}
        />
      ))}
      <Choice
        label="Coach"
        value={coach ? "1" : "0"}
        options={[
          ["1", "Warns me"],
          ["0", "Stays quiet"],
        ]}
        choose={(on) => {
          seat(on === "1");
          keep("coach", on);
        }}
      />
      <Say>
        <p>{bot.plan}</p>
        {!!likes.length && (
          <p className="soft">
            Often plays{" "}
            {likes.map(([name, entry], i) => (
              <Fragment key={name}>
                <span className="kept">
                  <button
                    className="said"
                    title="Practice this opening"
                    onClick={() => props.train(entry)}
                  >
                    {spelled(name)}
                  </button>
                  {[".", "", ","][Math.min(2, likes.length - 1 - i)]}
                </span>
                {i === likes.length - 2 ? " and " : " "}
              </Fragment>
            ))}
          </p>
        )}
      </Say>
      <div className="acts">
        <Go press={() => launch(side)}>Play {bot.name}</Go>
      </div>
    </Stage>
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
    // A game that ends without a move keeps the time that was on the clock.
    const spent =
      next.end && next.moves === m.moves && !pausedForError.current
        ? elapsed()
        : 0;
    restart();
    held.current = undefined;
    setDoubt(undefined);
    latest.current = next;
    pausedForError.current = false;
    refresh(spent);
    fail("");
    // A question stays open while the opponent moves.
    if (next.end || turn(next) !== next.side) confirm("");
    if (next.end || next.moves.length < m.moves.length) {
      lineUp([]);
      setOffer(false);
      setLook(undefined);
      turnDown(undefined);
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
    const over = terminal(next, [...history, next]);
    if (next.isCheckmate()) return play(uci);
    held.current = spent;
    setDoubt({ move: uci });
    const look = async () => {
      const best = await (ready.current?.m === m
        ? ready.current.line
        : glance(m.moves));
      if (best && over) return thrown(over, best, level, b.name);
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
  // Back and forth through the moves. The game goes on meanwhile.
  const total = m.moves.length;
  // The move on the board stays in sight, also when the list gets less room.
  useEffect(() => {
    const el = list.current!,
      follow = () => {
        const at = el.querySelector("[aria-current]");
        if (at) at.scrollIntoView({ block: "nearest" });
        else el.scrollTop = 0;
      },
      watch = new ResizeObserver(follow);
    follow();
    watch.observe(el);
    return () => watch.disconnect();
  }, [look, total]);
  const show = (at: number) =>
    setLook(!total || at >= total ? undefined : Math.max(0, at));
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
  useEffect(() => {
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
  const colors = useColors(m.bot);
  const you = useMemo(
      () => readStudent(localStorage.getItem(KEY)).name || me || "You",
      [me],
    ),
    rank = useMemo(() => standing(items)?.rating, [items]);
  /** What the student has to know besides whose turn it is. */
  const word = m.end
    ? score(record(items, m.bot))
    : offer
      ? "Draw offered"
      : // With the chat off nobody says no.
        muted && m.refused !== undefined && m.moves.length - m.refused < 2
        ? "Draw declined"
        : myTurn && p.isCheck()
          ? "Check"
          : "";
  /** How it went for the student. */
  const ending =
    m.end &&
    (m.end.result === "1/2-1/2"
      ? "drawn"
      : (m.end.result === "1-0") === (m.side === "White")
        ? "won"
        : "lost");
  /** Someone at the edge of the board: a square of it, a name and a clock. */
  const player = (side: Color) => {
    const mine = side === m.side,
      active = !m.end && !error && side === moving,
      left = timeLeft(m, side, tick),
      { taken, lead } = spoils(p, side === "White", history[0]);
    return (
      <div
        className={"bot-player" + (mine ? " mine" : "")}
        data-active={(active && !(mine && doubt?.text)) || undefined}
      >
        {!mine ? (
          <Face id={b.id} />
        ) : m.coach && !doubt?.text ? (
          <span className="seat" title="With coach">
            <Guide
              mood={
                doubt
                  ? "think"
                  : ending === "lost"
                    ? "oops"
                    : ending === "won"
                      ? "happy"
                      : "calm"
              }
            />
          </span>
        ) : (
          <span className="seat">
            <Man k={(side === "White" ? "w" : "b") + "P"} />
          </span>
        )}
        <div>
          <h2>{mine ? you : b.name}</h2>
          <div className="holds">
            {(mine ? rank : b.elo) && <span>{mine ? rank : b.elo}</span>}
            <Taken list={taken} />
            {lead > 0 && <b>+{lead}</b>}
            {mine && word && <b>{word}</b>}
          </div>
        </div>
        <strong
          aria-label={(mine ? "Your" : b.name + "’s") + " clock"}
          role={tc.seconds ? "timer" : undefined}
          data-low={
            (mine && active && !!tc.seconds && left < lowTime(m.clock)) ||
            undefined
          }
        >
          {tc.seconds
            ? formatTime(left)
            : active && (mine ? "Your move" : "Thinking…")}
        </strong>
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
  const sign = (
    title: string,
    icon: Parameters<typeof Icon>[0]["name"],
    press: () => void,
    off = false,
  ) => (
    <button className="icon" title={title} disabled={off} onClick={press}>
      <Icon name={icon} />
    </button>
  );
  /** Something has to be answered before the game goes on. */
  const urgent = !!doubt?.text || !!error;
  const tools = (
    <div className="transport" role="group" aria-label="Moves">
      {sign("Flip board", "flip", () => setFlip(!flip))}
      {sign(
        "First move",
        "first",
        () => show(0),
        !total || shown === 0 || !!doubt,
      )}
      {sign(
        "Previous move",
        "back",
        () => show((shown ?? total) - 1),
        !total || shown === 0 || !!doubt,
      )}
      {sign("Next move", "next", () => show(shown! + 1), shown === undefined)}
      {sign(
        "Back to the game",
        "last",
        () => setLook(undefined),
        shown === undefined,
      )}
      {sign(
        muted ? "Turn chat on" : "Turn chat off",
        muted ? "quiet" : "coach",
        () => {
          mute(!muted);
          localStorage.setItem("bot.muted", muted ? "0" : "1");
        },
      )}
    </div>
  );
  const acts = (
    <div className="acts">
      {doubt?.text ? (
        <>
          <button onClick={() => play(doubt.move)}>Play it anyway</button>
          <Go eager press={reconsider}>
            Take it back
          </Go>
        </>
      ) : m.end ? (
        <>
          <button onClick={rematch}>Rematch</button>
          <button onClick={back}>Opponents</button>
          {study.current && (
            <Go press={() => review(study.current!)}>Review</Go>
          )}
        </>
      ) : ask ? (
        <>
          <button onClick={() => confirm("")}>Keep playing</button>
          {ask === "draw" ? (
            <button
              disabled={!canOffer}
              onClick={() => {
                confirm("");
                setOffer(true);
              }}
            >
              Offer draw
            </button>
          ) : (
            <button className="sure" onClick={() => apply(resign(m))}>
              Resign
            </button>
          )}
        </>
      ) : asked && !error ? (
        <>
          <button onClick={() => turnDown(m.moves.length)}>Decline</button>
          <button onClick={() => apply(agree(m))}>Accept draw</button>
        </>
      ) : (
        <>
          <button
            disabled={!canUndo}
            onClick={() => apply({ ...takeBack(m), backs: (m.backs ?? 0) + 1 })}
          >
            Take back
          </button>
          {canUndo && !error && (
            <button disabled={!canOffer} onClick={() => confirm("draw")}>
              Draw
            </button>
          )}
          <button
            onClick={() => {
              if (!canUndo) {
                latest.current = undefined;
                localStorage.removeItem(live);
                back();
              } else confirm("resign");
            }}
          >
            {canUndo ? "Resign" : "Opponents"}
          </button>
          {error && (
            <Go
              press={() => {
                pausedForError.current = false;
                restart();
                fail("");
              }}
            >
              Try again
            </Go>
          )}
        </>
      )}
    </div>
  );
  return (
    <Stage
      name="match"
      night={m.side === "Black"}
      colors={colors}
      field={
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
      }
    >
      <p className="unseen" role="status">
        {m.end
          ? ""
          : error
            ? "Game paused"
            : myTurn
              ? p.isCheck()
                ? "You’re in check"
                : "Your move"
              : b.name + " is thinking…"}
      </p>
      {player(m.side === "White" ? "Black" : "White")}
      <Say
        who={doubt?.text ? <Guide mood="oops" /> : <></>}
        title={
          doubt?.text ? (
            "Are you sure?"
          ) : m.end ? (
            <>
              {ending === "drawn"
                ? "Draw"
                : ending === "won"
                  ? "You won"
                  : b.name + " won"}{" "}
              <small>{endings[m.end.reason] ?? m.end.reason}</small>
            </>
          ) : error ? (
            "Game paused"
          ) : asked ? (
            b.name + " offers a draw"
          ) : undefined
        }
      >
        {doubt?.text ? (
          <p className="coach-word" role="alert">
            {doubt.text}
          </p>
        ) : error ? (
          <p>{error}</p>
        ) : (
          !muted && (
            <p
              className="bot-speech"
              aria-live="polite"
              data-old={m.moves.length - speech.at >= 4 || undefined}
            >
              {speech.text}
            </p>
          )
        )}
        {opening && !doubt?.text && (
          <p className="soft bot-opening">{spelled(opening)}</p>
        )}
      </Say>
      <Rest ref={list} unit={line} label="Moves">
        <ScoreSheet
          first={history[0]}
          count={total}
          cell={(i) => (
            <button
              className="move"
              tabIndex={-1}
              data-given={i < given(m) || undefined}
              aria-current={i + 1 === (shown ?? total) ? "step" : undefined}
              // Not while the coach waits for an answer about the board.
              onClick={() => doubt || show(i + 1)}
            >
              {notation[i]}
            </button>
          )}
        />
      </Rest>
      {!urgent && tools}
      {!m.end && acts}
      {player(m.side)}
      {m.end && acts}
    </Stage>
  );
}
