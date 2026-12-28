// All endgame lessons at a glance: what comes next, how far each kind is, and
// a small board for every position.
import { useLayoutEffect, useMemo, useRef } from "react";
import { Icon, Piece, type Theme as Skin } from "./art";
import { Diagram } from "./board";
import {
  kinds,
  learned,
  levels,
  path,
  tally,
  upNext,
  type Lesson,
} from "./endings";
import { position } from "./game";
import { isDue, type Book, type Progress } from "./training";
import "./endgame-list.css";
/** What the list shows. It outlives a lesson, so coming back changes nothing. */
export type View = {
  /** 0 for all of them. */
  level: number;
  /** "" for all of them. */
  kind: string;
  /** How far down the list was when a lesson was opened. */
  top: number;
  /** The lesson whose card was opened, or "" for the large one on top. */
  card?: string;
};
export const wide: View = { level: 0, kind: "", top: 0 };
/** The piece that stands for each kind of ending. */
const signs: Record<string, string> = {
  Checkmates: "K",
  "Pawn endings": "P",
  "Rook endings": "R",
  "Queen endings": "Q",
  "Minor pieces": "B",
};
const state = (p?: Progress) =>
  !p
    ? undefined
    : !learned(p)
      ? (["low", "Try again"] as const)
      : isDue(p)
        ? (["mid", "Repeat"] as const)
        : (["high", "Learned"] as const);
const aim = (l: Lesson) => (l.goal === "win" ? "Win" : "Draw");
/** What a card says to a screen reader, which cannot see the dots. */
const spoken = (l: Lesson, s = "") =>
  [l.title, levels[l.level], aim(l), ...(s ? [s] : [])].join(", ");
/** The level as one to four dots. */
export const Pips = ({ level }: { level: number }) => (
  <span className="endgame-pips" title={levels[level]}>
    {levels.slice(1).map((name, i) => (
      <i key={name} className={i < level ? "on" : ""} />
    ))}
  </span>
);
export function EndgameList({
  book,
  skin,
  view,
  look,
  go,
  own,
}: {
  book: Book;
  skin: Skin;
  view: View;
  look: (v: View) => void;
  go: (id: string) => void;
  /** The endgames of the student's games. */
  own: Lesson[];
}) {
  const scroller = useRef<HTMLDivElement>(null),
    boards = useMemo(
      () => new Map(path.map((l) => [l.id, position(l.fen)])),
      [],
    );
  // Back from a lesson, the list stands where it was left.
  useLayoutEffect(() => {
    if (view.card === undefined || !scroller.current) return;
    scroller.current.scrollTop = view.top;
    const card = scroller.current.querySelector<HTMLElement>(
      view.card?.startsWith("own:")
        ? `[data-own="${CSS.escape(view.card)}"]`
        : view.card
          ? "[data-lesson=" + view.card + "]"
          : ".endgame-next",
    );
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest" });
  }, []);
  const parts = tally(book, view.level),
    known = path.filter((l) => learned(book[l.id])).length,
    // A level may have no lesson of the chosen kind.
    kind = parts.some((x) => x.kind === view.kind && x.all) ? view.kind : "",
    shown = path.filter(
      (l) =>
        (!kind || l.group === kind) && (!view.level || l.level === view.level),
    ),
    // With all of them learned, the one that comes back first.
    next =
      upNext(book, "", Date.now(), shown) ||
      shown.reduce((a, b) => (book[b.id].due < book[a.id].due ? b : a)),
    few = !!(kind || view.level),
    // A level has few lessons of each kind, so there they stand together.
    groups =
      view.level && !kind
        ? [{ name: levels[view.level], list: shown }]
        : kinds.map((name) => ({
            name,
            list: shown.filter((l) => l.group === name),
          }));
  const open = (l: Lesson, card: string) => {
    look({ ...view, top: scroller.current?.scrollTop || 0, card });
    go(l.id);
  };
  return (
    <section className="openings train endgame-room">
      <div className="openings-head">
        <h1>Endgames</h1>
        <div className="sides">
          {["All", ...levels.slice(1)].map((name, level) => (
            <button
              key={name}
              aria-pressed={view.level === level}
              onClick={() => look({ ...view, level })}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="spacer" />
        <div className="level" title="Lessons played without a mistake">
          <small>Learned</small>
          <b>
            {known} / {path.length}
          </b>
        </div>
      </div>
      <div className="train-scroll" ref={scroller}>
        <div className="endgame-top">
          <button
            className="endgame-next"
            aria-label={
              (learned(book[next.id]) ? "Repeat " : "Play ") + spoken(next)
            }
            onClick={() => open(next, "")}
          >
            <Diagram
              p={boards.get(next.id)!}
              theme={skin}
              flip={next.side === "black"}
            />
            <span>
              <b>{next.title}</b>
              <span className="endgame-facts">
                <Pips level={next.level} />
                <small className={next.goal}>{aim(next)}</small>
              </span>
              <i>
                {learned(book[next.id]) ? "Repeat" : "Play"}{" "}
                <Icon name="arrow" />
              </i>
            </span>
          </button>
          {parts.map((x) => (
            <button
              key={x.kind}
              className="endgame-kind"
              disabled={!x.all}
              aria-pressed={x.kind === kind}
              onClick={() =>
                look({ ...view, kind: x.kind === kind ? "" : x.kind })
              }
            >
              <Piece k={signs[x.kind] || "K"} theme={skin} />
              <b>{x.kind}</b>
              <small>{x.all ? x.known + " / " + x.all : "—"}</small>
              <span className="track">
                <i style={{ width: (x.known / (x.all || 1)) * 100 + "%" }} />
              </span>
            </button>
          ))}
        </div>
        {!few && own.length > 0 && (
          <div className="endgame-own">
            <h2>From your games</h2>
            <div>
              {own.map((l) => {
                const s = state(book[l.id]);
                return (
                  <button
                    key={l.id}
                    data-own={l.id}
                    aria-label={[l.title, aim(l), ...(s ? [s[1]] : [])].join(
                      ", ",
                    )}
                    onClick={() => open(l, l.id)}
                  >
                    <Diagram
                      p={position(l.fen)}
                      theme={skin}
                      flip={l.side === "black"}
                    />
                    <b>{l.title}</b>
                    <span className="endgame-facts">
                      <small className={l.goal}>{aim(l)}</small>
                      {s && <em className={s[0]}>{s[1]}</em>}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {groups.map(
          ({ name, list }) =>
            list.length > 0 && (
              <div key={name + view.level + kind} className="endgame-group">
                {/* A single group has its name on the button that is pressed. */}
                {!few && <h2>{name}</h2>}
                <div className={"endgame-grid" + (few ? " few" : "")}>
                  {list.map((l) => {
                    const s = state(book[l.id]);
                    return (
                      <button
                        key={l.id}
                        data-lesson={l.id}
                        aria-label={spoken(l, s?.[1])}
                        onClick={() => open(l, l.id)}
                      >
                        <Diagram
                          p={boards.get(l.id)!}
                          theme={skin}
                          flip={l.side === "black"}
                        />
                        <b>{l.title}</b>
                        <span className="endgame-facts">
                          <Pips level={l.level} />
                          <small className={l.goal}>{aim(l)}</small>
                          {s && <em className={s[0]}>{s[1]}</em>}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ),
        )}
      </div>
    </section>
  );
}
