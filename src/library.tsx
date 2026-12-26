import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Diagram } from "./board";
import { Icon, type Theme } from "./art";
import { Guide } from "./coach";
import { waiting } from "./inbox";
import { speeds } from "./online";
import {
  describe,
  everything,
  grouped,
  narrowed,
  shelf,
  summary,
  type Card,
  type View,
} from "./shelf";
import { Band, Curve, Score } from "./shelf-band";
import type { Study } from "./store";
import { siteName, speedName } from "./sync";
import "./library.css";
const day = (c: Card) => {
  // Only a pasted game needs its tag. The others know when they were played,
  // and their tag may be the day in another time zone.
  const date = c.s.match || c.s.source ? "" : c.g.headers.get("Date") || "";
  const d = /^\d{4}\.\d\d\.\d\d$/.test(date)
    ? new Date(date.replaceAll(".", "-") + "T12:00")
    : new Date(c.s.date);
  return d.toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
};
const sources = {
  "chess.com": siteName["chess.com"],
  lichess: siteName.lichess,
  bot: "Bots",
  file: "Pasted",
};
const SHOWN = 90;
/** With a handful of games each one gets a larger card. */
const sizeOf = (n: number) => (n <= 4 ? "large" : n <= 8 ? "roomy" : "");
/** The moves in pairs: "1.", "e4" and "e5", then "2.", "Nf3" and "Nc6". */
const written = (c: Card) => {
  const sans = [...c.g.moves.mainline()].map((m) => m.san);
  return sans.flatMap((san, i) =>
    i % 2 ? [] : [[i / 2 + 1 + ".", san, sans[i + 1]]],
  );
};
export function Library({
  items,
  book,
  theme,
  me,
  start,
  queue,
  open,
  add,
  connect,
  change,
  erase,
}: {
  items: Study[];
  book: string;
  theme: Theme;
  /** The student's name in games that were pasted in. */
  me: string;
  /** The tab to begin on. */
  start?: View["tab"];
  /** Reviews running in the background. */
  queue: { now?: string; left: number; on: boolean };
  open: (s: Study) => void;
  add: () => void;
  /** Opens the window with the connected accounts. */
  connect?: () => void;
  /** Changes something about a few games, such as putting them away. */
  change: (ids: string[], patch: Partial<Study>) => void;
  /** Removes games for good. */
  erase: (ids: string[]) => void;
}) {
  const [view, setView] = useState<View>({
      ...everything,
      tab: start || "all",
    }),
    [picked, pick] = useState<Set<string>>(new Set()),
    [asking, ask] = useState(false),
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
  const sum = useMemo(() => summary(cards, view), [cards, view]);
  // The headings count all of their games, also those that are not shown yet.
  const shown = useMemo(() => {
    let left = more;
    return grouped(list, view).flatMap((g) => {
      const some = g.cards.slice(0, left);
      left -= some.length;
      return some.length ? [{ ...g, cards: some }] : [];
    });
  }, [list, view, more]);
  const counts = useMemo(() => {
    const of = (tab: View["tab"]) =>
      shelf(cards, { ...everything, tab }).length;
    return { new: of("new"), all: of("all"), archive: of("archive") };
  }, [cards]);
  // Another choice of games is read from its first one.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.scrollTo(0, 0);
  }, [view]);
  const set = (patch: Partial<View>) => {
    setView({ ...view, ...patch });
    show(SHOWN);
    if (patch.tab) {
      pick(new Set());
      ask(false);
    }
  };
  function toggle(id: string) {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    pick(next);
    ask(false);
  }
  const chosen = list.filter((c) => picked.has(c.s.id)),
    ids = chosen.map((c) => c.s.id);
  const done = () => {
    pick(new Set());
    ask(false);
  };
  const choice = <K extends keyof View>(
    key: K,
    label: string,
    options: [View[K], string][],
  ) => (
    <select
      aria-label={label}
      className={view[key] !== everything[key] ? "set" : ""}
      value={view[key]}
      onChange={(e) => set({ [key]: e.target.value } as Partial<View>)}
    >
      {options.map(([value, text]) => (
        <option key={value} value={value}>
          {text}
        </option>
      ))}
    </select>
  );
  const fresh = counts.new,
    size = sizeOf(list.length),
    /** So few games that the ways to more of them stand next to them. */
    short = size === "large" && view.tab === "all" && !narrowed(view);
  const cardOf = (c: Card) => {
    const { s } = c,
      on = picked.has(s.id);
    return (
      <div
        key={s.id}
        role="button"
        tabIndex={0}
        className={"game" + (on ? " picked" : "") + (s.fresh ? " fresh" : "")}
        onClick={() => (picked.size ? toggle(s.id) : open(s))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target === e.currentTarget) open(s);
        }}
      >
        <Diagram
          p={c.p}
          theme={theme}
          last={c.last}
          flip={c.mine === "black"}
        />
        <span className="game-text">
          {[true, false].map((white) => {
            const won = c.result === (white ? "1-0" : "0-1"),
              elo = c.elo[white ? 0 : 1];
            return (
              <span
                key={String(white)}
                className={"player" + (won ? " won" : "")}
              >
                <i className={white ? "disc" : "disc black"} />
                <b>{white ? c.white : c.black}</b>
                {elo && <small>{elo}</small>}
                {c.accuracy && (
                  <strong title="Accuracy">
                    {c.accuracy(white).toFixed(1)}
                  </strong>
                )}
              </span>
            );
          })}
          <span className="game-more">{c.opening || "Custom position"}</span>
          {size &&
            (s.report?.complete ? (
              <Curve rows={s.report.rows} />
            ) : (
              <span className="band-moves">
                {written(c).map(([n, white, black]) => (
                  <Fragment key={n}>
                    <span>
                      <span>{n}</span> <span>{white}</span> <span>{black}</span>
                    </span>{" "}
                  </Fragment>
                ))}
              </span>
            ))}
          <span className="game-tags">
            {c.outcome && <i className={c.outcome}>{c.outcome}</i>}
            <i>{sources[c.from]}</i>
            {s.match?.coach && <i>With coach</i>}
            {c.speed && <i>{speedName[c.speed]}</i>}
          </span>
          <span className="game-foot">
            {/* The accuracy already says that a game is reviewed. */}
            {(!c.accuracy || s.fresh) && (
              <em
                className={
                  c.state === "reviewed"
                    ? "done"
                    : c.state === "part" || inLine.has(s.id)
                      ? "part"
                      : ""
                }
              >
                {s.fresh
                  ? "New review"
                  : c.state === "reviewed"
                    ? "Reviewed"
                    : queue.now === s.id
                      ? "Reviewing…"
                      : inLine.has(s.id)
                        ? "In line"
                        : c.state === "part"
                          ? "Unfinished"
                          : "Not reviewed"}
              </em>
            )}
            <small>
              {!c.outcome && c.result && c.result !== "*"
                ? c.result.replaceAll("1/2", "½") + " · "
                : ""}
              {c.moves} moves · {day(c)}
            </small>
          </span>
        </span>
        <button
          className="pick"
          aria-pressed={on}
          aria-label={on ? "Deselect" : "Select"}
          title={on ? "Deselect" : "Select"}
          onClick={(e) => {
            e.stopPropagation();
            toggle(s.id);
          }}
        />
        <button
          className="put"
          title={s.archived ? "Back to the library" : "Archive"}
          onClick={(e) => {
            e.stopPropagation();
            change([s.id], { archived: !s.archived });
          }}
        >
          <Icon name={s.archived ? "undo" : "save"} size={16} />
        </button>
      </div>
    );
  };
  return (
    <section className="library">
      <div className="openings-head">
        <h1>Library</h1>
        <div className="sides" role="tablist">
          {(
            [
              ["new", "New reviews"],
              ["all", "All games"],
              ["archive", "Archive"],
            ] as const
          ).map(([tab, name]) => (
            <button
              key={tab}
              role="tab"
              aria-selected={view.tab === tab}
              aria-pressed={view.tab === tab}
              onClick={() => set({ tab })}
            >
              {name}
              <small className={tab === "new" && fresh ? "hot" : ""}>
                {counts[tab]}
              </small>
            </button>
          ))}
        </div>
        <label className="find">
          <Icon name="search" size={17} />
          <input
            aria-label="Search games"
            placeholder="Search players, openings or dates"
            value={view.text}
            onChange={(e) => set({ text: e.target.value })}
          />
        </label>
      </div>
      <div className="shelf-filters">
        {choice("from", "Source", [
          ["any", "Any source"],
          ...(Object.entries(sources) as [Card["from"], string][]),
        ])}
        {choice("outcome", "Result", [
          ["any", "Any result"],
          ["won", "Won"],
          ["lost", "Lost"],
          ["drawn", "Drawn"],
        ])}
        {choice("side", "Side", [
          ["any", "Both sides"],
          ["white", "As White"],
          ["black", "As Black"],
        ])}
        {choice("speed", "Time", [
          ["any", "Any speed"],
          ...speeds.map((k) => [k, speedName[k]] as [View["speed"], string]),
        ])}
        {choice("state", "Review", [
          ["any", "Any state"],
          ["reviewed", "Reviewed"],
          ["open", "Not reviewed"],
        ])}
        {choice("sort", "Order", [
          ["newest", "Newest first"],
          ["oldest", "Oldest first"],
          ["best", "Best accuracy"],
          ["worst", "Worst accuracy"],
        ])}
        {narrowed(view) > 0 && (
          <button
            className="clear"
            onClick={() =>
              setView({ ...everything, tab: view.tab, sort: view.sort })
            }
          >
            Clear
          </button>
        )}
      </div>
      {view.tab === "new" && (queue.left > 0 || fresh > 0) && (
        <div className="due">
          <Guide mood={fresh ? "happy" : "calm"} />
          <b>
            {fresh
              ? fresh + (fresh === 1 ? " review" : " reviews") + " to look at"
              : "Nothing to look at yet"}
            {queue.left > 0 &&
              " · reviewing " + queue.left + " more in the background"}
          </b>
          {fresh > 0 && (
            <button
              className="outline"
              onClick={() =>
                change(
                  shelf(cards, { ...everything, tab: "new" }).map(
                    (c) => c.s.id,
                  ),
                  { fresh: false },
                )
              }
            >
              Mark all as seen
            </button>
          )}
        </div>
      )}
      {view.tab !== "new" && counts[view.tab] > 2 && list.length > 0 && (
        <Band
          sum={sum}
          opening={view.opening}
          choose={(opening) => set({ opening })}
        />
      )}
      {list.length ? (
        <div
          className={"games " + size + (short && list.length < 2 ? " one" : "")}
          ref={box}
        >
          {shown.map((g) => (
            <Fragment key={g.title}>
              {g.title && (
                <h2 className="shelf-date">
                  {g.title}
                  <small>{g.games}</small>
                  <Score t={g} />
                </h2>
              )}
              {g.cards.map(cardOf)}
            </Fragment>
          ))}
          {short && (
            <div className="shelf-add">
              <button onClick={add}>
                <Icon name="upload" size={26} />
                Import a game
              </button>
              {connect && (
                <button onClick={connect}>
                  <Icon name="flip" size={26} />
                  Connect an account
                </button>
              )}
            </div>
          )}
          {list.length > more && (
            <button className="outline rest" onClick={() => show(more + SHOWN)}>
              Show {Math.min(SHOWN, list.length - more)} more
            </button>
          )}
        </div>
      ) : (
        <div className="empty">
          <Guide />
          <h2>
            {view.tab === "new"
              ? "No new reviews"
              : narrowed(view)
                ? "No games match"
                : view.tab === "archive"
                  ? "The archive is empty"
                  : "No games yet"}
          </h2>
          {view.tab === "new" ? (
            <>
              {connect && (
                <button className="primary" onClick={connect}>
                  Connect an account
                </button>
              )}
            </>
          ) : narrowed(view) ? (
            <button
              className="outline"
              onClick={() => setView({ ...everything, tab: view.tab })}
            >
              Clear the filters
            </button>
          ) : (
            view.tab === "all" && (
              <button className="primary" onClick={add}>
                Import a game
              </button>
            )
          )}
        </div>
      )}
      {!!chosen.length && (
        <div className="chosen" role="toolbar">
          {asking ? (
            <>
              <b>
                Delete {ids.length} {ids.length === 1 ? "game" : "games"} for
                good? The reviews go with them.
              </b>
              <div className="spacer" />
              <button
                className="outline danger"
                onClick={() => {
                  erase(ids);
                  done();
                }}
              >
                Delete for good
              </button>
              <button className="outline" onClick={() => ask(false)}>
                Keep
              </button>
            </>
          ) : (
            <>
              <b>{ids.length} selected</b>
              <button onClick={() => pick(new Set(list.map((c) => c.s.id)))}>
                Select all {list.length}
              </button>
              <div className="spacer" />
              {chosen.some((c) => c.s.fresh) && (
                <button
                  className="outline"
                  onClick={() => {
                    change(ids, { fresh: false });
                    done();
                  }}
                >
                  Mark as seen
                </button>
              )}
              <button
                className="outline"
                onClick={() => {
                  change(ids, { archived: view.tab !== "archive" });
                  done();
                }}
              >
                {view.tab === "archive" ? "Back to the library" : "Archive"}
              </button>
              <button className="outline danger" onClick={() => ask(true)}>
                Delete
              </button>
              <button title="Cancel" onClick={done}>
                <Icon name="close" />
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
