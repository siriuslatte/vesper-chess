// The first page: today's training, where the student stands and what to
// work on. Everything on it is read from what the other rooms saved.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Icon, type Theme as Skin } from "./art";
import { Diagram } from "./board";
import { Guide } from "./coach";
import { unseen } from "./inbox";
import { Connect, type Linked } from "./accounts";
import { siteName } from "./sync";
import { Ring, Spark } from "./bits";
import { learned, lessons, upNext } from "./endings";
import { Focus } from "./focus";
import { greeting, truths } from "./greeting";
import { INITIAL_FEN, mainTrace, parseGames, position } from "./game";
import { begun, readMatch, sheet } from "./match";
import { dueSlips, names, slips, usualRating } from "./mistakes";
import {
  activeDays,
  advice,
  aimOf,
  byPhase,
  clock,
  empty,
  form,
  loadBook,
  master,
  plan,
  played,
  readAim,
  readLog,
  streak,
  ticking,
  type Day,
  type Target,
} from "./progress";
import { average } from "./review";
import { Portrait } from "./portraits";
import { rivalById } from "./rivals";
import { legOf, steps } from "./road";
import { RoomIcon } from "./rooms";
import type { Study } from "./store";
import { dayOf, read, solvedToday } from "./tactics";
import { toReview, type Book } from "./training";
import { greet, KEY, readStudent, wish } from "./student";
import { weaknesses } from "./weakness";
import "./train.css";
function lines(): Book {
  try {
    return JSON.parse(localStorage.getItem("openings") || "{}").progress || {};
  } catch {
    return {};
  }
}
/** A bot game that was left unfinished. */
function waiting() {
  const m = readMatch(localStorage.getItem("bot.live"));
  // The number of the move, which a game from a set-up board counts on.
  if (m && begun(m))
    return { bot: rivalById(m.bot), moves: sheet(m).at(-1)!.n };
}
/** The newest game of the library, ready to show. */
function latest(items: Study[]) {
  for (const s of [...items].sort((a, b) => b.date - a.date)) {
    const found = !s.example && !s.archived && shown(s);
    if (found) return found;
  }
}
/** A game for the card. A board nobody has moved on yet is not one. */
function shown(s: Study) {
  try {
    const g = parseGames(s.pgn)[0],
      { history, root } = mainTrace(g),
      name = (k: string) => {
        const v = g.headers.get(k);
        return v && v !== "?" ? v : k;
      };
    const side = s.match?.side || s.own,
      white = side ? side === "White" : undefined;
    if (!root.moves.length) return;
    return {
      s,
      p: history.at(-1)!,
      last: root.moves.at(-1),
      title: name("White") + " – " + name("Black"),
      flip: white === false,
      moves: Math.ceil(root.moves.length / 2),
    };
  } catch {}
}
const icons = {
  puzzles: "puzzles",
  fixes: "mistakes",
  openings: "openings",
  endgames: "endgames",
  game: "bots",
} as const;
/** The title of a card, with a way to the page that says more. */
function Head({
  title,
  to,
  onClick,
  children,
}: {
  title: string;
  to: string;
  onClick: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="home-head">
      <h2>{title}</h2>
      {children}
      <button className="home-go" title={to} aria-label={to} onClick={onClick}>
        <Icon name="arrow" size={17} />
      </button>
    </div>
  );
}
export function Today({
  skin,
  items,
  me,
  choose,
  go,
  add,
  open,
  linked,
  manage,
}: {
  skin: Skin;
  items: Study[];
  me: string;
  choose: (name: string) => void;
  go: (to: Target) => void;
  add: () => void;
  /** Opens a review, at a move to look at when one is given. */
  open: (s: Study, ply?: number, look?: boolean) => void;
  /** Connected chess accounts. */
  linked: Linked;
  /** Opens the window with the accounts and their settings. */
  manage: () => void;
}) {
  // Home may stay open overnight, and a new day needs a new plan.
  const [now, tell] = useState(() => clock());
  useEffect(() => ticking(tell), []);
  const x = useMemo(() => {
    const log = readLog(localStorage.getItem("activity")),
      day = dayOf(),
      kept = read(localStorage.getItem("puzzles")),
      student = readStudent(localStorage.getItem(KEY)),
      all = slips(items, me),
      todo = dueSlips(all, loadBook("slips")),
      openings = lines(),
      endgames = loadBook("endgames"),
      games = played(items, me),
      mine = new Set(games.map((g) => g.id)),
      news = unseen(items),
      next = upNext(endgames),
      problems = weaknesses(games),
      today = log[day] || empty(),
      aim = aimOf(
        readAim(localStorage.getItem("plan")),
        day,
        problems,
        today.puzzles > 0,
      );
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const key = dayOf(d.getTime()),
        done = log[key] || empty();
      return {
        key,
        name: d.toLocaleDateString("en", { weekday: "short" }),
        ...done,
        games: items.filter((s) => !s.example && dayOf(s.date) === key).length,
      };
    });
    return {
      student,
      kept,
      games,
      all,
      // What is said about the student is not shown with games of others.
      mine: all.filter((s) => mine.has(s.study)),
      problems,
      aim,
      facts: truths({ games, items, log, kept, problems }),
      week,
      steps: plan({
        today,
        aim: { theme: aim.theme, solved: solvedToday(kept, aim.theme) },
        slips: todo.length,
        lines: Object.keys(openings).length,
        dueLines: toReview(openings),
        endgame: next && { id: next.id, title: next.title },
        news: news.length ? { count: news.length, id: news[0].id } : undefined,
        pending: [...items]
          .sort((a, b) => b.date - a.date)
          .find((s) => (s.own || s.match) && !s.archived && !s.report?.complete)
          ?.id,
      }),
      run: streak(activeDays(log, items)),
      // What they told the coach counts until their games say more.
      tip:
        (!games.length && !todo.length && wish(student)) ||
        advice(games, kept, todo.length),
      known: lessons.filter((l) => learned(endgames[l.id])).length,
      lines: Object.keys(openings).length,
      recent: form(games),
      real: usualRating(items, me),
      parts: byPhase(games),
      people: names(items),
      paused: waiting(),
      newest: latest(news.length ? news : items),
      news: news.length,
    };
  }, [items, me, linked.accounts, now]);
  // The goal of a day does not change once it was shown.
  useEffect(() => {
    try {
      localStorage.setItem("plan", JSON.stringify(x.aim));
    } catch {}
  }, [x.aim.day, x.aim.theme]);
  const left = x.steps.filter((s) => s.done < s.goal).length,
    { hello, fact } = greeting(x.facts);
  // The road is measured by the rating the student really has. A game rating
  // says how one game went.
  const level = x.real ?? x.recent.rating;
  const mark = (
    name: string,
    value: number | undefined,
    goal: number,
    step: number,
    hint: string,
  ) => ({
    name,
    hint: hint + " · Candidate master: " + goal,
    value: value === undefined ? "—" : String(value),
    // Without a number there is no next stop yet.
    ...(value === undefined
      ? { to: undefined, part: 0 }
      : legOf(value, goal, step)),
  });
  const rows = [
    mark(
      "Puzzle rating",
      x.kept.played ? x.kept.rating : undefined,
      master.tactics,
      steps.rating,
      "Your puzzle rating",
    ),
    mark(
      x.real ? "Rating" : "Game rating",
      level ? Math.round(level / 10) * 10 : undefined,
      master.games,
      steps.rating,
      x.real
        ? "Your rating where you play"
        : "The level your last reviewed games showed, on average",
    ),
    mark(
      "Endgames",
      x.known,
      master.endgames,
      steps.endgames,
      "Endgames played without a slip",
    ),
    mark(
      "Openings",
      x.lines,
      master.openings,
      steps.openings,
      "Opening lines you have learned",
    ),
  ];
  // All that makes a day count for the streak. One game fills the column.
  const work = (d: (typeof x.week)[number]) =>
      d.puzzles +
      d.fixes +
      3 * (d.endgames + d.openings + d.reviews + d.drills) +
      5 * d.games,
    most = Math.max(5, ...x.week.map(work));
  /** "12 puzzles · 1 game" */
  const did = (days: typeof x.week) => {
    const sum = (k: keyof Day | "games") => days.reduce((s, d) => s + d[k], 0);
    const all = [
      [sum("puzzles") + sum("fixes"), "puzzle", "puzzles"],
      [sum("endgames"), "endgame", "endgames"],
      [sum("openings"), "opening line", "opening lines"],
      [sum("drills"), "exercise", "exercises"],
      [sum("games"), "game", "games"],
      [sum("reviews"), "review", "reviews"],
    ] as const;
    return all
      .filter(([n]) => n)
      .map(([n, one, many]) => n + " " + (n === 1 ? one : many))
      .join(" · ");
  };
  const total = did(x.week);
  const newest = x.newest,
    rowsOf = newest?.s.report?.complete ? newest.s.report.rows : [];
  return (
    <section className="openings train home">
      <div className="hello">
        <Guide mood={left ? "calm" : "happy"} />
        <div>
          {fact ? (
            <h1 className="told">
              {greet(hello, x.student).replace(/\w$/, "$&.")} {fact}
            </h1>
          ) : (
            <h1>{greet(hello, x.student)}</h1>
          )}
        </div>
        <div className="spacer" />
        <div className={"streak" + (x.run ? " on" : "")}>
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M12.500 2c.6 3.400-1.200 5-2.800 6.800C8 10.600 6 12.600 6 15.600 6 19.200 8.800 22 12.300 22s6.200-2.700 6.200-6.200c0-2.300-1-3.900-2-5.300-.5 1.300-1.300 2.100-2.300 2.500.6-3.800-.3-7.900-1.700-11z" />
          </svg>
          <b>{x.run}</b>
          <small>{x.run === 1 ? "day in a row" : "days in a row"}</small>
        </div>
      </div>
      <div className="home-grid">
        <div className="card plan">
          <h2>Today</h2>
          {x.steps.map((s) => (
            <button
              key={s.id}
              className={"step" + (s.done >= s.goal ? " done" : "")}
              onClick={() => go(s.go)}
            >
              <Ring done={s.done} goal={s.goal} />
              <RoomIcon name={icons[s.id as keyof typeof icons]} />
              <b>{s.title}</b>
              <i>
                {s.done >= s.goal ? "Done" : <Icon name="arrow" size={18} />}
              </i>
            </button>
          ))}
        </div>
        <Focus
          {...{ skin, go }}
          problems={x.problems}
          tip={x.tip}
          slips={x.tip.phase ? x.mine : x.all}
          themes={x.kept.themes}
          open={(id, ply) => {
            const item = items.find((s) => s.id === id);
            if (item) open(item, ply, true);
          }}
        />
        <div className="card road">
          <h2>Road to candidate master</h2>
          {rows.map((r) => (
            <div key={r.name} className="mark" title={r.hint}>
              <span>{r.name}</span>
              <b>{r.value}</b>
              {r.to !== undefined && <small>/ {r.to}</small>}
              <div className="track">
                <i style={{ width: r.part * 100 + "%" }} />
              </div>
            </div>
          ))}
        </div>
        <div className="card form">
          <Head
            title="Your games"
            to="See your progress"
            onClick={() => go({ room: "insights", tab: "trends" })}
          >
            {linked.accounts.length ? (
              <>
                <button
                  className="home-go"
                  title="Check for new games"
                  aria-label="Check for new games"
                  disabled={linked.busy}
                  onClick={() => void linked.sync()}
                >
                  <Icon name="flip" size={17} />
                </button>
                <button
                  className="home-go"
                  title="Accounts"
                  aria-label="Accounts"
                  onClick={manage}
                >
                  <Icon name="sliders" size={17} />
                </button>
              </>
            ) : (
              !!x.people.length && (
                <label className="who">
                  You play as
                  <select
                    aria-label="Your name in imported games"
                    value={me}
                    onChange={(e) => choose(e.target.value)}
                  >
                    <option value="">Not sure</option>
                    {x.people.slice(0, 12).map(([n]) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
              )
            )}
          </Head>
          <div className="figures">
            <div>
              <b>{x.recent.accuracy?.toFixed(1) ?? "—"}</b>
              <small>Accuracy</small>
            </div>
            <div>
              <b>
                {x.recent.rating ? Math.round(x.recent.rating / 10) * 10 : "—"}
              </b>
              <small>Game rating</small>
            </div>
            <div>
              <b>{x.games.length}</b>
              <small>Reviewed</small>
            </div>
            {x.games.length > 2 && (
              <Spark values={x.games.slice(-15).map((g) => g.accuracy)} />
            )}
          </div>
          <div className="phases">
            {x.parts.map((p) => (
              <div key={p.phase}>
                <span>{p.phase}</span>
                <div className="track">
                  <i style={{ width: (p.accuracy || 0) + "%" }} />
                </div>
                <b>{p.accuracy === undefined ? "—" : Math.round(p.accuracy)}</b>
              </div>
            ))}
          </div>
          {linked.accounts.length ? (
            <div className="linked">
              {linked.accounts.map((a) => (
                <span key={a.site + a.name}>
                  <i />
                  {a.name}
                  <small>{siteName[a.site]}</small>
                </span>
              ))}
            </div>
          ) : (
            <Connect connect={linked.connect} />
          )}
          {linked.problem && <p className="connect-error">{linked.problem}</p>}
        </div>
        <div className="card week">
          <Head
            title="Last seven days"
            to="See your week"
            onClick={() => go({ room: "insights", tab: "week" })}
          />
          <div className="bars">
            {x.week.map((d, i) => (
              <div
                key={d.key}
                className={i === 6 ? "now" : ""}
                title={did([d]) || undefined}
              >
                <i
                  style={{
                    height: work(d) ? 8 + (92 * work(d)) / most + "%" : 0,
                  }}
                />
                <small>{d.name}</small>
              </div>
            ))}
          </div>
          {total && <p>{total}</p>}
        </div>
        <div className="card resume">
          <h2>
            {x.paused
              ? "Game in progress"
              : x.news
                ? x.news === 1
                  ? "New review"
                  : x.news + " new reviews"
                : "Latest game"}
          </h2>
          {x.paused ? (
            <div className="latest">
              <Portrait b={x.paused.bot} />
              <div>
                <b>Against {x.paused.bot.name}</b>
                <small>
                  Move {x.paused.moves} · {x.paused.bot.role}
                </small>
                <button
                  className="primary"
                  onClick={() => go({ room: "bots" })}
                >
                  Resume <Icon name="arrow" />
                </button>
              </div>
            </div>
          ) : newest ? (
            <div className="latest">
              <Diagram
                p={newest.p}
                theme={skin}
                flip={newest.flip}
                last={newest.last}
              />
              <div>
                <b>{newest.title}</b>
                <small>
                  {newest.moves} moves
                  {rowsOf.length
                    ? " · Accuracy " +
                      [true, false]
                        .map((w) => average(rowsOf, (r) => r.white === w))
                        .join(" / ")
                    : " · Not reviewed yet"}
                </small>
                <div className="row">
                  <button className="outline" onClick={() => open(newest.s)}>
                    {rowsOf.length ? "Open review" : "Review it"}
                  </button>
                  {x.news > 1 && (
                    <button onClick={() => go({ room: "library", tab: "new" })}>
                      See all
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="latest">
              <Diagram p={position(INITIAL_FEN)} theme={skin} flip={false} />
              <div>
                <button className="outline" onClick={add}>
                  Import a game
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
