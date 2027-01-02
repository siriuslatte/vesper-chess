// The first page: today's training, one thing after the other. What can be
// solved is solved right here, and the rows say what is left. Everything on it
// is read from what the other rooms saved.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Linked } from "./accounts";
import { Icon, type Theme as Skin } from "./art";
import { Board } from "./board";
import { challenge } from "./bots";
import { Guide } from "./coach";
import { courses } from "./courses";
import {
  brief,
  linesDue,
  momentOf,
  opening,
  opponent,
  unfinished,
} from "./day";
import { lessons, upNext } from "./endings";
import { Face, Poster } from "./figures";
import { ofToday, truths } from "./greeting";
import { INITIAL_FEN, makeFen, position } from "./game";
import { unseen } from "./inbox";
import { Go, Rest, Row, Rows, Say, Stage, useColors } from "./kit";
import { levelOf } from "./ladder";
import { turn as onMove } from "./match";
import { dueSlips, names, slips, usualRating } from "./mistakes";
import {
  advice,
  aimOf,
  clock,
  empty,
  loadBook,
  plan,
  played,
  readAim,
  readLog,
  ticking,
  type Step,
  type Target,
} from "./progress";
import { Puzzles } from "./puzzles";
import { standing, training } from "./road";
import { RoadBoard } from "./road-board";
import type { Study } from "./store";
import { greet, KEY, levels, readStudent, wish } from "./student";
import { dayOf, read, solvedToday, themeOf } from "./tactics";
import {
  courseFor,
  familyOf,
  spelled,
  toReview,
  walk,
  type Book,
} from "./training";
import { inWords, weaknesses } from "./weakness";
const named: Record<Step["id"], [one: string, many: string]> = {
  fixes: ["Mistake", "Mistakes"],
  puzzles: ["Puzzle", "Puzzles"],
  openings: ["Opening line", "Opening lines"],
  endgames: ["Endgame", "Endgames"],
  game: ["Game", "Games"],
};
/** A row of the day: what is left of it, and what exactly it is. */
type Task = Step & { left: number; name: string; note: string };
export function Today({
  skin,
  items,
  me,
  choose,
  go,
  add,
  open,
  analyze,
  linked,
}: {
  skin: Skin;
  items: Study[];
  me: string;
  choose: (name: string) => void;
  go: (to: Target) => void;
  /** Opens the window that brings games in. */
  add: () => void;
  /** Opens a review, at a move to look at when one is given. */
  open: (s: Study, ply?: number, look?: boolean) => void;
  analyze: (fen: string) => void;
  /** Connected chess accounts. */
  linked: Linked;
}) {
  // Home may stay open overnight, and a new day needs a new plan.
  const [now, tell] = useState(() => clock());
  useEffect(() => ticking(tell), []);
  // Whatever is solved here changes what is left.
  const [count, again] = useState(0),
    [picked, pick] = useState<Step["id"]>();
  const games = useMemo(() => played(items, me), [items, me]),
    all = useMemo(() => slips(items, me), [items, me]),
    usual = useMemo(() => usualRating(items, me), [items, me]),
    problems = useMemo(() => weaknesses(games), [games]);
  const x = useMemo(() => {
    const day = dayOf(),
      log = readLog(localStorage.getItem("activity")),
      today = log[day] || empty(),
      kept = read(localStorage.getItem("puzzles")),
      student = readStudent(localStorage.getItem(KEY)),
      saved = localStorage.getItem("openings"),
      book: Book = (() => {
        try {
          return JSON.parse(saved || "{}").progress || {};
        } catch {
          return {};
        }
      })(),
      aim = aimOf(
        readAim(localStorage.getItem("plan")),
        day,
        problems,
        // A review does not change the theme of what was chosen.
        today.puzzles > 0 || picked === "puzzles",
      ),
      due = dueSlips(all, loadBook("slips")),
      news = unseen(items),
      next = upNext(loadBook("endgames")),
      pending = [...items]
        .sort((a, b) => b.date - a.date)
        .find((s) => (s.own || s.match) && !s.archived && !s.report?.complete),
      known = Object.keys(book).length,
      lines = linesDue(saved),
      waits = unfinished(localStorage.getItem("bot.live")),
      level =
        usual ??
        levels.find((l) => l.id === student.level)?.rating ??
        undefined,
      rival = opponent(items, levelOf(items, level)),
      review = items.find((s) => s.id === (news[0] || pending)?.id),
      tip =
        (!games.length && !due.length && wish(student)) ||
        advice(games, kept, due.length);
    const notes: Record<Step["id"], string> = {
      fixes: "",
      puzzles: themeOf(aim.theme)?.name || String(kept.rating),
      openings: lines.length
        ? spelled(familyOf(lines[0].name))
        : known
          ? ""
          : "Your first",
      endgames: next?.title || "",
      game: waits
        ? waits.bot.name + ", move " + waits.p.fullmoves
        : review
          ? momentOf(review).foe
          : rival.name + " " + rival.elo,
    };
    const work: Record<Step["id"], number> = {
      ...today,
      game: today.reviews,
    };
    const tasks: Task[] = plan({
      today,
      aim: { theme: aim.theme, solved: solvedToday(kept, aim.theme) },
      slips: due.length,
      lines: known,
      dueLines: toReview(book),
      endgame: next?.id,
      news: news[0]?.id,
      pending: pending?.id,
    }).map((s) => {
      // A game that was begun waits, whatever else was done today.
      const game = s.id === "game",
        left = game && waits ? 1 : s.goal - s.done,
        fresh = game && !waits && left && review;
      return {
        ...s,
        ...(game && waits && { go: { room: "bots" } }),
        left: fresh && news.length ? news.length : left,
        name: fresh
          ? news.length
            ? news.length > 1
              ? "New reviews"
              : "New review"
            : "Game to review"
          : named[s.id][+(left !== 1)],
        note: left ? notes[s.id] : String(work[s.id] || ""),
      };
    });
    return {
      student,
      aim,
      tasks,
      waits,
      rival,
      review,
      fresh: !!news.length,
      lines,
      next,
      tip,
      due: due.length,
      facts: truths({ games, items, log, kept, problems }),
      weak: problems.find((w) => w.theme === aim.theme),
    };
  }, [items, games, all, problems, usual, now, count, picked]);
  // The goal of a day does not change once it was shown.
  useEffect(() => {
    try {
      localStorage.setItem("plan", JSON.stringify(x.aim));
    } catch {}
  }, [x.aim.day, x.aim.theme]);
  const { tasks } = x,
    // What was wished for on the first day comes first until there are games.
    first =
      tasks.find((t) => t.left && t.id === "game" && x.waits) ||
      tasks.find((t) => t.left && !all.length && t.go.room === x.tip.go.room) ||
      tasks.find((t) => t.left),
    at = tasks.find((t) => t.id === picked) || first,
    exercise = (at?.id === "fixes" || at?.id === "puzzles") && at.id;
  // An exercise stays on the board, whatever a review brings in meanwhile.
  useEffect(() => {
    if (exercise) pick(exercise);
  }, [exercise]);
  const colors = useColors(at?.id === "game" ? x.waits?.bot.id : undefined);
  const people = useMemo(
    () => (me || linked.accounts.length ? [] : names(items)),
    [items, me, linked.accounts],
  );
  const [asked, ask] = useState(() => localStorage.getItem("me.asked"));
  if (people.length > 1 && !asked)
    return (
      <Who
        {...{ skin, people }}
        s={[...items].sort((a, b) => b.date - a.date).find((s) => !s.match)!}
        choose={(name) => {
          localStorage.setItem("me.asked", "1");
          ask("1");
          if (name) choose(name);
        }}
      />
    );
  const alone =
    !items.some((s) => !s.example && !s.match) && !linked.accounts.length;
  const rows = (
    // Six high rows would push the buttons below them out of the window.
    <Rows tall={tasks.length + +alone < 6} label="Today">
      {alone && (
        <Row lead={<Icon name="add" />} note="Chess.com, Lichess" press={add}>
          Add your games
        </Row>
      )}
      {tasks.map((t) => (
        <Row
          key={t.id}
          lead={t.left || <Icon name="check" />}
          note={t.note}
          on={t === at}
          disabled={t.id === "fixes" && !x.due && t !== at}
          press={() => pick(t.id)}
        >
          {t.name}
        </Row>
      ))}
    </Rows>
  );
  if (at && exercise)
    return (
      <Puzzles
        // Another theme brings other puzzles.
        key={at.id === "puzzles" ? at.id + " " + x.aim.theme : at.id}
        {...{ skin, items, me, analyze }}
        start={at.go}
        watch={(id, ply) => {
          const item = items.find((s) => s.id === id);
          if (item) open(item, ply, true);
        }}
        day={{
          rows,
          words: x.weak ? inWords(x.weak) : ofToday(x.facts) || x.tip.text,
          left: at.left,
          // The last one of a step stays until "Next" as well.
          changed: () => {
            again((n) => n + 1);
          },
          next: () => pick(undefined),
        }}
      />
    );
  const page = (
    field: ReactNode,
    title: ReactNode,
    words: ReactNode,
    acts: ReactNode,
    who?: ReactNode,
  ) => (
    <Stage name="home" {...{ field, colors }}>
      <Say {...{ who, title }}>{words}</Say>
      {rows}
      <div className="acts">{acts}</div>
    </Stage>
  );
  const board = (p = position(INITIAL_FEN), flip = false, more = {}) => (
    // Each picture is a board of its own, so going to another is no move.
    <Board
      key={makeFen(p.toSetup())}
      grid={p.board}
      theme={skin}
      {...{ flip, ...more }}
    />
  );
  const act = (name: string, press: () => void) => (
    <Go press={press}>{name}</Go>
  );
  if (at?.id === "openings") {
    const drill = x.lines[0],
      { history, ucis } = walk(
        drill ? opening(drill) : courses[0].root.split(" "),
      );
    return page(
      board(history.at(-1), drill?.side === "black", { last: ucis.at(-1) }),
      drill
        ? spelled(familyOf(drill.name))
        : at.left
          ? "Your first opening"
          : "Openings",
      drill
        ? brief(courseFor(drill)?.idea || "")
        : "Pick one opening and learn why each move is played.",
      act(drill ? "Start" : "Choose one", () =>
        go(drill ? { room: "openings", line: drill.id } : at.go),
      ),
    );
  }
  if (at?.id === "endgames") {
    const l = x.next || lessons[0];
    return page(
      board(position(l.fen), l.side === "black"),
      l.title,
      brief(l.idea),
      act("Start", () => go({ room: "endgames", lesson: l.id })),
    );
  }
  if (at && x.waits) {
    const { m, bot, p } = x.waits;
    return page(
      board(p, m.side === "Black", { last: m.moves.at(-1) }),
      <>
        {bot.name} <small>{bot.elo}</small>
      </>,
      "Move " +
        p.fullmoves +
        ". " +
        (onMove(m) === m.side ? "Your move." : bot.name + " to move."),
      act("Resume", () => go({ room: "bots" })),
      <Face id={bot.id} />,
    );
  }
  if (at?.go.room === "review" && x.review) {
    const s = x.review,
      game = momentOf(s);
    return page(
      board(game.p, game.flip, { last: game.last, badge: game.badge }),
      game.title || game.end || game.foe,
      game.text ||
        [game.foe, game.moves + " moves"].filter(Boolean).join(", ") + ".",
      <>
        {at.left > 1 && (
          <button onClick={() => go({ room: "library", tab: "new" })}>
            See all
          </button>
        )}
        {act(x.fresh ? "Open review" : "Review", () => open(s))}
      </>,
    );
  }
  const play = (
    <>
      {!at && (
        <button onClick={() => go({ room: "puzzles", mode: "rated" })}>
          More puzzles
        </button>
      )}
      {act("Play " + x.rival.name, () => {
        challenge(x.rival.id);
        go({ room: "bots" });
      })}
    </>
  );
  const poster = (
    <div className="wall">
      <Poster id={x.rival.id} />
    </div>
  );
  if (at)
    return page(
      poster,
      <>
        {x.rival.name} <small>{x.rival.elo}</small>
      </>,
      x.rival.intro,
      play,
      null,
    );
  return page(
    <RoadBoard
      list={standing(items, me)}
      press={(m) => go(training[m.id].go)}
    />,
    greet("Done for today", x.student),
    x.facts[0] || "",
    play,
    <Guide mood="happy" />,
  );
}
/** Which of the names in the imported games is the student. */
function Who({
  skin,
  people,
  s,
  choose,
}: {
  skin: Skin;
  people: [name: string, games: number][];
  /** One of the games, for the board. */
  s: Study;
  choose: (name: string) => void;
}) {
  const { p, last } = momentOf(s);
  return (
    <Stage
      name="home"
      field={<Board grid={p.board} theme={skin} flip={false} last={last} />}
    >
      <Say title="Which one is you?" />
      <Rest label="Your name in imported games">
        {people.slice(0, 40).map(([name, games]) => (
          <Row
            key={name}
            note={games + (games === 1 ? " game" : " games")}
            press={() => choose(name)}
          >
            {name}
          </Row>
        ))}
      </Rest>
      <div className="acts">
        <button onClick={() => choose("")}>Not sure</button>
      </div>
    </Stage>
  );
}
