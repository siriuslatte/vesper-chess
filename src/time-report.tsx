// The Time page of the Progress room: where the clock goes, and which mistakes
// came from rushing.
import { useMemo, useState } from "react";
import { Icon, Piece, type Theme } from "./art";
import { Badge } from "./badge";
import { Ring } from "./bits";
import { Diagram } from "./board";
import { Guide } from "./coach";
import { replay } from "./game";
import type { Mine, PageProps } from "./games";
import { formatTime } from "./match";
import type { Speed } from "./online";
import { speedName } from "./sync";
import {
  byPace,
  byPhase,
  course,
  FEW,
  kinds,
  longest,
  lows,
  people,
  rushed,
  timed,
  TROUBLE,
  written,
  type Point,
  type Rush,
} from "./pace";
import "./time-report.css";
const names = { ...speedName, all: "All" };
const percent = (x: number) => Math.round(x * 100) + "%";
const clock = (s: number) => formatTime(s * 1000);
/** How long a think took: "4.2 s", "38 s" or "1:27". No move takes no time. */
const took = (s: number) =>
  s >= 59.5
    ? clock(Math.round(s))
    : s < 0.05
      ? "<1 s"
      : (s < 9.95 && s % 1 ? s.toFixed(1) : Math.round(s)) + " s";
type Open = PageProps["open"];
/** The two clocks through the game, with the numbers of one move above it. */
function Course({ points }: { points: Point[] }) {
  const [at, look] = useState<number>();
  const last = points.length - 1,
    now = points[Math.min(at ?? last, last)],
    // An increment can lift a clock a little above where it began.
    top = Math.max(1, ...points.flatMap((p) => [p.me, p.foe ?? 0])),
    x = (move: number) => ((move - 1) * 100) / Math.max(1, last),
    y = (share: number) => 100 - (share * 100) / top;
  const line = (key: "me" | "foe") =>
    points
      .flatMap((p) => {
        const v = p[key];
        return v === undefined ? [] : [x(p.move) + "," + y(v)];
      })
      .join(" ");
  const find = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect(),
      share = (e.clientX - box.left) / box.width;
    look(Math.max(0, Math.min(last, Math.round(share * last))));
  };
  return (
    <div className="card time-course">
      <div className="time-head">
        <h2>Time left</h2>
        <dl>
          <div>
            <dt>Move</dt>
            <dd>{now.move}</dd>
          </div>
          <div className="me">
            <dt>You</dt>
            <dd>{percent(now.me)}</dd>
          </div>
          {now.foe !== undefined && (
            <div className="foe">
              <dt>Opponents</dt>
              <dd>{percent(now.foe)}</dd>
            </div>
          )}
          <div>
            <dt>Games</dt>
            <dd>{now.games}</dd>
          </div>
        </dl>
      </div>
      <div className="time-plot">
        <div
          className="time-field"
          tabIndex={0}
          role="slider"
          aria-label="Move"
          aria-valuemin={1}
          aria-valuemax={last + 1}
          aria-valuenow={now.move}
          aria-valuetext={
            "Move " +
            now.move +
            ", you " +
            percent(now.me) +
            (now.foe === undefined ? "" : ", opponents " + percent(now.foe))
          }
          onPointerMove={find}
          onPointerLeave={() => look(undefined)}
          onBlur={() => look(undefined)}
          onKeyDown={(e) => {
            const step = {
              ArrowLeft: -1,
              ArrowDown: -1,
              ArrowRight: 1,
              ArrowUp: 1,
              Home: -last,
              End: last,
            }[e.key];
            if (!step) return;
            e.preventDefault();
            look(Math.max(0, Math.min(last, (at ?? last) + step)));
          }}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            {[1, 0.5, 0].map((v) => (
              <path key={v} d={"M0 " + y(v) + "H100"} className="time-grid" />
            ))}
            <rect
              className="time-danger"
              y={y(TROUBLE)}
              width="100"
              height={100 - y(TROUBLE)}
            />
            <g className="time-draw">
              <polygon
                className="time-wash"
                points={"0,100 " + line("me") + " 100,100"}
              />
              <polyline className="time-foe" points={line("foe")} />
              <polyline className="time-me" points={line("me")} />
            </g>
          </svg>
          {[1, 0.5, 0].map((v) => (
            <span key={v} className="time-y" style={{ top: y(v) + "%" }}>
              {percent(v)}
            </span>
          ))}
          <i className="time-rule" style={{ left: x(now.move) + "%" }} />
          {now.foe !== undefined && (
            <i
              className="time-dot foe"
              style={{ left: x(now.move) + "%", top: y(now.foe) + "%" }}
            />
          )}
          <i
            className="time-dot me"
            style={{ left: x(now.move) + "%", top: y(now.me) + "%" }}
          />
          {points
            .filter((p) => p.move === 1 || p.move % 10 === 0)
            .map((p) => (
              <span
                key={p.move}
                className="time-x"
                style={{ left: x(p.move) + "%" }}
              >
                {p.move}
              </span>
            ))}
        </div>
      </div>
    </div>
  );
}
const pieces = { Opening: "P", Middlegame: "Q", Endgame: "K" };
function Parts({ games }: { games: Mine[] }) {
  const list = useMemo(() => byPhase(games), [games]),
    most = Math.max(...list.flatMap((p) => [p.me ?? 0, p.foe ?? 0]));
  const bar = (who: "me" | "foe", v?: number) => (
    <div className={"time-bar " + who}>
      <i style={{ width: v ? Math.max(1, (v * 100) / most) + "%" : 0 }} />
      <b>{v === undefined ? "—" : took(v)}</b>
    </div>
  );
  return (
    <div className="card time-parts">
      <h2>Time per move</h2>
      <div className="time-stack">
        {list
          .filter((p) => p.share >= 0.005)
          .map((p) => (
            <span
              key={p.phase}
              className={"time-" + p.phase}
              style={{ flexGrow: p.share }}
              title={p.phase + " · " + percent(p.share) + " of your time"}
            />
          ))}
      </div>
      {list.map((p) => (
        <div key={p.phase} className="time-part" title={p.moves + " moves"}>
          <span className={"time-chip time-" + p.phase}>
            <Piece k={pieces[p.phase]} />
          </span>
          <div>
            {p.phase}
            {p.share > 0 && (
              <small>{p.share < 0.005 ? "<1%" : percent(p.share)}</small>
            )}
          </div>
          <div>
            {(p.me !== undefined || p.foe === undefined) && bar("me", p.me)}
            {p.foe !== undefined && bar("foe", p.foe)}
          </div>
        </div>
      ))}
    </div>
  );
}
function Rushed({
  list,
  theme,
  open,
  practice,
}: {
  list: Rush[];
  theme: Theme;
  open: Open;
  practice: () => void;
}) {
  // The number can run into the thousands, which is too many boards.
  const [all, showAll] = useState(false),
    some = 4,
    most = 100;
  return (
    <div className="card time-rushed">
      <div className="time-head">
        <h2>Rushed mistakes</h2>
        <em className="low">{list.length}</em>
        <div className="spacer" />
        {list.length > some && (
          <button aria-expanded={all} onClick={() => showAll(!all)}>
            {all ? "Show fewer" : list.length > most ? "Show more" : "Show all"}
          </button>
        )}
        <button className="primary" onClick={practice}>
          Practice <Icon name="arrow" size={16} />
        </button>
      </div>
      <div className="time-slips">
        {list.slice(0, all ? most : some).map((x) => (
          <Slip key={x.slip.id} {...{ x, theme, open }} />
        ))}
      </div>
    </div>
  );
}
function Slip({ x, theme, open }: { x: Rush; theme: Theme; open: Open }) {
  const { g, i, slip } = x;
  const p = useMemo(
    () => replay({ fen: slip.fen, moves: g.ucis.slice(0, i + 1) }).p,
    [g, i, slip.fen],
  );
  return (
    <button
      aria-label={written(g, i) + " against " + g.foe}
      onClick={() => open(g.id, i + 1)}
    >
      <Diagram p={p} theme={theme} flip={!g.white} last={g.ucis[i]} />
      <span>
        <b>
          <Badge name={slip.row.label} />
          {written(g, i)}
        </b>
        <strong>{took(x.spent)}</strong>
        <small title="On your clock">
          <Icon name="clock" size={15} />
          {clock(x.before)}
        </small>
        <small className="time-name">{g.foe}</small>
      </span>
    </button>
  );
}
const paceNames = { fast: "Fast", normal: "Normal", slow: "Slow" };
function Paces({ list }: { list: ReturnType<typeof byPace> }) {
  const most = Math.max(
    0.1,
    ...list.flatMap((p) => [p.me.rate ?? 0, p.foe.rate ?? 0]),
  );
  const column = (
    who: "me" | "foe",
    c: { moves: number; wrong: number; rate?: number },
  ) =>
    c.rate !== undefined && (
      <div
        className={who}
        title={
          (who === "me" ? "You" : "Opponents") +
          " · " +
          c.wrong +
          " of " +
          c.moves +
          " moves"
        }
      >
        <b>{percent(c.rate)}</b>
        {/* The highest one leaves room for the number above it. */}
        <i style={{ height: "calc((100% - 22px) * " + c.rate / most + ")" }} />
      </div>
    );
  return (
    <div className="card time-paces">
      <h2>Mistakes by thinking time</h2>
      <div className="time-columns">
        {list.map((p) => (
          <div key={p.pace}>
            <div>
              {column("me", p.me)}
              {column("foe", p.foe)}
              {p.me.rate === undefined && p.foe.rate === undefined && "—"}
            </div>
            <span>{paceNames[p.pace]}</span>
            <small>{p.seconds === undefined ? "—" : took(p.seconds)}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
const Flag = () => (
  <svg viewBox="0 0 12 14" width="15" height="18" aria-hidden>
    <path d="M2 1v12" stroke="#edf1ea" strokeWidth="1.6" />
    <path d="M2.800 1.500h8l-2 2.500 2 2.500h-8z" fill="#e0705f" />
  </svg>
);
/** The lowest clock of every game, the newest on the right. */
function Lowest({ games, open }: { games: Mine[]; open: Open }) {
  const list = useMemo(() => lows(games), [games]),
    low = list.filter((x) => x.share < TROUBLE).length,
    lost = list.filter((x) => x.flagged).length;
  return (
    <div className="card time-lows">
      <h2>Lowest clock</h2>
      <div className="time-low">
        {list.slice(-30).map((x) => (
          <button
            key={x.g.id}
            className={x.share < TROUBLE ? "low" : ""}
            title={
              x.g.foe + " · " + (x.flagged ? "Lost on time" : clock(x.seconds))
            }
            aria-label={
              x.g.foe +
              ", " +
              (x.flagged ? "lost on time" : clock(x.seconds) + " left")
            }
            onClick={() => open(x.g.id, x.i + 1)}
          >
            {x.flagged && <Flag />}
            <i style={{ height: Math.min(100, x.share * 100) + "%" }} />
          </button>
        ))}
        <span className="time-mark">
          <b>{percent(TROUBLE)}</b>
        </span>
      </div>
      <div className="time-sums">
        <div>
          <b>{low}</b>
          <small>/ {list.length}</small>
          <span>Under {percent(TROUBLE)}</span>
        </div>
        <div>
          <b>{lost}</b>
          <small>/ {list.length}</small>
          <span>Lost on time</span>
        </div>
      </div>
    </div>
  );
}
function Longest({
  list,
  open,
}: {
  list: ReturnType<typeof longest>;
  open: Open;
}) {
  return (
    <div className="card time-longest">
      <h2>Longest thinks</h2>
      {list.map((x) => (
        <button
          key={x.g.id + ":" + x.i}
          title={x.g.foe}
          onClick={() => open(x.g.id, x.i + 1)}
        >
          <Badge name={x.row!.label} />
          <b>{written(x.g, x.i)}</b>
          <span>
            <i style={{ width: (x.spent * 100) / list[0].spent + "%" }} />
          </span>
          <strong>{took(x.spent)}</strong>
        </button>
      ))}
    </div>
  );
}
/** A chess clock with both hands far from the end. */
const ClockArt = () => (
  <svg className="time-art" viewBox="0 0 220 128" aria-hidden>
    <rect x="42" y="8" width="38" height="16" rx="6" fill="#9bc375" />
    <rect x="140" y="16" width="38" height="12" rx="5" fill="#6f9bd1" />
    <rect x="8" y="22" width="204" height="96" rx="20" fill="#a37349" />
    <rect x="8" y="22" width="204" height="88" rx="20" fill="#b98757" />
    {[61, 159].map((x, i) => (
      <g key={x} transform={"translate(" + x + " 66)"}>
        <circle r="36" fill="#584434" />
        <circle r="31" fill="#f6efe0" />
        {Array.from({ length: 12 }, (_, n) => (
          <path
            key={n}
            d={n % 3 ? "M0 -27v3" : "M0 -27v6"}
            stroke="#a08c6c"
            strokeWidth={n % 3 ? 1.6 : 2.6}
            transform={"rotate(" + n * 30 + ")"}
          />
        ))}
        <path
          d="M0 4V-20"
          stroke="#3d3a35"
          strokeWidth="3"
          strokeLinecap="round"
          transform={"rotate(" + (i ? 292 : 48) + ")"}
        />
        <path
          d="M0 3V-13"
          stroke="#3d3a35"
          strokeWidth="4"
          strokeLinecap="round"
          transform={"rotate(" + (i ? 340 : 350) + ")"}
        />
        <circle r="3.400" fill="#d45449" />
      </g>
    ))}
  </svg>
);
export function TimeReport({ games, me, theme, go, open }: PageProps) {
  const all = useMemo(() => timed(games), [games]),
    speeds = useMemo(() => kinds(all), [all]);
  // Seconds mean little across speeds, so the page starts with the usual one.
  const [picked, pick] = useState<Speed | "all">();
  const speed =
    picked === "all" || speeds.some(([k]) => k === picked)
      ? picked!
      : [...speeds].sort((a, b) => b[1] - a[1])[0]?.[0];
  const x = useMemo(() => {
    const list = speed === "all" ? all : all.filter((g) => g.speed === speed),
      paces = byPace(list);
    return {
      list,
      line: course(list),
      rush: rushed(list, me),
      paces: paces.some((p) => p.me.rate !== undefined) ? paces : undefined,
      long: longest(list, 6),
      // A quiet word about rushing takes a few reviews, or all there are.
      reviewed: list.filter((g) => g.rows.length).length,
      next: list.findLast((g) => !g.rows.length),
    };
  }, [all, speed, me]);
  const play = (
    <button className="primary" onClick={() => go({ room: "bots" })}>
      Play a bot <Icon name="arrow" />
    </button>
  );
  if (!speed)
    return (
      <div className="card time-none">
        <ClockArt />
        <div className="time-say">
          <Guide mood="happy" />
          <b>
            Play a game with a clock and I’ll show you where your time goes.
          </b>
        </div>
        <div className="row">
          {play}
          <button
            className="outline"
            onClick={() => go({ room: "library", tab: "all" })}
          >
            Library
          </button>
        </div>
      </div>
    );
  const missing = FEW - x.list.length,
    goal = Math.min(FEW, x.list.length),
    calm = x.reviewed >= goal;
  return (
    <div className="time">
      <div className="time-top">
        {(speeds.length > 1
          ? ([...speeds, ["all", all.length]] as [Speed | "all", number][])
          : speeds
        ).map(([k, n]) => (
          <button key={k} aria-pressed={k === speed} onClick={() => pick(k)}>
            {names[k]}
            <small>{n}</small>
          </button>
        ))}
        <div className="spacer" />
        {/* The chart names the colors itself. */}
        {missing <= 0 && x.line.length < 2 && !!people(x.list).length && (
          <>
            <span className="time-key me">You</span>
            <span className="time-key foe">Opponents</span>
          </>
        )}
      </div>
      <div className="time-body" key={speed}>
        {missing > 0 ? (
          <div className="card time-few">
            <Guide />
            <b>
              {missing > 1 ? "Two more games" : "One more game"} like this and I
              can draw your clock.
            </b>
            <div className="spacer" />
            <Ring done={x.list.length} goal={FEW} />
            {play}
          </div>
        ) : (
          <div className="time-row">
            {x.line.length > 1 && <Course points={x.line} />}
            <Parts games={x.list} />
          </div>
        )}
        {x.rush.length ? (
          <Rushed
            list={x.rush}
            {...{ theme, open }}
            practice={() =>
              go({
                room: "puzzles",
                mode: "mistakes",
                // One session holds forty of them.
                only: x.rush.slice(0, 40).map((r) => r.slip.id),
              })
            }
          />
        ) : (
          <div className="card time-few">
            <Guide mood={calm ? "happy" : "calm"} />
            <b>
              {calm
                ? "I looked for rushed mistakes here and found none. Nice."
                : "Review these games and I’ll look for moves you rushed."}
            </b>
            {!calm && x.next && (
              <>
                <div className="spacer" />
                <Ring done={x.reviewed} goal={goal} />
                <button
                  className="primary"
                  onClick={() => go({ room: "review", id: x.next!.id })}
                >
                  Review <Icon name="arrow" />
                </button>
              </>
            )}
          </div>
        )}
        <div className="time-row three">
          {x.paces && <Paces list={x.paces} />}
          <Lowest games={x.list} open={open} />
          {!!x.long.length && <Longest list={x.long} open={open} />}
        </div>
      </div>
    </div>
  );
}
