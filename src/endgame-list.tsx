// The way to a lesson: the chosen one stands on the board, and the others of
// its kind are listed beside it.
import { Fragment, useLayoutEffect, useRef } from "react";
import { Icon, type Theme as Skin } from "./art";
import { Board } from "./board";
import { learned, levels, path, tally, upNext, type Lesson } from "./endings";
import { position } from "./game";
import { Rest, Say, Seg, Stage, useKeys } from "./kit";
import { isOwn } from "./own-endgames";
import type { Study } from "./store";
import { isDue, type Book, type Progress } from "./training";
/** What the list shows. It outlives a lesson, so coming back changes nothing. */
export type View = {
  /** 0 for all of them. */
  level: number;
  /** "" for all of them. Without one it is the kind of the next lesson. */
  kind?: string;
  /** The lesson on the board. Without one it is the next one on the way. */
  pick?: string;
  /** How far down the list was when a lesson was opened. */
  top: number;
  /** Set on the way back from a lesson, whose row gets the focus again. */
  back?: boolean;
};
export const wide: View = { level: 0, top: 0 };
/** The kinds in one word, as there are up to six beside each other. */
const short: Record<string, string> = {
  "Pawn endings": "Pawns",
  "Rook endings": "Rooks",
  "Queen endings": "Queens",
  "Minor pieces": "Pieces",
  "Your games": "Yours",
};
const state = (p?: Progress) =>
  !p ? "" : !learned(p) ? "Try again" : isDue(p) ? "Repeat" : "Learned";
const aim = (l: Lesson) => (l.goal === "win" ? "Win" : "Draw");
/** The level of a lesson, or the day of the game it comes from. */
export const placed = (l: Lesson, items: Study[]) => {
  const date = isOwn(l) && items.find((s) => s.id === l.study)?.date;
  return date
    ? new Date(date).toLocaleDateString("en", {
        day: "numeric",
        month: "short",
        // Within a year the day alone is clear.
        year: Date.now() - date > 3e10 ? "numeric" : undefined,
      })
    : levels[l.level];
};
/** What a lesson is called for a screen reader, which cannot see the rest. */
export const spoken = (l: Lesson, p?: Progress) =>
  [l.title, !isOwn(l) && levels[l.level], aim(l), state(p)]
    .filter(Boolean)
    .join(", ");
/** How many lessons there are of each kind, those of own games last. */
export const shares = (book: Book, own: Lesson[], level = 0) => [
  ...tally(book, level),
  ...(own.length
    ? [
        {
          kind: own[0].group,
          all: own.length,
          known: own.filter((l) => learned(book[l.id])).length,
        },
      ]
    : []),
];
/** The lesson to do next. With all of them learned, the first to come back. */
const leading = (book: Book, among: Lesson[]) =>
  upNext(book, "", Date.now(), among) ||
  among.reduce((a, b) => (book[b.id].due < book[a.id].due ? b : a));
/** A lesson in the list: what is known of it, its name, and what it asks for. */
function LessonRow({
  l,
  p,
  place,
  on,
  press,
}: {
  l: Lesson;
  p?: Progress;
  /** Its level or its day, unless the list says it already. */
  place?: string;
  on: boolean;
  press: () => void;
}) {
  const s = state(p);
  return (
    <button
      className="entry"
      data-lesson={isOwn(l) ? undefined : l.id}
      data-own={isOwn(l) ? l.id : undefined}
      aria-label={spoken(l, p)}
      aria-current={on || undefined}
      onClick={press}
    >
      {s === "Learned" ? (
        <span className="lead good">
          <Icon name="check" />
        </span>
      ) : (
        s && <span className="lead">{s === "Repeat" ? "Today" : "Again"}</span>
      )}
      <b>{l.title}</b>
      <span className="note">
        <span>{aim(l)}</span>
        {place && <span>, {place}</span>}
      </span>
    </button>
  );
}
export function EndgameList({
  book,
  skin,
  view,
  look,
  go,
  turn,
  own,
  items,
}: {
  book: Book;
  skin: Skin;
  view: View;
  look: (v: View) => void;
  /** Opens a lesson, with the first move when it was made here. */
  go: (id: string, begin?: string) => void;
  /** To the openings. */
  turn: () => void;
  /** The endgames of the student's games. */
  own: Lesson[];
  items: Study[];
}) {
  const scroller = useRef<HTMLDivElement>(null),
    came = useRef(view.back),
    walked = useRef(false);
  const parts = shares(book, own, view.level),
    wanted = view.kind ?? leading(book, path).group,
    // A level may have no lesson of the chosen kind.
    kind = parts.some((x) => x.kind === wanted && x.all) ? wanted : "",
    mine = !!kind && kind === own[0]?.group,
    level = path.filter((l) => !view.level || l.level === view.level),
    shown = mine
      ? own
      : kind
        ? level.filter((l) => l.group === kind)
        : view.level
          ? level
          : [...path, ...own],
    chosen = shown.find((l) => l.id === view.pick) || leading(book, shown),
    p = position(chosen.fen),
    counted = mine ? own : level,
    // A level has few lessons of each kind, so there they stand together.
    groups =
      kind || view.level
        ? [{ kind: "", known: 0, all: 0, list: shown }]
        : parts.map((x) => ({
            ...x,
            list: shown.filter((l) => l.group === x.kind),
          })),
    order = groups.flatMap((x) => x.list);
  const show = (to: Partial<View>) =>
    look({ ...view, kind: view.kind ?? kind, ...to });
  const open = (begin?: string) => {
    show({ pick: chosen.id, top: scroller.current!.scrollTop });
    go(chosen.id, begin);
  };
  const row = () =>
    scroller.current!.querySelector<HTMLElement>("[aria-current]");
  // Back from a lesson, the list stands where it was left. Another choice of
  // lessons begins at the top.
  useLayoutEffect(() => {
    scroller.current!.scrollTop = came.current ? view.top : 0;
    if (came.current) row()?.focus({ preventScroll: true });
    came.current = false;
  }, [kind, view.level]);
  useLayoutEffect(() => {
    row()?.scrollIntoView({ block: "nearest" });
    if (walked.current) row()?.focus({ preventScroll: true });
    walked.current = false;
  }, [chosen.id, kind, view.level]);
  const step = (by: number) => () => {
    const to = order[order.indexOf(chosen) + by];
    if (!to) return;
    walked.current = true;
    show({ pick: to.id });
  };
  useKeys({ ArrowUp: step(-1), ArrowDown: step(1), Enter: () => open() });
  const known = learned(book[chosen.id]);
  return (
    <Stage
      name="endgames"
      field={
        <Board
          key={chosen.id}
          grid={p.board}
          pos={p}
          theme={skin}
          flip={chosen.side === "black"}
          move={p.turn === chosen.side ? open : undefined}
        />
      }
    >
      <Seg
        label="Learn"
        value="endgames"
        options={[
          ["openings", "Openings"],
          ["endgames", "Endgames"],
        ]}
        choose={(id) => id === "openings" && turn()}
      />
      <Say className="idea" title={chosen.title} least={4}>
        {chosen.idea}
      </Say>
      <div className="seg kinds" role="group" aria-label="Kind">
        {parts.map((x) => (
          <button
            key={x.kind}
            title={
              x.kind +
              (x.all ? ", " + x.known + " of " + x.all + " learned" : ", none")
            }
            disabled={!x.all}
            aria-pressed={x.kind === kind}
            onClick={() =>
              show({ kind: x.kind === kind ? "" : x.kind, pick: undefined })
            }
          >
            {short[x.kind] || x.kind}
          </button>
        ))}
      </div>
      <Rest
        className={order.length < 4 ? "few" : ""}
        label={kind || "All endgames"}
        ref={scroller}
      >
        <div className="entry filter">
          {/* Endgames of own games have no level. */}
          {!mine && (
            <select
              aria-label="Level"
              value={view.level}
              onChange={(e) =>
                show({ level: +e.target.value, pick: undefined })
              }
            >
              {["All levels", ...levels.slice(1)].map((name, level) => (
                <option key={name} value={level}>
                  {name}
                </option>
              ))}
            </select>
          )}
          <span className="note" title="Lessons played without a mistake">
            {counted.filter((l) => learned(book[l.id])).length} of{" "}
            {counted.length} learned
          </span>
        </div>
        {groups.map(({ kind, known, all, list }) => (
          <Fragment key={kind}>
            {kind && (
              <h3>
                {kind}
                <span className="soft">
                  {known} of {all}
                </span>
              </h3>
            )}
            {list.map((l) => (
              <LessonRow
                key={l.id}
                l={l}
                p={book[l.id]}
                place={view.level && !mine ? undefined : placed(l, items)}
                on={l === chosen}
                press={() => (l === chosen ? open() : show({ pick: l.id }))}
              />
            ))}
          </Fragment>
        ))}
      </Rest>
      <div className="acts">
        <button
          className="go"
          aria-label={(known ? "Repeat " : "Start ") + spoken(chosen)}
          onClick={() => open()}
        >
          {known ? "Repeat" : "Start"}
        </button>
      </div>
    </Stage>
  );
}
