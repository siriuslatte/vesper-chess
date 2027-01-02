// The student's games: one of them on the board, at the move it turned on, and
// all of them in a list beside it.
import type { Chess } from "chessops/chess";
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Icon, type Theme } from "./art";
import { Board } from "./board";
import { Face } from "./figures";
import { INITIAL_FEN, mainTrace, position } from "./game";
import { waiting } from "./inbox";
import {
  Rest,
  Row,
  Rows,
  Say,
  Stage,
  useColors,
  useFrame,
  useKeys,
} from "./kit";
import { speeds } from "./online";
import { recap, tell, type Part } from "./recap";
import {
  describe,
  everything,
  grouped,
  mark,
  narrowed,
  playedOn,
  shelf,
  summary,
  type Card,
  type View,
} from "./shelf";
import { Band, Course, gamesIn, Heading } from "./shelf-band";
import type { Study } from "./store";
import { siteName, speedName } from "./sync";
import { spelled } from "./training";
import "./library.css";
const sources = {
  "chess.com": siteName["chess.com"],
  lichess: siteName.lichess,
  bot: "Bots",
  file: "Pasted",
};
const SHOWN = 90,
  /** How far down a game is looked for, as every row above it is drawn. */
  FAR = 900;
const results = {
  won: ["Won", "good"],
  drawn: ["Drawn", "soft"],
  lost: ["Lost", "bad"],
};
/** In a list "Sicilian Defense" is the Sicilian. */
const short = (family: string) =>
  spelled(family).replace(/ (Defense|Game|System)$|(?<!’s) Opening$/, "");
/** The opening in pieces. The last ones go when there is no room. */
const opening = (c: Card, whole: boolean) =>
  c.opening
    ? [
        ...short(c.family).split(/(?= Accepted$| Declined$)/),
        ...(whole
          ? spelled(c.opening).slice(c.family.length).split(/(?=,)/)
          : []),
      ]
    : ["Custom position"];
/** Both players, each with a number of theirs. */
const both = (c: Card, of: (white: boolean) => string | undefined) =>
  [c.white, c.black]
    .map((name, i) => [name, of(!i)].filter(Boolean).join(" "))
    .join(" – ");
/** The other player, or both where nobody knows which one the student is. */
const names = (c: Card) =>
  c.mine ? (c.mine === "white" ? c.black : c.white) : both(c, () => "");
const START = position(INITIAL_FEN);
type Scene = {
  p: Chess;
  last?: string;
  badge?: string;
  /** What the coach says about the game. */
  title?: string;
  parts?: Part[];
  /** Its first moves, as long as he has nothing to say. */
  moves?: string;
};
/** The move a game turned on, or its last position without a review. */
function scene(c?: Card): Scene {
  if (!c) return { p: START };
  const { report, match } = c.s,
    { root, history, nodes } = mainTrace(c.g),
    sans = nodes.map((n) => n.data.san);
  if (!report?.complete)
    return {
      p: c.p,
      last: c.last,
      moves: sans
        .slice(0, 12)
        .map((san, i) => {
          const { turn, fullmoves } = history[i];
          return turn === "white" || !i
            ? fullmoves + (turn === "white" ? ".\u00a0" : "...\u00a0") + san
            : san;
        })
        .join(" "),
    };
  const { key, ...story } = recap({
    rows: report.rows,
    history,
    sans,
    you: c.mine,
    from: match?.from,
    result: c.result,
    opening: c.family && spelled(c.family),
  });
  return key
    ? {
        p: history[key.i + 1],
        last: root.moves[key.i],
        badge: key.label,
        ...story,
      }
    : { p: c.p, last: c.last, ...story };
}
/** The accuracy of the student, or of both players. */
const marks = (c: Card) =>
  c.mine
    ? mark(c)?.toFixed(1)
    : c.accuracy &&
      c.accuracy(true).toFixed(1) + " – " + c.accuracy(false).toFixed(1);
/** What else is known of a game. The last ones go when there is no room. */
const facts = (c: Card) =>
  [
    c.mine
      ? c.elo[c.mine === "white" ? 1 : 0]
      : c.elo.filter(Boolean).join(" – "),
    c.from === "file" && sources.file,
    [c.s.source && siteName[c.s.source.site], c.speed && speedName[c.speed]]
      .filter(Boolean)
      .join(" "),
    playedOn(c),
    c.moves + (c.moves === 1 ? " move" : " moves"),
    c.s.match?.coach && "With coach",
  ].filter(Boolean);
/** One game. Its face selects it together with others. */
const Game = memo(function Game({
  c,
  on,
  ink,
  tall,
  picked,
  fresh,
  known,
  state,
  press,
}: {
  c: Card;
  /** It is the one on the board. */
  on: boolean;
  ink: boolean;
  tall: boolean;
  picked: boolean;
  /** A review nobody has looked at. */
  fresh: boolean;
  /** It stands below its month. */
  known: boolean;
  /** Where the review is, in the place of the accuracy. */
  state?: string | false;
  press: (c: Card, pick: boolean) => void;
}) {
  const value = marks(c),
    // Its place stays empty until there is a review.
    mark = (value || (c.mine && !state)) && (
      <span
        className="mark"
        title={
          tall && c.accuracy
            ? both(c, (white) => c.accuracy!(white).toFixed(1))
            : value && "Accuracy"
        }
      >
        {value}
      </span>
    ),
    [result, tone] = c.outcome
      ? results[c.outcome]
      : [/\d/.test(c.result) ? c.result.replaceAll("1/2", "½") : ""],
    select = picked ? "Deselect" : "Select";
  return (
    <div
      className="game"
      data-ink={ink || undefined}
      data-tall={tall || undefined}
      aria-current={on || undefined}
    >
      <button
        className="pick"
        tabIndex={on ? 0 : -1}
        aria-pressed={picked}
        aria-label={select}
        title={select}
        onClick={() => press(c, true)}
      >
        <Face
          id={c.s.match?.bot}
          name={names(c)}
          rating={+c.elo[c.mine === "white" ? 1 : 0]}
        />
        <Icon name="check" />
      </button>
      <button
        className="name"
        tabIndex={on ? 0 : -1}
        title={spelled(c.opening)}
        onClick={() => press(c, false)}
      >
        <span className={c.mine ? undefined : "two"}>
          <b title={both(c, (white) => c.elo[white ? 0 : 1])}>{names(c)}</b>
          <span className="fits soft">
            {opening(c, tall).map((x, i) => (
              <span key={i}>{x}</span>
            ))}
          </span>
          {result && <span className={tone}>{result}</span>}
          {state && <span className="soft">{state}</span>}
          {(c.mine || !tall) && mark}
          <span className={fresh ? "when new" : "when"}>
            {fresh ? "New" : !tall && playedOn(c, known)}
          </span>
        </span>
        {tall && (
          <span>
            <span className="fits">
              {facts(c).map((x, i) => (
                <span key={i}>{(i ? " · " : "") + x}</span>
              ))}
              <Course c={c} />
            </span>
            {!c.mine && mark}
            <span className="when" />
          </span>
        )}
      </button>
    </div>
  );
});
type Options<V> = [value: V, text: string, brief?: string, count?: number][];
export function Library({
  items,
  book,
  theme,
  me,
  start,
  queue,
  open,
  add,
  last,
  connect,
  trouble,
  accounts,
  change,
  erase,
}: {
  items: Study[];
  book: string;
  theme: Theme;
  /** The student's name in games that were pasted in. */
  me: string;
  /** What to begin with. New reviews stand on top of all games. */
  start?: View["tab"];
  /** Reviews running in the background. */
  queue: { now?: string; left: number; on: boolean };
  open: (s: Study) => void;
  add: () => void;
  /** The game that was open right before. */
  last?: string;
  /** Connects the first account. */
  connect?: () => void;
  /** What keeps the games of an account from coming in. */
  trouble: string;
  /** Opens the window with the connected accounts. */
  accounts: () => void;
  /** Changes something about a few games, such as putting them away. */
  change: (ids: string[], patch: Partial<Study>) => void;
  /** Removes games for good. */
  erase: (ids: string[]) => void;
}) {
  const [view, setView] = useState<View>({
      ...everything,
      tab: start === "archive" ? start : "all",
    }),
    // The game on the board.
    [at, choose] = useState(last),
    [picked, pick] = useState<Set<string>>(new Set()),
    [asking, ask] = useState(false),
    [wide, unfold] = useState(false),
    [more, show] = useState(SHOWN);
  const cards = useMemo(
    () =>
      items.flatMap((s) => {
        try {
          return [describe(s, book, me)];
        } catch {
          return [];
        }
      }),
    [items, book, me],
  );
  const inLine = useMemo(
    () => new Set(queue.on ? waiting(items).map((s) => s.id) : []),
    [items, queue.on],
  );
  const list = useMemo(() => shelf(cards, view), [cards, view]);
  const sum = useMemo(() => summary(cards, view, Infinity), [cards, view]);
  // New reviews come first, whenever they were played. The headings count all
  // of their games, also those that are not shown yet.
  const { fresh, groups, order } = useMemo(() => {
    const ready = (c: Card) =>
        c.s.fresh &&
        (view.tab === "new" || (view.tab === "all" && view.sort === "newest")),
      fresh = list.filter(ready),
      groups = grouped(
        list.filter((c) => !ready(c)),
        view,
      );
    return {
      fresh,
      groups,
      order: [...fresh, ...groups.flatMap((g) => g.cards)],
    };
  }, [list, view]);
  const counts = useMemo(() => {
    const of = (tab: View["tab"]) =>
      shelf(cards, { ...everything, tab }).length;
    return { new: of("new"), all: of("all"), archive: of("archive") };
  }, [cards]);
  const now = order.find((c) => c.s.id === at) ?? order[0],
    place = order.indexOf(now);
  // It stays on the board while other games come in above it. An arrow key may
  // have chosen another one in the meantime.
  useEffect(() =>
    choose((id) => (order.some((c) => c.s.id === id) ? id : now?.s.id)),
  );
  // The game that was open may stand further down than the list begins with.
  useLayoutEffect(() => {
    if (place >= FAR) choose(order[0].s.id);
    else if (place >= more) show(place + SHOWN);
  }, []);
  const seen = useMemo(() => scene(now), [now]),
    colors = useColors(now?.s.match?.bot);
  // Another choice of games is read from its first one.
  const box = useRef<HTMLDivElement>(null),
    came = useRef(true);
  useLayoutEffect(() => {
    box.current?.scrollTo(0, 0);
  }, [view]);
  // The list holds on to the row at its top. A new line above it would hide.
  const top = !!trouble + "," + cards.some((c) => c.s.fresh);
  useEffect(() => {
    const list = box.current;
    if (!list || place || list.scrollTop > list.clientHeight / 2) return;
    const frame = requestAnimationFrame(() => list.scrollTo(0, 0));
    return () => cancelAnimationFrame(frame);
  }, [top]);
  function done() {
    pick(new Set());
    ask(false);
  }
  const set = (patch: Partial<View>) => {
    setView({ ...view, ...patch });
    show(SHOWN);
    choose(undefined);
    ask(false);
    if (patch.tab) done();
  };
  const clear = () => set({ ...everything, tab: view.tab, sort: view.sort });
  const chosen = list.filter((c) => picked.has(c.s.id)),
    // What the buttons are about: the selected games, or the one on the board.
    some = chosen.length ? chosen : now ? [now] : [],
    ids = some.map((c) => c.s.id),
    about = ids.join();
  // A review that ends in the background may take a game out of this list. The
  // question was about that game, and never goes on to the next one.
  useLayoutEffect(() => ask(false), [about]);
  // A filter that is set does not hide.
  const held = (["side", "from", "state", "sort"] as const).some(
    (k) => view[k] !== everything[k],
  );
  /** Takes games out of this list and goes on with the next one. */
  function away(act: () => void) {
    const stays = (c: Card) => !ids.includes(c.s.id);
    choose(
      (order.slice(place).find(stays) ?? order.slice(0, place).findLast(stays))
        ?.s.id,
    );
    act();
    done();
  }
  /** New reviews go back to their place in time, and the list to its top. */
  function looked(some: Card[]) {
    change(
      some.map((c) => c.s.id),
      { fresh: false },
    );
    choose(undefined);
    done();
  }
  function walk(by: number) {
    // The focus goes along, but not out of the search.
    if (!document.activeElement?.matches("input"))
      box.current
        ?.querySelector<HTMLElement>(".game[aria-current] .name")
        ?.focus({ preventScroll: true });
    const next = order[place + by];
    if (!next) return;
    if (place + by >= more) show(more + SHOWN);
    choose(next.s.id);
    ask(false);
  }
  useLayoutEffect(() => {
    const row = box.current?.querySelector(".game[aria-current]");
    if (!row) return;
    // The first game has the headings above it.
    if (place) row.scrollIntoView({ block: "nearest" });
    else box.current!.scrollTo(0, 0);
    // Enter opens the first game as soon as the room is there.
    if (came.current || document.activeElement?.closest(".game"))
      row.querySelector<HTMLElement>(".name")!.focus({ preventScroll: true });
    came.current = false;
  }, [now?.s.id, place < more]);
  // Another line above or below the list makes it shorter. The game that the
  // buttons are about stays in sight, and the high row is not cut in two.
  const frame = useFrame();
  useLayoutEffect(() => {
    const list = box.current!,
      one = ids.length === 1 && (asking || chosen.length > 0),
      row = list.querySelector(one ? "[data-ink]" : "[data-tall]");
    if (!row) return;
    const end = list.getBoundingClientRect().bottom,
      { top, bottom } = row.getBoundingClientRect();
    if (one || (top < end - 2 && bottom > end + 2))
      row.scrollIntoView({ block: "nearest" });
  }, [asking, !chosen.length, wide || held, frame]);
  // The rows stay as they are while others change, so they get one function.
  const hand = useRef((_c: Card, _pick: boolean) => {}),
    [press] = useState(() => (c: Card, pick: boolean) => hand.current(c, pick));
  hand.current = (c, one) => {
    ask(false);
    if (one || chosen.length) {
      const next = new Set(chosen.map((c) => c.s.id));
      if (!next.delete(c.s.id)) next.add(c.s.id);
      pick(next);
    } else if (c === now) open(c.s);
    else choose(c.s.id);
  };
  const back = view.tab === "archive",
    narrow = narrowed(view) > 0,
    n = list.length,
    /** So few games that the coach asks for more of them. */
    few = view.tab === "all" && !narrow && n > 0 && n < 5,
    /** The lines above the games of a short list. */
    lines = +(view.tab !== "new") + +(fresh.length > 0) + +!!trouble,
    /** Its games are twice as high if all of them have room in the eleven half
     * ranks that every window has for them. */
    tall = !few && lines + 2 * n < 12;
  /** The one thing to do. */
  const [next, go]: [string, () => void] = now
    ? [now.state === "reviewed" ? "Open review" : "Review", () => open(now.s)]
    : narrow
      ? ["Clear the filters", () => set({ ...everything, tab: view.tab })]
      : view.tab === "new" && connect
        ? ["Connect an account", connect]
        : view.tab === "all"
          ? ["Import a game", add]
          : ["Show all games", () => set({ tab: "all" })];
  const keys: Partial<Record<string, () => void>> = {
    ArrowDown: () => walk(1),
    ArrowUp: () => walk(-1),
    Enter: asking || chosen.length ? undefined : go,
    Escape: asking
      ? () => ask(false)
      : chosen.length
        ? done
        : narrow
          ? clear
          : undefined,
  };
  useKeys(keys);
  /** A filter says its name, or in ink what it is set to. */
  const filter = <K extends keyof View>(
    key: K,
    label: string,
    options: Options<View[K]>,
    rare?: boolean,
  ) => {
    const [, text, brief] =
      options.find(([v]) => v === view[key]) || options[0];
    return (
      <select
        aria-label={label}
        aria-current={view[key] !== everything[key] || undefined}
        className={rare ? "rare" : undefined}
        value={view[key]}
        onChange={(e) => set({ [key]: e.target.value } as Partial<View>)}
      >
        <button>
          <span>{brief || text}</span>
        </button>
        {options.map(([value, text, , count]) => (
          <option key={value} value={value}>
            {text}
            {count !== undefined && <small>{count.toLocaleString("en")}</small>}
          </option>
        ))}
      </select>
    );
  };
  const word = (c: Card) =>
    c.state === "reviewed"
      ? !c.accuracy && "Reviewed"
      : queue.now === c.s.id
        ? "Reviewing…"
        : inLine.has(c.s.id)
          ? "In line"
          : c.state === "part" && "Unfinished";
  let left = more;
  const rows = (cards: Card[], known = false, ready = false) => {
    const some = cards.slice(0, left);
    left -= some.length;
    return some.map((c) => (
      <Game
        key={c.s.id}
        {...{ c, known, press }}
        on={c === now}
        ink={chosen.length ? picked.has(c.s.id) : c === now}
        tall={tall || c === now}
        picked={picked.has(c.s.id)}
        fresh={!!c.s.fresh && !ready}
        state={word(c)}
      />
    ));
  };
  const onTheWay = queue.left > 0 && "Reviewing " + queue.left + " more",
    // Without any review the results stand at the edge.
    kind = "games" + (sum.reviewed ? " marked" : "") + (tall ? "" : " dated");
  const head = (
    <>
      {trouble && (
        <button className="entry trouble" title="Accounts" onClick={accounts}>
          <b className="bad">{trouble}</b>
        </button>
      )}
      {n > (few ? 2 : 0) && view.tab !== "new" && <Band sum={sum} />}
      {fresh.length > 0 && (
        <div className="entry">
          <span className="lead bad">{fresh.length}</span>
          <h3>{fresh.length === 1 ? "new review" : "new reviews"}</h3>
          <span className="fits">
            {onTheWay && <span className="soft">{onTheWay}</span>}
          </span>
          <button onClick={() => looked(fresh)}>Mark all as seen</button>
        </div>
      )}
    </>
  );
  const games = (
    <>
      {rows(fresh, false, true)}
      {groups.map(
        (g) =>
          left > 0 && [
            g.title && <Heading key={g.title} title={g.title} t={g} />,
            rows(g.cards, !!g.title),
          ],
      )}
      {n > more && (
        <button className="entry" onClick={() => show(more + SHOWN)}>
          <b>Show {Math.min(SHOWN, n - more)} more</b>
        </button>
      )}
    </>
  );
  /** What the coach says where the list leaves him room. */
  const [title, says] = few
    ? connect
      ? [
          "Where do you play?",
          "Connect your Chess.com or Lichess account, and your games come in by themselves.",
        ]
      : [
          "Play a few games",
          "They come in by themselves" +
            (queue.on ? ", and I review them for you." : "."),
        ]
    : now
      ? seen.title
        ? [seen.title, tell(seen.parts!, 4 - n)]
        : ["Shall we look at this one?", seen.moves]
      : narrow
        ? ["No games match", ""]
        : view.tab === "new"
          ? ["No new reviews", onTheWay ? onTheWay + " in the background." : ""]
          : [back ? "The archive is empty" : "No games yet", ""];
  return (
    <Stage
      name="library"
      colors={colors}
      field={
        <Board
          key={now?.s.id}
          grid={seen.p.board}
          pos={seen.p}
          last={seen.last}
          badge={seen.badge}
          theme={theme}
          flip={now?.mine === "black"}
        />
      }
    >
      <div className="seg find">
        <label className="entry">
          <Icon name="search" />
          <input
            aria-label="Search games"
            placeholder="Search"
            value={view.text}
            spellCheck={false}
            onChange={(e) => set({ text: e.target.value })}
            onKeyDown={(e) => {
              if (!keys[e.key]) return;
              e.preventDefault();
              keys[e.key]!();
            }}
          />
        </label>
        {narrow && n > 0 && <button onClick={clear}>Clear</button>}
        <button onClick={add}>Add games</button>
      </div>
      <div className="seg filters" data-spread={wide || held || undefined}>
        {filter("tab", "Show", [
          ["all", "All games", "Show", counts.all],
          ["new", "New reviews", "New", counts.new],
          ["archive", "Archive", undefined, counts.archive],
        ])}
        {filter("outcome", "Result", [
          ["any", "Any result", "Result"],
          ["won", "Won"],
          ["lost", "Lost"],
          ["drawn", "Drawn"],
        ])}
        {filter("opening", "Opening", [
          ["any", "Any opening", "Opening"],
          ...sum.openings.map((o): Options<string>[0] => [
            o.name,
            spelled(o.name),
            short(o.name),
            o.games,
          ]),
          // The chosen one stays, also when the other filters leave none of it.
          ...(view.opening === "any" ||
          sum.openings.some((o) => o.name === view.opening)
            ? []
            : [
                [
                  view.opening,
                  spelled(view.opening),
                  short(view.opening),
                  0,
                ] as Options<string>[0],
              ]),
        ])}
        {filter("speed", "Time", [
          ["any", "Any speed", "Speed"],
          ...speeds.map((k): Options<View["speed"]>[0] => [k, speedName[k]]),
        ])}
        {filter(
          "side",
          "Side",
          [
            ["any", "Both colors", "Color"],
            ["white", "As White", "White"],
            ["black", "As Black", "Black"],
          ],
          true,
        )}
        {filter(
          "from",
          "Source",
          [
            ["any", "Any source", "Source"],
            ...(Object.entries(sources) as Options<Card["from"]>),
          ],
          true,
        )}
        {filter(
          "state",
          "Review",
          [
            ["any", "Any state", "Review"],
            ["reviewed", "Reviewed"],
            ["open", "Not reviewed"],
          ],
          true,
        )}
        {filter(
          "sort",
          "Order",
          [
            ["newest", "Newest first", "Order"],
            ["oldest", "Oldest first", "Oldest"],
            ["best", "Best accuracy", "Best"],
            ["worst", "Worst accuracy", "Worst"],
          ],
          true,
        )}
        <button
          className="unfold"
          aria-expanded={wide || held}
          disabled={held}
          onClick={() => unfold(!wide)}
        >
          More
        </button>
      </div>
      {few || n < 4 ? (
        <>
          <div className={kind} role="group" aria-label="Games" ref={box}>
            {head}
            {games}
          </div>
          {/* A question or a selection takes the place of the coach. There is
              no room for both above the buttons. */}
          {!asking && !chosen.length && (
            <>
              <Say
                title={title}
                news={now?.s.id}
                foot={!few && now && <Course c={now} />}
              >
                {says}
              </Say>
              {few && connect && (
                <Rows>
                  <Row press={connect}>Connect an account</Row>
                </Rows>
              )}
            </>
          )}
        </>
      ) : (
        <>
          {tall && head}
          <Rest
            className={kind}
            unit={tall ? "var(--rank)" : undefined}
            label="Games"
            ref={box}
          >
            {!tall && head}
            {games}
          </Rest>
        </>
      )}
      {asking ? (
        <div className="entry chosen" role="alert">
          <b>
            Delete {chosen.length ? gamesIn(chosen.length) : "this game"} for
            good?
          </b>
          {some.some((c) => c.s.report) && (
            <span className="soft">
              {ids.length === 1
                ? "The review goes with it."
                : "The reviews go with them."}
            </span>
          )}
        </div>
      ) : (
        chosen.length > 0 && (
          <div className="entry chosen">
            <span className="lead">{chosen.length.toLocaleString("en")}</span>{" "}
            <b>selected</b>
            <button
              disabled={chosen.length === n}
              onClick={() => pick(new Set(list.map((c) => c.s.id)))}
            >
              Select all {n.toLocaleString("en")}
            </button>
            <button onClick={done}>Cancel</button>
          </div>
        )
      )}
      <div className="acts">
        {asking ? (
          <>
            <button autoFocus onClick={() => ask(false)}>
              Keep
            </button>
            <button className="sure" onClick={() => away(() => erase(ids))}>
              Delete for good
            </button>
          </>
        ) : (
          <>
            {now && (
              <>
                <button
                  title={back ? "Back to the library" : undefined}
                  onClick={() => away(() => change(ids, { archived: !back }))}
                >
                  {back ? "Put back" : "Archive"}
                </button>
                <button onClick={() => ask(true)}>Delete</button>
              </>
            )}
            {!chosen.length ? (
              <button className="go" onClick={go}>
                {next}
              </button>
            ) : (
              chosen.some((c) => c.s.fresh) && (
                <button onClick={() => looked(chosen)}>Mark as seen</button>
              )
            )}
          </>
        )}
      </div>
    </Stage>
  );
}
