import { createRoot } from "react-dom/client";
import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react";
import { Board } from "./board";
import { makePiece } from "chessops/fen";
import { Badge, colorOf } from "./badge";
import { RoomIcon } from "./rooms";
import { Library } from "./library";
import { Today } from "./today";
import { Insights } from "./insights";
import { Accounts, useAccounts } from "./accounts";
import { Puzzles } from "./puzzles";
import { restock } from "./stash";
import { Endgames } from "./endgames";
import { owner, ownRows, usualRating } from "./mistakes";
import type { Target } from "./progress";
import type { Found } from "./releases";
import { Icon, Logo, Piece, Skin, upgradeTheme, type Theme } from "./art";
import {
  create,
  library,
  remove,
  save,
  saveAll,
  type Study,
  type Env,
} from "./store";
import { about } from "./backup";
import { backup, settle, stored } from "./backup-store";
import { breather } from "./breathe";
import { collect, LARGEST, scan, twin, type Bunch } from "./collection";
import { occupied } from "./attention";
import { telling } from "./general-rows";
import { firstPuzzles, KEY, unknown, type Student } from "./student";
import { Welcome } from "./welcome";
import { unseen, useReviews } from "./inbox";
import {
  engines,
  grows,
  moved,
  onOpening,
  reviewed,
  versionOf,
  versions,
} from "./keeping";
import type { View } from "./shelf";
import { demo } from "./game";
import { note, played, termsFor } from "./progress";
import {
  makePgn,
  parseGames,
  mainTrace,
  pathAt,
  tagIn,
  trace,
  sans,
  terminal,
  makeFen,
  INITIAL_FEN,
  position,
  play,
  replay,
  type RecordGame,
  type Root,
} from "./game";
import {
  given,
  isKey,
  labels,
  notable,
  model,
  opening,
  compare,
  ep,
  quality,
  type Row,
  type Report,
} from "./review";
import {
  upgradeConfig,
  presets,
  display,
  type Query,
  type Search,
  type Config,
} from "./shared";
import {
  Said,
  Summary,
  Overview,
  Coach,
  CoachActions,
  dateOf,
  nameOf,
  num,
  tag,
  type Playback,
} from "./panels";
import { Timeline } from "./timeline";
import { balance, signed } from "./moments";
import { numberAt, written } from "./notation";
import { MoveLine, ScoreSheet } from "./score";
import { startOf, strands } from "./strands";
import { timesOf } from "./pace";
import { moodOf, verdicts } from "./voice";
import {
  Finish,
  Openers,
  Stations,
  Suggestions,
  Talk,
  Tries,
  Ways,
} from "./ways";
import "./style.css";
import "./workspace.css";
import { BotRoom, BotIcon, running, sparring } from "./bots";
import { HereSheet } from "./here-sheet";
import { Openings, type Entry } from "./openings";
import { clocksOf, controlOf, facts } from "./games";
import { recap } from "./recap";
import { joined, plain, talk } from "./talk";
import { moments, pointer, steps } from "./steps";
import { readingTime, refute } from "./refute";
import { growth, remember } from "./memory";
import { bookNote, handOver } from "./lessons";
import { catalog, courseOf, familyOf, named } from "./training";
import { Editor, Settings } from "./tools";
const appearance = {
  club: false,
  graph: true,
  bar: true,
  badges: true,
  best: true,
  coach: true,
  delay: 1200,
  auto: false,
  side: "Both",
};
export type Options = typeof appearance;
function load<T>(k: string, def: T): T {
  try {
    return { ...def, ...JSON.parse(localStorage.getItem(k) || "{}") };
  } catch {
    return def;
  }
}
/** Written notes. Clock times and arrows are commands for a viewer. */
const notes = (comments: string[] = []) =>
  comments.map((v) => v.replace(/\[%[^\]]*\]/g, "").trim()).filter(Boolean);
/** Whether something is being written in this place. */
const typing = (at: EventTarget) =>
  at instanceof Element &&
  !!at.closest("input, textarea, select, [contenteditable]");
const err = (e: unknown) =>
  String(e)
    .replace(/^.*?Error: /, "")
    .replace(/^Error: /, "");

type Start = {
  initial: Study[];
  env: Env;
  restored: boolean;
  /** Nobody has used this copy yet. */
  first: boolean;
};
/** The opening book, one volume after the other. */
async function wholeBook() {
  const out: string[] = [];
  for (const part of "abcde") out.push(await window.desk.book(part));
  return out.join("\n");
}
/** The opening of a game for the trainer, if it began where games begin. */
function entryOf(s: Study): Entry | undefined {
  const { root, nodes } = mainTrace(parseGames(s.pgn)[0]);
  if (root.fen !== INITIAL_FEN || nodes.length < 3) return;
  return {
    sans: nodes.map((n) => n.data.san),
    side: s.own === "Black" ? "black" : "white",
  };
}
function App({ initial, env, restored, first }: Start) {
  const [items, setItems] = useState(initial);
  // Every day starts with the plan for it.
  const [room, enter] = useState<Room>("home");
  const bots = room === "bots";
  const [entry, setEntry] = useState<Entry>();
  const [aim, setAim] = useState<Target>();
  const [chosen, setChosen] = useState(localStorage.getItem("me") || "");
  const [watching, watch] = useState(false);
  const [matchSide, focusSide] = useState<string>();
  function destination(to: Room) {
    localStorage.setItem("screen", to);
    if (to !== "openings") setEntry(undefined);
    enter(to);
    show("");
    tell("");
  }
  const showOverview = useRef<() => void>(null);
  const [id, setId] = useState(localStorage.getItem("recent") || initial[0].id),
    [modal, show] = useState(""),
    [message, tell] = useState(() => {
      const n = initial.filter((x) => !x.example).length;
      return restored ? "Restored " + n + (n === 1 ? " game" : " games") : "";
    });
  const [editorFen, setEditorFen] = useState(INITIAL_FEN);
  const [spot, setSpot] = useState<Root>();
  const [start, setStart] = useState<number>(),
    [raw, paste] = useState(""),
    [bunch, pick] = useState<Bunch>(),
    // A file with many games on its way into the library.
    [taking, take] = useState<{ share: number; came: number }>();
  const stop = useRef(false),
    looking = useRef(modal);
  looking.current = modal;
  const [asking, ask] = useState(first);
  const [theme, setTheme] = useState<Theme>(() =>
      upgradeTheme(load<Partial<Theme>>("theme", {})),
    ),
    [c, setConfig] = useState<Config>(() =>
      upgradeConfig(load<Partial<Config>>("config", {}), env.threads),
    ),
    [opt, setOpt] = useState<Options>(() => load("options", appearance));
  const [environment, setEnv] = useState(env);
  const [update, offer] = useState<Found>();
  const [visit, setVisit] = useState(0);
  // Games of a connected account arrive on their own.
  const filling = useRef(false);
  const linked = useAccounts(
    items,
    (list) => {
      setItems((prev) => [...list, ...prev]);
      saveAll(list).catch((e) => tell(err(e)));
    },
    (text) => tell(text),
    () => filling.current,
  );
  const me = useMemo(
    () => owner(items, chosen || linked.accounts[0]?.name),
    [items, chosen, linked.accounts],
  );
  /** Opens a room with something to do in it. */
  function go(to: Target) {
    if (to.room === "review") {
      const item = items.find((x) => x.id === to.id);
      if (item) open(item);
      return;
    }
    if (to.room === "library") {
      setShelfTab(to.tab);
      setVisit((v) => v + 1);
      destination("library");
      return;
    }
    setAim(to);
    setVisit((v) => v + 1);
    destination(to.room);
  }
  useEffect(() => {
    const off = window.desk.updated(offer);
    void window.desk.ready().then((notes) => {
      if (notes) tell("Updated to " + env.version + " · " + notes);
    });
    return off;
  }, []);
  // Puzzles for a time without a connection.
  useEffect(restock, []);
  const s = items.find((x) => x.id === id) || items[0];
  // Games of the student review themselves while nobody is looking.
  const [auto, setAuto] = useState(
    localStorage.getItem("autoReview") !== "off",
  );
  const front = useRef(false);
  // Where the student is and when they last did something there.
  const there = useRef({ room, playing: false, last: Date.now() });
  useEffect(() => {
    const look = () => {
      there.current.last = Date.now();
      there.current.playing = there.current.room === "bots" && !!running();
    };
    there.current.room = room;
    look();
    // The room itself has to do its part with the click first.
    const soon = () => setTimeout(look);
    window.addEventListener("pointerup", soon);
    window.addEventListener("keyup", soon);
    return () => {
      window.removeEventListener("pointerup", soon);
      window.removeEventListener("keyup", soon);
    };
  }, [room]);
  const [shelfTab, setShelfTab] = useState<View["tab"]>("all");
  const queue = useReviews({
    items,
    config: c,
    on: auto,
    busy: () => front.current || occupied(there.current),
    open: () => (room === "review" ? s.id : undefined),
    done: (game, report) => {
      Object.assign(game, reviewed(game, report), { fresh: true });
      setItems((a) => a.slice());
      save(game).catch((e) => tell(err(e)));
      if (telling())
        void window.desk.reviewReady(
          game.id,
          (tagIn(game.pgn, "White") || "White").slice(0, 90) +
            " – " +
            (tagIn(game.pgn, "Black") || "Black").slice(0, 90),
        );
    },
  });
  // The message of Windows opens the review it is about.
  const summon = useRef((_: string) => {});
  summon.current = (id) => {
    const item = items.find((x) => x.id === id);
    if (item) open(item);
  };
  useEffect(() => window.desk.openReview((id) => summon.current(id)), []);
  // The book comes in after the first picture, long before a room needs it.
  useEffect(() => {
    wholeBook().then(
      (book) => setEnv((e) => ({ ...e, book })),
      (e) => tell(err(e)),
    );
  }, []);
  // Once a week everything is saved to a file, while nothing else goes on.
  const weekly = useRef(async () => {});
  weekly.current = async () => {
    try {
      if (localStorage.getItem("pc.weekly") === "off") return;
      if (front.current || taking || occupied(there.current)) return;
      const now = about(stored(), items);
      if (!now.games && !now.puzzles && !now.days) return;
      if (!(await window.desk.weeklyDue())) return;
      const { ok, news } = await window.desk.weeklySave(
        await backup(env.version, () => {}),
      );
      if (!ok && news) tell("The weekly backup could not be saved.");
    } catch {}
  };
  useEffect(() => {
    if (!env.weekly) return;
    const look = () => void weekly.current(),
      soon = setTimeout(look, 90000),
      timer = setInterval(look, 20 * 60000);
    return () => {
      clearTimeout(soon);
      clearInterval(timer);
    };
  }, []);
  const news = unseen(items);
  /** Changes something about a few games and keeps it. */
  function change(ids: string[], value: Partial<Study>) {
    for (const x of items)
      if (ids.includes(x.id)) {
        Object.assign(x, value);
        save(x).catch((e) => tell(err(e)));
      }
    setItems((a) => a.slice());
  }
  /** Removes games for good. Games of an account do not come back. */
  function erase(ids: string[]) {
    const gone = items.filter((x) => ids.includes(x.id)),
      left = items.filter((x) => !ids.includes(x.id));
    try {
      const dropped: string[] = JSON.parse(
        localStorage.getItem("dropped") || "[]",
      );
      for (const x of gone)
        if (x.source) dropped.push(x.source.site + ":" + x.source.id);
      localStorage.setItem("dropped", JSON.stringify(dropped.slice(-20000)));
    } catch {}
    // The review room always has a game to show.
    if (!left.length) {
      const first = create(makePgn(parseGames(demo)[0]), true);
      left.push(first);
      save(first).catch((e) => tell(err(e)));
    }
    if (ids.includes(id)) {
      setId(left[0].id);
      localStorage.setItem("recent", left[0].id);
    }
    setItems(left);
    remove(ids).catch((e) => tell(err(e)));
  }
  function patch(value: Partial<Study>) {
    Object.assign(s, value);
    setItems((a) => a.slice());
    save(s).catch((e) => tell(err(e)));
  }
  function open(item: Study, retry?: number, look = false) {
    watch(look);
    destination("review");
    focusSide(item.match?.side || item.own);
    show("");
    tell("");
    setStart(retry);
    setId(item.id);
    localStorage.setItem("recent", item.id);
    setItems((a) => [item, ...a.filter((x) => x.id !== item.id)]);
    save(item).catch((e) => tell(err(e)));
  }
  function add(pgn: string) {
    // Also one that was put away. It does not come in a second time.
    open(twin(items, pgn) || create(pgn));
    paste("");
    pick(undefined);
  }
  async function read(text: string) {
    if (!text.trim()) return;
    if (taking) return show("Choose a game");
    try {
      // Taken apart, the games of a collection may be as many as they like.
      const found = await scan(text, [], breather());
      if (found.fresh + found.known < 2) {
        const list = parseGames(text);
        if (list.length === 1) return add(text.trim());
        // Games without tags stand in one piece.
        text = list
          .map((g) => {
            if (!g.headers.size) g.headers.set("Event", "?");
            return makePgn(g);
          })
          .join("\n\n");
      }
      const many = await scan(text, items, breather());
      paste("");
      if (!many.fresh) return tell("These games are in your library already.");
      pick(many);
      show("Choose a game");
    } catch (e) {
      tell(err(e));
    }
  }
  /** Brings every new game of a collection into the library. */
  async function takeAll({ text }: Bunch) {
    if (filling.current) return;
    filling.current = true;
    stop.current = false;
    take({ share: 0, came: 0 });
    // What is on the disk is in the library, even if the rest fails.
    const kept: Study[] = [];
    try {
      const { came, bad } = await collect(text, items, {
        breathe: breather(),
        async save(list) {
          await saveAll(list);
          kept.push(...list);
        },
        step: (share, came) => take({ share, came }),
        stopped: () => stop.current,
      });
      // Whoever has gone on to something else is left alone.
      if (looking.current === "Choose a game") {
        show("");
        if (came.length) go({ room: "library", tab: "all" });
      }
      tell(
        came.length.toLocaleString("en") +
          (came.length === 1 ? " game imported" : " games imported") +
          (bad ? " · " + bad.toLocaleString("en") + " could not be read" : ""),
      );
    } catch (e) {
      tell(err(e));
    }
    setItems((prev) => [...kept, ...prev]);
    pick(undefined);
    take(undefined);
    filling.current = false;
  }
  async function file(f?: File) {
    if (f) {
      if (f.size > LARGEST) return tell("Choose a PGN smaller than 200 MB.");
      try {
        await read(await f.text());
      } catch (e) {
        tell(err(e));
      }
    }
  }
  const importFile = useRef<HTMLInputElement>(null);
  function launch(fen: string) {
    try {
      position(fen);
      open(
        create(
          '[Event "Local study"]\n[White "White"]\n[Black "Black"]\n[SetUp "1"]\n[FEN "' +
            fen +
            '"]\n[Result "*"]\n\n*',
        ),
      );
    } catch (e) {
      tell(err(e));
    }
  }
  async function download(pgn: string) {
    try {
      if (await window.desk.exportPgn(pgn)) tell("PGN saved");
    } catch (e) {
      tell(err(e));
    }
  }
  function exportGame() {
    const g = parseGames(s.pgn)[0],
      nodes = [...g.moves.mainlineNodes()],
      main = mainTrace(g);
    for (const r of s.report?.rows || []) {
      const node = nodes[r.i];
      if (!node) continue;
      const best = sans(main.history[r.i], r.best.pv).slice(0, 8).join(" ");
      node.data.comments = [
        ...(node.data.comments || []),
        "Vesper · " +
          r.label +
          " · " +
          display(r.actual, r.white) +
          " · " +
          r.info.name +
          " · Best line " +
          best,
      ];
    }
    download(makePgn(g));
  }
  return (
    <Skin value={theme}>
      <div
        inert={asking}
        className={opt.club ? "shell wide-board" : "shell"}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files[0]) file(e.dataTransfer.files[0]);
          else if (!typing(e.target)) read(e.dataTransfer.getData("text"));
        }}
        onPaste={(e) => {
          // Text for a field, such as the name of an account, belongs there.
          if (!modal && !asking && !typing(e.target)) {
            e.preventDefault();
            read(e.clipboardData.getData("text"));
          }
        }}
      >
        <header>
          <div className="brand">
            <Logo />
            Vesper
          </div>
          <nav>
            <button
              className={room === "home" ? "current" : ""}
              title="Home"
              onClick={() => {
                setVisit(visit + 1);
                destination("home");
              }}
            >
              <RoomIcon name="home" />
              Home
            </button>
            <button
              className={room === "review" ? "current" : ""}
              title="Review"
              onClick={() => {
                destination("review");
                showOverview.current?.();
              }}
            >
              <RoomIcon name="review" />
              Review
            </button>
            <button
              className={bots ? "current" : ""}
              title="Play bots"
              onClick={() => destination("bots")}
            >
              <RoomIcon name="bots" />
              Play bots
            </button>
            <button
              className={room === "puzzles" ? "current" : ""}
              title="Puzzles"
              onClick={() => {
                // A second click on the tab goes back to the list.
                setAim(undefined);
                setVisit(visit + 1);
                destination("puzzles");
              }}
            >
              <RoomIcon name="puzzles" />
              Puzzles
            </button>
            <button
              className={room === "openings" ? "current" : ""}
              title="Openings"
              onClick={() => {
                // A second click on the tab goes back to the list.
                if (room === "openings") setVisit(visit + 1);
                destination("openings");
                setEntry(undefined);
              }}
            >
              <RoomIcon name="openings" />
              Openings
            </button>
            <button
              className={room === "endgames" ? "current" : ""}
              title="Endgames"
              onClick={() => {
                setAim(undefined);
                setVisit(visit + 1);
                destination("endgames");
              }}
            >
              <RoomIcon name="endgames" />
              Endgames
            </button>
            <button
              className={room === "insights" ? "current" : ""}
              title="Progress"
              onClick={() => {
                setAim(undefined);
                setVisit(visit + 1);
                destination("insights");
              }}
            >
              <RoomIcon name="insights" />
              Progress
            </button>
            <button
              className={room === "library" ? "current" : ""}
              title={
                news.length
                  ? news.length +
                    (news.length === 1 ? " new review" : " new reviews")
                  : "Library"
              }
              onClick={() => {
                // New reviews first, when there are some.
                setShelfTab(news.length ? "new" : "all");
                setVisit(visit + 1);
                destination("library");
              }}
            >
              <RoomIcon name="library" />
              Library
              {!!news.length && (
                <i className="count" aria-hidden>
                  {news.length}
                </i>
              )}
            </button>
          </nav>
          <div className="spacer" />
          {update && (
            <button
              className="update"
              title={
                "Version " +
                update.version +
                (update.page ? " is out." : " is ready. Your games are saved.")
              }
              onClick={() =>
                update.page ? window.desk.openRelease() : window.desk.restart()
              }
            >
              <Icon name="download" />
              {update.page
                ? "Get version " + update.version
                : "Restart to update"}
            </button>
          )}
          <button
            aria-label="Settings"
            title="Settings"
            onClick={() => show("Settings")}
          >
            <Icon name="sliders" />
          </button>
          <button
            className="outline"
            aria-label="New game"
            title="New game"
            onClick={() => show("New game")}
          >
            <Icon name="add" />
          </button>
          <button
            className="primary"
            onClick={() => show(taking ? "Choose a game" : "Import PGN")}
          >
            <Icon name="upload" />
            Import PGN
          </button>
        </header>
        {!environment.book && room !== "home" ? (
          <main aria-busy="true" />
        ) : bots ? (
          <BotRoom
            {...{ theme, items, me, tell }}
            book={environment.book}
            train={(next) => {
              setEntry(next);
              destination("openings");
            }}
            leave={() => destination("review")}
            archive={(game) => {
              setItems((prev) => [
                game,
                ...prev.filter((x) => x.id !== game.id),
              ]);
              save(game).catch((e) => tell(err(e)));
            }}
            review={(game) => open(game)}
          />
        ) : room === "openings" ? (
          <Openings
            key={visit + (entry?.sans.join() || "")}
            {...{ theme, entry, items, me }}
            book={environment.book}
            analyze={(line) =>
              add(
                '[Event "Opening study"]\n\n' +
                  written({ turn: "white", fullmoves: 1 }, line) +
                  " *",
              )
            }
            spar={(moves, side) => {
              if (sparring(moves, side)) destination("bots");
              else tell("Finish or resign your current bot game first.");
            }}
          />
        ) : room === "home" ? (
          <Today
            key={visit}
            skin={theme}
            {...{ items, me, go, open, linked }}
            manage={() => show("Accounts")}
            add={() => show("Import PGN")}
            choose={(name) => {
              localStorage.setItem("me", name);
              setChosen(name);
            }}
          />
        ) : room === "puzzles" ? (
          <Puzzles
            key={visit}
            skin={theme}
            {...{ items, me }}
            start={aim}
            analyze={launch}
            watch={(id, ply) => {
              const item = items.find((x) => x.id === id);
              if (item) open(item, ply, true);
            }}
          />
        ) : room === "endgames" ? (
          <Endgames
            key={visit}
            skin={theme}
            {...{ items, me }}
            start={aim?.room === "endgames" ? aim.lesson : undefined}
          />
        ) : room === "insights" ? (
          <Insights
            key={visit}
            {...{ items, me, theme, go }}
            book={environment.book}
            start={aim?.room === "insights" ? aim.tab : undefined}
            open={(id, ply) => {
              const item = items.find((x) => x.id === id);
              // The review shows the position after the move at this place.
              if (item) open(item, ply ? ply - 1 : undefined, true);
            }}
            train={(line) => {
              setEntry(line);
              destination("openings");
            }}
          />
        ) : room === "library" ? (
          <Library
            key={visit}
            {...{ items, theme, open, me, change, erase }}
            start={shelfTab}
            queue={{ ...queue, on: auto }}
            book={environment.book}
            add={() => show("Import PGN")}
            connect={
              linked.accounts.length ? undefined : () => show("Accounts")
            }
          />
        ) : (
          <StudyView
            showOverview={showOverview}
            library={() => destination("library")}
            editor={(fen) => {
              setEditorFen(fen);
              show("Position editor");
            }}
            playFrom={(root) => {
              setSpot(root);
              show("Play from here");
            }}
            key={s.id + "-" + start}
            {...{ s, items, patch, c, theme, tell, show, start, modal }}
            watch={watching}
            me={me}
            visit={(id, ply) => {
              const item = items.find((x) => x.id === id);
              if (item) open(item, ply, true);
            }}
            front={front}
            more={news.filter((x) => x.id !== s.id)}
            next={(game) => open(game)}
            opt={matchSide ? { ...opt, side: matchSide } : opt}
            env={environment}
            change={(o) => {
              focusSide(undefined);
              setOpt(o);
              localStorage.setItem("options", JSON.stringify(o));
            }}
          />
        )}
        {modal && (
          <div
            className="shade"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) show("");
            }}
          >
            <section
              className={
                "modal " +
                (modal === "Position editor"
                  ? "large"
                  : modal === "Play from here"
                    ? "here-modal"
                    : "")
              }
            >
              <div className="row">
                <h2>
                  {modal === "Play from here" && running()
                    ? "Finish your game first"
                    : modal === "Choose a game" && bunch
                      ? bunch.fresh.toLocaleString("en") +
                        (bunch.fresh === 1 ? " new game" : " new games")
                      : modal}
                </h2>
                <button title="Close" onClick={() => show("")}>
                  <Icon name="close" />
                </button>
              </div>
              {modal === "Import PGN" && (
                <>
                  <input
                    hidden
                    type="file"
                    ref={importFile}
                    accept=".pgn,.txt"
                    onChange={(e) => {
                      file(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <button
                    className="drop"
                    onClick={() => importFile.current?.click()}
                  >
                    <Icon name="upload" />
                    Open a PGN file or drop it here
                  </button>
                  <textarea
                    autoFocus
                    rows={7}
                    placeholder="Paste PGN here…"
                    value={raw}
                    onChange={(e) => paste(e.target.value)}
                  />
                  <button className="primary wide" onClick={() => read(raw)}>
                    Import game
                  </button>
                  <button className="item" onClick={() => show("Accounts")}>
                    <Icon name="flip" />
                    {linked.accounts.length
                      ? "Accounts · new games come in by themselves"
                      : "Connect a Chess.com or Lichess account"}
                  </button>
                </>
              )}
              {modal === "Choose a game" && bunch && (
                <div className="bunch">
                  {taking ? (
                    <>
                      <b role="status">
                        {taking.came.toLocaleString("en")} imported
                      </b>
                      <progress
                        aria-label="Import"
                        value={taking.share}
                        max={1}
                      />
                      <button
                        className="outline"
                        onClick={() => (stop.current = true)}
                      >
                        Stop
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="primary wide"
                        onClick={() => void takeAll(bunch)}
                      >
                        Import all
                      </button>
                      <div className="bunch-list">
                        {bunch.first.map((pgn, i) => (
                          <button
                            key={i}
                            className="item"
                            onClick={() => {
                              try {
                                add(makePgn(parseGames(pgn)[0]));
                              } catch (e) {
                                tell(err(e));
                              }
                            }}
                          >
                            {tagIn(pgn, "White") || "White"} —{" "}
                            {tagIn(pgn, "Black") || "Black"} ·{" "}
                            {tagIn(pgn, "Event")} {tagIn(pgn, "Result")}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
              {modal === "New game" && (
                <>
                  <button className="item" onClick={() => destination("bots")}>
                    <BotIcon /> Play bots
                  </button>
                  <button className="item" onClick={() => launch(INITIAL_FEN)}>
                    <Icon name="board" /> Standard position · Play both sides
                  </button>
                  <button
                    className="item"
                    onClick={() => {
                      setEditorFen(INITIAL_FEN);
                      show("Position editor");
                    }}
                  >
                    <Icon name="edit" /> Position editor
                  </button>
                </>
              )}
              {modal === "Accounts" && (
                <Accounts
                  x={linked}
                  auto={auto}
                  setAuto={(on) => {
                    localStorage.setItem("autoReview", on ? "on" : "off");
                    setAuto(on);
                  }}
                />
              )}
              {modal === "Position editor" && (
                <Editor initial={editorFen} {...{ theme, launch, tell }} />
              )}
              {modal === "Play from here" && spot && (
                <HereSheet
                  root={spot}
                  bot={s.match?.bot}
                  theme={theme}
                  enter={() => destination("bots")}
                  close={() => show("")}
                />
              )}
              {modal === "Game details" && (
                <>
                  <dl>
                    {facts(parseGames(s.pgn)[0]).map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                  {entryOf(s) && (
                    <button
                      className="item"
                      onClick={() => {
                        setEntry(entryOf(s));
                        show("");
                        destination("openings");
                      }}
                    >
                      Train this opening
                    </button>
                  )}
                  <button className="item" onClick={() => download(s.original)}>
                    Export original PGN
                  </button>
                  <button className="item" onClick={() => download(s.pgn)}>
                    Export study & variations
                  </button>
                  <button className="item" onClick={exportGame}>
                    Export annotated PGN
                  </button>
                </>
              )}
              {modal === "Settings" && (
                <Settings
                  {...{ c, opt, theme, items, tell }}
                  env={environment}
                  refresh={() =>
                    window.desk
                      .env()
                      .then((e) => setEnv(({ book }) => ({ ...e, book })))
                  }
                  apply={(value) => {
                    try {
                      for (const [k, v] of Object.entries(value))
                        localStorage.setItem(k, JSON.stringify(v));
                      if (value.theme) setTheme(value.theme);
                      if (value.options) setOpt(value.options);
                      if (value.config) setConfig(value.config);
                    } catch {
                      tell("Theme is too large. Try smaller images.");
                    }
                  }}
                />
              )}
            </section>
          </div>
        )}
        {message && (
          <button className="toast" onClick={() => tell("")}>
            {message}
            <Icon name="close" />
          </button>
        )}
      </div>
      {asking && (
        <Welcome
          linked={linked}
          rating={usualRating(items, me)}
          done={(student: Student) => {
            localStorage.setItem(KEY, JSON.stringify(student));
            const puzzles = firstPuzzles(
              localStorage.getItem("puzzles"),
              student,
              usualRating(items, me),
            );
            if (puzzles) localStorage.setItem("puzzles", puzzles);
            setVisit(visit + 1);
            ask(false);
          }}
        />
      )}
    </Skin>
  );
}
// A review counts for the day once, however often the game is opened.
const seenToday = new Set<string>();
function looked(id: string) {
  if (seenToday.has(id)) return;
  seenToday.add(id);
  note("reviews");
}
type Room =
  | "home"
  | "review"
  | "bots"
  | "puzzles"
  | "openings"
  | "endgames"
  | "insights"
  | "library";
type Props = {
  library: () => void;
  editor: (fen: string) => void;
  /** Takes a position to a bot, with the moves that led to it. */
  playFrom: (root: Root) => void;
  showOverview: Ref<() => void>;
  s: Study;
  items: Study[];
  patch: (v: Partial<Study>) => void;
  c: Config;
  opt: Options;
  theme: Theme;
  env: Env;
  tell: (s: string) => void;
  show: (s: string) => void;
  start?: number;
  /** Shows the move at `start` instead of asking for a better one. */
  watch?: boolean;
  /** The name the student plays under. */
  me: string;
  /** Opens another game after one of its half-moves. */
  visit: (id: string, ply: number) => void;
  /** Set while a review runs here, so the ones in the background wait. */
  front: { current: boolean };
  /** Other reviews that are ready and have not been looked at. */
  more: Study[];
  next: (s: Study) => void;
  modal: string;
  change: (o: Options) => void;
};
function StudyView({
  library,
  editor,
  playFrom,
  showOverview,
  s,
  items,
  patch,
  c,
  opt,
  theme,
  env,
  tell,
  show,
  start,
  watch,
  me,
  visit,
  front,
  more,
  next,
  modal,
  change,
}: Props) {
  const g = useMemo(() => parseGames(s.pgn)[0], [s.pgn]);
  const main = useMemo(() => mainTrace(g), [g]),
    length = main.nodes.length;
  const op = useMemo(() => opening(g, env.book), [g, env.book]);
  const [path, setPath] = useState(
      pathAt(
        start !== undefined
          ? start + 1
          : s.example
            ? Math.min(13, length)
            : length,
      ),
    ),
    [flip, setFlip] = useState((s.match?.side || s.own) === "Black");
  const [tab, setTab] = useState(
      start !== undefined ? "Coach" : length ? "Overview" : "Analysis",
    ),
    [filter, setFilter] = useState("All moves");
  const [stage, stageTo] = useState(""),
    [done, progress] = useState(0),
    [line, setLine] = useState<Playback>(),
    // The step of the coach at one move, and the moves of a guided review.
    [leaf, turnTo] = useState({ of: -1, n: 0 }),
    [tour, setTour] = useState<number[]>([]),
    [retry, setRetry] = useState(start !== undefined && !watch),
    [feedback, say] = useState(""),
    [hint, setHint] = useState(""),
    // The move just tried and the answer to it, while the board shows them.
    [proof, prove] = useState<{ moves: string[]; step: number; ms: number }>();
  // Tries made before this practice stay out of it, or they give it away.
  const [tried, setTried] = useState(s.attempts.length);
  const [analysis, result] = useState<Search>(),
    [thinking, think] = useState(false),
    [auto, setAuto] = useState(false);
  const [undo, setUndo] = useState<{ path: number[]; was: Partial<Study> }[]>(
    [],
  );
  // A review that runs over a finished one is on show here, and takes its
  // place in the game when it is finished as well.
  const [draft, setDraft] = useState<Report>();
  const job = useRef(0),
    counter = useRef(0),
    active = useRef<HTMLButtonElement>(null);
  const ply = path.length,
    onMain = path.every((i) => !i),
    shown = draft || s.report,
    kept = versions(s, length),
    rows = shown?.rows || [],
    // In a game taken up from a position, what the two players did themselves.
    own = ownRows(s, rows),
    r = onMain ? rows[ply - 1] : undefined;
  const selected = trace(g, path),
    base = retry ? path.slice(0, -1) : line?.base || path,
    view = trace(g, base);
  const p = view.p.clone(),
    pre = main.history[ply - 1];
  if (line) for (const m of line.moves.slice(0, line.step)) play(p, m);
  if (proof) for (const m of proof.moves.slice(0, proof.step)) play(p, m);
  const last = proof
    ? proof.moves[proof.step - 1]
    : line?.step
      ? line.moves[line.step - 1]
      : view.root.moves.at(-1);
  const end = terminal(p, view.history);
  const spot = {
    fen: view.root.fen,
    moves: [...view.root.moves, ...(line?.moves.slice(0, line.step) || [])],
  };
  // Name the opening only on the move that reaches it.
  const names = useMemo(() => catalog(env.book), [env.book]);
  // The coach talks to the player whose game this is, when that is known.
  const mine =
      s.match?.side || s.own || (opt.side !== "Both" ? opt.side : undefined),
    you = mine ? (mine === "White" ? "white" : "black") : undefined,
    // The move shown is one from before the game was taken up.
    prior = !!r && !own.includes(r);
  const game = useMemo(
    () => ({
      line: main.nodes.map((n) => n.data.san),
      clocks: clocksOf(main.nodes),
      control: controlOf(g),
    }),
    [main],
  );
  const story = useMemo(() => {
    if (!r) return;
    const { line, clocks, control } = game;
    const title = (n: number) =>
      r.label === "Book" ? named(names, line.slice(0, n))?.name || "" : "";
    const before = clocks[ply - 3],
      left = clocks[ply - 1],
      student = prior ? undefined : you,
      last = r.label === "Book" && !!rows[ply] && rows[ply].label !== "Book",
      theirs = r.label === "Book" && student && named(names, line),
      course = theirs && student ? courseOf(theirs, student) : undefined;
    return talk({
      p: pre,
      r,
      prev: line[ply - 2],
      you: student,
      opening: title(ply) !== title(ply - 1) ? title(ply) : undefined,
      note:
        main.root.fen === INITIAL_FEN
          ? bookNote(line.slice(0, ply), student, course)
          : undefined,
      plan: last ? handOver(p, student, course) : undefined,
      rows,
      history: main.history,
      clock:
        control && before !== undefined && left !== undefined
          ? {
              ...control,
              before,
              spent: Math.max(0, before + control.plus - left),
            }
          : undefined,
    });
  }, [r, names, you, prior, game, rows]);
  // While a review runs, the story is told anew only now and then.
  const seen = rows.filter(Boolean).length,
    saga = useMemo(
      () =>
        recap({
          rows,
          history: main.history,
          sans: game.line,
          you,
          from: s.match?.from,
          result: g.headers.get("Result"),
          opening: op.name && familyOf(op.name.replace(/^[A-E]\d\d · /, "")),
        }),
      [game, you, shown?.complete && shown, seen >> 4],
    );
  const reviewMode = tab !== "Analysis";
  // Earlier games of the student. The latest are enough to remember.
  const past = useMemo(
      () =>
        you && s.report?.complete
          ? played(
              items
                .filter((x) => x.id !== s.id && x.date <= s.date)
                .sort((a, b) => b.date - a.date)
                .slice(0, 40),
              me,
            )
          : [],
      [items.length, s.id, you, me, !!s.report?.complete],
    ),
    today = useMemo(
      () => ({
        id: s.id,
        date: s.date,
        white: you === "white",
        rows,
        fen: main.root.fen === INITIAL_FEN ? undefined : main.root.fen,
      }),
      [s.id, you, rows, main],
    ),
    grown = useMemo(
      () => (past.length ? growth(past, today) : ""),
      [past, today],
    ),
    saying = useMemo(
      () =>
        grown
          ? { ...saga, parts: [...saga.parts, { weight: 2.5, text: grown }] }
          : saga,
      [saga, grown],
    ),
    memory = useMemo(
      () =>
        r && past.length && !prior
          ? remember(
              past,
              today,
              r,
              pre,
              /in this game\./.test(story?.tip || ""),
            )
          : undefined,
      [r, past, today, prior, story],
    ),
    plan = useMemo(
      () =>
        r && story
          ? steps(
              pre,
              r,
              story,
              rows,
              !you || r.white === (you === "white"),
              !!memory,
            )
          : [],
      [r, story, rows, memory, you],
    ),
    at = leaf.of === r?.i ? Math.min(leaf.n, plan.length - 1) : 0,
    // A line that is not a step of the coach takes his place.
    aside = line && !line.guided;
  // What the review found for this position, when it is on the main line.
  const stored = r?.actual || (!ply ? rows[0]?.best : undefined),
    storedWhite = r?.white ?? main.history[0].turn === "white";
  const data = tab === "Analysis" ? analysis?.lines[0] : stored;
  const white = tab === "Analysis" ? p.turn === "white" : storedWhite;
  // The bar and the number beside it. Until a new analysis has arrived they
  // show what the review knows of the position, or else stay where they
  // were, so the bar glides to its new place instead of dropping to the
  // middle first. A practice position shows nothing.
  const hidden = retry || (!!line && !line.score),
    coming = tab === "Analysis" && !analysis && !retry && !line && !end,
    known = hidden
      ? undefined
      : line?.score || data
        ? (line?.score ?? ([data!, white] as const))
        : tab === "Analysis" && stored
          ? ([stored, storedWhite] as const)
          : undefined;
  const gauge = useRef({ val: "", percent: 50 });
  if (known)
    gauge.current = {
      val: display(known[0], known[1]),
      percent: Math.max(
        3,
        Math.min(
          97,
          50 +
            (known[1] ? 1 : -1) *
              (known[0].mate
                ? Math.sign(known[0].mate) * 47
                : Math.tanh((known[0].cp || 0) / 400) * 47),
        ),
      ),
    };
  else if (!coming) gauge.current = { val: "", percent: 50 };
  // The last word on a mate is the result.
  if (end === "Checkmate" && !retry)
    gauge.current =
      p.turn === "white"
        ? { val: "0–1", percent: 0 }
        : { val: "1–0", percent: 100 };
  const { val, percent } = gauge.current,
    // The bar has room for "2.5". Its side already says who is better.
    short = val
      .replace(/^[+−]/, "")
      .replace(/^\d+\.\d+$/, (n) => (Math.round(+n * 10) / 10).toFixed(1));
  const busy = !!stage;
  const [again, setAgain] = useState(false),
    [pickCfg, setPick] = useState<Partial<Config>>({});
  const choice: Config = { ...c, ...pickCfg };
  async function run(with_: Config = choice) {
    if (!length || busy) return;
    const c = with_;
    setAgain(false);
    setTab("Overview");
    setFilter("All moves");
    if (!onMain) go(pathAt(Math.min(ply, length)));
    const id = (job.current = Date.now()),
      report: Report = { rows: [], config: c, model, complete: false };
    front.current = true;
    stageTo("Starting");
    progress(0);
    tell("");
    let latest = 0;
    const off = window.desk.progress((key, row, stage, done) => {
      if (id !== key || job.current !== id) return;
      report.rows[row.i] = row;
      if (
        performance.now() - latest >= 80 ||
        row.i === 0 ||
        row.i === length - 1
      ) {
        latest = performance.now();
        stageTo(stage);
        progress(done);
        const part = { ...report, rows: report.rows.slice() },
          value = reviewed(s, part);
        if (value) patch(value);
        else setDraft(part);
      }
    });
    try {
      const finished = await window.desk.review(s.pgn, c, id);
      if (job.current === id) {
        patch(reviewed(s, { ...report, rows: finished, complete: true })!);
        looked(s.id);
      }
    } catch (e) {
      const value = report.rows.length ? reviewed(s, report) : undefined;
      if (job.current === id && value) patch(value);
      if (job.current === id && !String(e).includes("Canceled")) tell(err(e));
    } finally {
      off();
      stageTo("");
      setDraft(undefined);
      if (job.current === id || !job.current) front.current = false;
    }
  }
  useEffect(() => {
    const old = s.report;
    // Opening a game is looking at its review.
    if (s.fresh) patch({ fresh: false });
    if (old?.complete && !s.example) looked(s.id);
    const first = onOpening(s, c);
    if (first) run(first);
    return () => {
      job.current = 0;
      counter.current++;
      front.current = false;
      void window.desk.cancel();
    };
  }, []);
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest" });
  }, [path, tab, filter]);
  useEffect(() => {
    const n = ++counter.current;
    result(undefined);
    think(false);
    if (tab !== "Analysis" || retry || line || end) return;
    const engine = c.mode === "hybrid" ? "lc" : c.mode;
    think(true);
    const timer = setTimeout(
      () =>
        // Show a first answer quickly, then replace it with the full search.
        presets[c.preset][engine]
          .reduce(
            (before, budget, at) =>
              before.then(async () => {
                // A search runs to its end, so the long one waits until the
                // position stays on the board.
                if (at) await new Promise((ok) => setTimeout(ok, 600));
                if (n !== counter.current) return;
                const x = await window.desk.search(
                  { engine, root: selected.root, pv: c.pv, budget },
                  c,
                );
                if (n === counter.current) result(x);
              }),
            Promise.resolve(),
          )
          .catch((e) => {
            if (n === counter.current) tell(err(e));
          })
          .finally(() => {
            if (n === counter.current) think(false);
          }),
      160,
    );
    return () => clearTimeout(timer);
  }, [path, tab, c, env.paths, line?.title, retry]);
  function reset() {
    counter.current++;
    setRetry(false);
    prove(undefined);
    setHint("");
    say("");
    setLine(undefined);
    turnTo({ of: -1, n: 0 });
    setAuto(false);
  }
  useImperativeHandle(showOverview, () => () => {
    reset();
    setTab(length ? "Overview" : "Analysis");
    if (!onMain) setPath(pathAt(Math.min(ply, length)));
  });
  function go(to: number[], keepAuto = false) {
    reset();
    setPath(to);
    if (keepAuto) setAuto(true);
  }
  function jump(n: number) {
    go(pathAt(Math.max(0, Math.min(n, length))));
    if (reviewMode) setTab("Coach");
  }
  function nav(d: number) {
    if (line && aside) {
      const step = Math.max(0, Math.min(line.moves.length, line.step + d));
      setLine({ ...line, step, auto: false });
      return;
    }
    if (d < 0) go(path.slice(0, -1));
    else if (selected.tree.children[0]) go([...path, 0]);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        modal ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(
          (e.target as HTMLElement).tagName,
        )
      )
        return;
      if (e.key === "ArrowLeft") nav(-1);
      else if (e.key === "ArrowRight") nav(1);
      else if (featured && plan.length && e.key === "ArrowDown")
        shows(Math.min(plan.length - 1, at + 1));
      else if (featured && plan.length && e.key === "ArrowUp")
        shows(Math.max(0, at - 1));
      else if (e.key === "Home") jump(0);
      else if (e.key === "End") jump(length);
      else if (e.key === "Escape") reset();
      else if (e.key === "f") setFlip(!flip);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    if (!(line?.auto || auto)) return;
    const t = setTimeout(() => {
      if (line) {
        const end = line.stop ?? line.moves.length;
        setLine({
          ...line,
          step: Math.min(end, line.step + 1),
          auto: line.step + 1 < end,
        });
      } else if (selected.tree.children[0]) go([...path, 0], true);
      else setAuto(false);
    }, opt.delay);
    return () => clearTimeout(t);
  }, [line, auto, path, opt.delay]);
  // A wrong try stays on the board for a moment, then comes the answer to it,
  // and then the position is back for the next one.
  useEffect(() => {
    if (!proof) return;
    const more = proof.step < proof.moves.length,
      t = setTimeout(
        () => prove(more ? { ...proof, step: proof.step + 1 } : undefined),
        more ? 750 : proof.ms,
      );
    return () => clearTimeout(t);
  }, [proof]);
  /** Goes to a step of the coach. The board plays up to its position. */
  function shows(n: number) {
    const x = plan[n];
    if (!r || !x) return;
    setAuto(false);
    turnTo({ of: r.i, n });
    if (!x.show) {
      setLine(undefined);
      return;
    }
    const { moves, from, to } = x.show,
      runs = opt.auto && from < to;
    setLine({
      title: x.name,
      base: path.slice(0, ply - 1),
      moves,
      step: runs ? from : to,
      stop: to,
      auto: runs,
      guided: true,
      score: scoreOf(moves),
    });
  }
  /** The evaluation of the line the board shows. */
  const scoreOf = (moves: string[]) =>
    r && ([moves[0] === r.actual.pv[0] ? r.actual : r.best, r.white] as const);
  /** A move the coach names, shown on the board while he goes on. */
  const point: typeof browse = (_title, moves, _offset, step = 1) =>
    setLine({
      title: plan[at].name,
      base: path.slice(0, ply - 1),
      moves,
      step,
      stop: step,
      auto: false,
      guided: true,
      score: scoreOf(moves),
    });
  /** On to the next step, then to the next move or moment. */
  function onward() {
    if (at + 1 < plan.length) return shows(at + 1);
    if (!r || !tour.includes(r.i)) return jump(ply + 1);
    const i = tour[tour.indexOf(r.i) + 1];
    if (i !== undefined) return jump(i + 1);
    setTour([]);
    reset();
    setTab("Overview");
  }
  function browse(title: string, moves: string[], offset = 0, step = 1) {
    setAuto(false);
    // The evaluation of the line itself, when it is one the engine gave.
    const ideas =
        tab === "Analysis" ? (analysis?.lines ?? line?.ideas) : undefined,
      // The reply is the rest of the line that was played.
      scored = [
        r?.best,
        r && joined({ r, rows }).actual,
        r?.actual,
        r?.second,
      ].find((l) => l?.pv.join().endsWith(moves.join())),
      threat = r?.threat?.pv === moves && r.threat,
      idea = ideas?.find((l) => l.pv === moves);
    setLine({
      title,
      moves,
      score: threat
        ? [threat, !r!.white]
        : scored
          ? [scored, r!.white]
          : idea && [idea, view.p.turn === "white"],
      ideas,
      base: tab === "Analysis" ? path : path.slice(0, ply - 1 + offset),
      step,
      auto: opt.auto && step < moves.length,
    });
  }
  function begin() {
    reset();
    setTried(s.attempts.length);
    setRetry(true);
  }
  async function move(m: string) {
    if (retry && r) {
      const n = ++counter.current;
      say("Checking…");
      try {
        const cfg = shown!.config;
        const ask = (x: Query) => window.desk.search(x, cfg);
        // The review has searched its own lines already. Any other move needs
        // two searches, which run side by side.
        const judged =
          r.refined && [r.best, r.second, r.actual].find((l) => l?.pv[0] === m);
        let q: Pick<Row, "best" | "actual" | "a" | "b" | "loss">;
        if (judged) {
          const a = ep(judged, r.engine);
          q = {
            best: r.best,
            actual: judged,
            a,
            b: r.b,
            loss: Math.max(0, r.b - a),
          };
        } else {
          const { root } = view,
            { engine, budget } = r;
          const own = ask({
            root,
            engine,
            budget,
            pv: 1,
            only: m,
            continuation: true,
          });
          own.catch(() => {});
          q = await compare(root, m, engine, budget, (x) =>
            x.only ? own : ask(x),
          );
        }
        if (n !== counter.current) return;
        const had = q.best.mate ?? 0,
          gets = q.actual.mate ?? 0,
          // Letting a short mate go is a Miss, however far ahead one stays.
          slow = had > 0 && had <= 2 && gets === 0,
          ok = q.loss <= 0.02 && !slow && !(had > 0 && gets < 0);
        const told = talk({
          p: view.p,
          r: {
            ...r,
            ...q,
            label: quality(q.loss, cfg.cuts),
            threat: undefined,
            acceptance: undefined,
          },
          prev: main.nodes[ply - 2]?.data.san,
          you: view.p.turn,
          mode: "short",
        });
        if (ok || slow)
          say(
            ok
              ? "Strong choice! " + plain(told.why)
              : "Try again. There’s a mate here.",
          );
        else {
          const { moves, text } = refute(view.p, q, told.why);
          say("Try again. " + text);
          setHint("");
          prove({ moves, step: 1, ms: readingTime(text) });
        }
        patch({ attempts: [...s.attempts, { i: r.i, move: m, ok }] });
      } catch (e) {
        say(err(e));
      }
      return;
    }
    if (line || end) return;
    if (busy && grows(s, g, path)) {
      tell("Pause the review before extending the main line.");
      return;
    }
    const to = moved(s, g, path, m);
    if (to.value) {
      setUndo([...undo, { path, was: to.was! }]);
      patch(to.value);
      setTab("Analysis");
    }
    go(to.path);
  }
  function matchesSide(row: Row) {
    return (
      own.includes(row) &&
      (opt.side === "Both" || (row.white ? "White" : "Black") === opt.side)
    );
  }
  const filtered = rows.filter(
    (x) =>
      matchesSide(x) &&
      (filter === "All moves" ? isKey(x) : x.label === filter),
  );
  function keyMoment(d: number) {
    const order = d < 0 ? filtered.slice().reverse() : filtered;
    const x = order.find((x) => d * (x.i + 1 - ply) > 0) || order[0];
    if (x) jump(x.i + 1);
  }
  const clock = (w: boolean) =>
    view.nodes
      .map((n, i) =>
        view.history[i].turn === (w ? "white" : "black")
          ? n.data.comments?.join(" ").match(/\[%clk\s+([\d.:]+)\]/)?.[1]
          : null,
      )
      .filter(Boolean)
      .at(-1);
  /** A clock as a player reads it: "5:08", with tenths only at the very end. */
  const face = (clk: string) => {
    const [sec = "0", min = "0", hours = "0"] = clk.split(":").reverse(),
      whole = Math.floor(+sec),
      tenths =
        !+hours && !+min && whole < 20 ? sec.match(/\.\d/)?.[0] || "" : "";
    return (
      (+hours ? +hours + ":" + min.padStart(2, "0") : String(+min)) +
      ":" +
      String(whole).padStart(2, "0") +
      tenths
    );
  };
  function player(w: boolean) {
    const taken: string[] = [];
    const material = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    let advantage = 0;
    for (const [, piece] of p.board)
      advantage +=
        material[makePiece(piece).toLowerCase() as keyof typeof material] *
        ((piece.color === "white") === w ? 1 : -1);
    for (const key of "ppppppppnnbbrrq") {
      const k = w ? key : key.toUpperCase();
      const count = (grid: typeof p.board) =>
        [...grid].filter(([, piece]) => makePiece(piece) === k).length;
      if (
        count(main.history[0].board) - count(p.board) >
        taken.filter((x) => x === k).length
      )
        taken.push(k);
    }
    const name = nameOf(g, w),
      time = clock(w),
      rating = tag(g, w ? "WhiteElo" : "BlackElo");
    return (
      <div
        className="player"
        data-turn={((p.turn === "white") === w && !end) || undefined}
      >
        <div className={"avatar " + (!w ? "dark" : "")}>
          <Piece k={w ? "N" : "n"} />
        </div>
        <div className="playerMeta">
          <div>
            <b>{name}</b>
            {rating && <span>{rating}</span>}
          </div>
          {!!taken.length && (
            <div className="taken" data-dark={w || undefined}>
              {taken.map((k, i) => (
                <Piece key={i} k={k} theme={theme} />
              ))}
              {advantage > 0 && <small>+{advantage}</small>}
            </div>
          )}
        </div>
        <div className="spacer" />
        {time && <strong className={w ? "" : "dark"}>{face(time)}</strong>}
      </div>
    );
  }
  const times = useMemo(
      () => timesOf(game.clocks, game.control, rows),
      [game, shown?.rows],
    ),
    lines = useMemo(() => strands(g), [g]),
    spotKey = path.join();
  /** The lines beside a move. In practice they could give the answer away. */
  const linesAt = (i: number) =>
    !retry &&
    lines.get(i)?.map((s) => (
      <div
        key={s.moves[0].path.join()}
        style={{ "--in": Math.min(3, s.depth) } as React.CSSProperties}
      >
        <MoveLine
          className="own-line"
          first={startOf(main.history[0], s.from)}
          count={s.moves.length}
          cell={(n) => {
            const { san, path: to } = s.moves[n],
              on = to.join() === spotKey;
            return (
              <button
                className={on ? "on" : ""}
                aria-current={on ? "step" : undefined}
                ref={on ? active : undefined}
                onClick={() => go(to)}
              >
                {san}
              </button>
            );
          }}
        />
      </div>
    ));
  const moveAt = (i: number) => {
    const n = main.nodes[i],
      // Also at the last move of a game that a line goes on from.
      on =
        ply === i + 1 &&
        path.slice(0, -1).every((x) => !x) &&
        selected.nodes[i].data.san === n.data.san,
      played = i >= (s.match?.from ?? 0),
      row = played ? rows[i] : undefined,
      sought =
        filter !== "All moves" && row?.label === filter && matchesSide(row);
    // Ordinary good moves stay plain, so the important ones stand out.
    const marked =
      row &&
      (notable.includes(row.label) ||
        sought ||
        (row.label === "Book" && rows[i + 1] && rows[i + 1].label !== "Book"));
    return (
      <button
        className={"move " + (on ? "on" : "")}
        style={marked ? { color: colorOf(row!.label) } : undefined}
        data-given={!played || undefined}
        data-time={times[i]?.text}
        data-pace={times[i]?.kind}
        data-dim={(filter !== "All moves" && !sought) || undefined}
        aria-current={on ? "step" : undefined}
        ref={on ? active : undefined}
        onClick={() => jump(i + 1)}
      >
        {marked ? (
          <Badge name={row!.label} />
        ) : (
          !!rows.length && <i className="slot" />
        )}
        {n.data.san}
        {n.data.nags?.map(
          (n) => ["", "!", "?", "!!", "??", "!?", "?!"][n] || "$" + n,
        )}
        {notes(n.data.comments).length ? " ·" : ""}
      </button>
    );
  };
  const info = analysis?.info || rows[0]?.info;
  const pv = line ? sans(view.p, line.moves) : [];
  // What the coach said stays in sight while a line of the review plays.
  const better = aside && line.title === "Best line" && story?.better,
    told =
      line && aside && r && story && reviewMode
        ? {
            mood: better ? ("happy" as const) : moodOf(r.label),
            title: better
              ? sans(pre, r.best.pv)[0] + " was stronger"
              : main.nodes[r.i].data.san + " " + verdicts[r.label],
            children: (
              <Said
                text={better || story.why}
                r={joined({ r, rows })}
                browse={browse}
                playing={line}
              />
            ),
          }
        : undefined;
  const overview =
    !line && !retry && tab === "Overview" && !!own.length && onMain;
  const featured =
      reviewMode && !retry && !aside && tab === "Coach" ? r : undefined,
    here = featured && plan[at],
    pointed = here && pointer(here, featured, line);
  const resultTag = tag(g, "Result");
  const gameTitle =
    op.name ||
    (main.root.fen !== INITIAL_FEN
      ? "Custom position"
      : length
        ? "Game review"
        : "Analysis board");
  const momentIndex = filtered.findIndex((row) => row.i === ply - 1);
  // Below everything runs the course of the game: the evaluation, or the
  // material as long as there is no review. Practice shows no more than what
  // is on the board already.
  const spoken = main.nodes.map(
      (n, i) => num(main.history[i]) + " " + n.data.san,
    ),
    points = useMemo(() => balance(main.history), [main]),
    graded = !!rows.length && !retry,
    // A branch stands where it leaves the game. One that begins with the move
    // of the game leaves it after that.
    fork = path.findIndex((i) => i),
    place = onMain
      ? view.nodes.length
      : fork + +(selected.nodes[fork].data.san === main.nodes[fork]?.data.san);
  const strip = opt.graph && !!length;
  return (
    <main className={"review-workspace" + (strip ? "" : " no-strip")}>
      <div className="workspace-heading">
        <button
          className="workspace-back"
          title="Open library"
          onClick={library}
        >
          <Icon name="back" />
        </button>
        <div>
          <h1 title={gameTitle}>{gameTitle}</h1>
        </div>
        {["1-0", "0-1", "1/2-1/2"].includes(resultTag) && !retry && (
          <div className="game-result">
            <strong>
              {resultTag.replaceAll("1/2", "½").replace("-", "–")}
            </strong>
          </div>
        )}
        {!!more.length && !retry && (
          <button
            className="outline more-news"
            title="Open the next review you have not looked at"
            onClick={() => next(more[0])}
          >
            Next new review
            <i className="count" aria-hidden>
              {more.length}
            </i>
            <Icon name="arrow" size={17} />
          </button>
        )}
        <button title="Game details" onClick={() => show("Game details")}>
          <Icon name="more" />
        </button>
      </div>
      <div className="left">
        {player(flip)}
        <div
          className="surface"
          // A click takes the position back at once.
          onPointerDown={proof && (() => prove(undefined))}
        >
          {opt.bar && (
            <div className={"bar " + (flip ? "reverse" : "")}>
              <div style={{ height: percent + "%" }} />
              <span
                title={val && "White-perspective evaluation " + val}
                className={percent < 50 ? "negative" : ""}
              >
                {short}
              </span>
            </div>
          )}
          <Board
            grid={p.board}
            pos={p}
            last={last}
            theme={theme}
            flip={flip}
            move={!line && !proof && !end ? move : undefined}
            loneF={() => setFlip(!flip)}
            marks={
              retry && !proof && hint.length === 2
                ? [hint]
                : here && opt.coach && (line || here.id !== "idea")
                  ? here.marks
                  : featured && opt.coach && !line
                    ? [...featured.marks, given(featured) || ""]
                    : []
            }
            badge={opt.badges && !line && !retry ? r?.label : undefined}
            arrows={
              retry
                ? proof
                  ? // The answer, before it is played and after.
                    proof.moves.slice(1)
                  : hint.length > 2
                    ? [hint]
                    : []
                : pointed
                  ? (pointed.tone === "best" ? opt.best : opt.coach)
                    ? [pointed.move]
                    : []
                  : here && line
                    ? []
                    : featured
                      ? [
                          // The best move itself is on the board already.
                          opt.best &&
                          featured.best.pv[0] !== featured.actual.pv[0]
                            ? featured.best.pv[0]
                            : "",
                          ...(opt.coach && last
                            ? featured.marks.map((t) => last.slice(2, 4) + t)
                            : []),
                        ]
                      : analysis && opt.best && !line
                        ? [analysis.lines[0].pv[0]]
                        : []
            }
            tones={proof ? ["threat"] : pointed && [pointed.tone]}
          />
        </div>
        {player(!flip)}
        <div className="transport">
          <div className="transport-side">
            <button title="Flip board (F)" onClick={() => setFlip(!flip)}>
              <Icon name="flip" />
            </button>
            <button
              title="Position editor"
              disabled={retry}
              onClick={() => editor(makeFen(p.toSetup()))}
            >
              <Icon name="edit" />
            </button>
          </div>
          <button
            title="Start"
            disabled={retry}
            onClick={() =>
              line && aside
                ? setLine({ ...line, step: 0, auto: false })
                : jump(0)
            }
          >
            <Icon name="first" />
          </button>
          <button
            className="ply-step"
            title="Previous move"
            disabled={retry}
            onClick={() => nav(-1)}
          >
            <Icon name="back" size={23} />
          </button>
          <button
            className="play"
            title="Autoplay"
            disabled={retry}
            onClick={() =>
              line && aside
                ? setLine({
                    ...line,
                    auto: !line.auto,
                    step: line.step === line.moves.length ? 0 : line.step,
                  })
                : go(path, !auto)
            }
          >
            <Icon name={(aside && line.auto) || auto ? "pause" : "play"} />
          </button>
          <button
            className="ply-step"
            title="Next move"
            disabled={retry}
            onClick={() => nav(1)}
          >
            <Icon name="next" size={23} />
          </button>
          <button
            title="End"
            disabled={retry}
            onClick={() =>
              line && aside
                ? setLine({ ...line, step: line.moves.length, auto: false })
                : jump(length)
            }
          >
            <Icon name="last" />
          </button>
          <div className="transport-side end">
            {!!undo.length && (
              <button
                title="Undo my move"
                disabled={busy || retry}
                onClick={() => {
                  const last = undo.at(-1)!;
                  patch(last.was);
                  setUndo(undo.slice(0, -1));
                  go(last.path);
                }}
              >
                <Icon name="undo" />
              </button>
            )}
            <button
              title="Play from here"
              disabled={!!end || retry}
              onClick={() =>
                // A line can also end in a third repetition.
                terminal(p, replay(spot).history)
                  ? tell("This position is already a draw.")
                  : playFrom(spot)
              }
            >
              <BotIcon />
            </button>
            <button title="Review settings" onClick={() => show("Settings")}>
              <Icon name="sliders" />
            </button>
          </div>
        </div>
      </div>
      <section
        className={"report " + (retry || aside ? "study" : tab.toLowerCase())}
      >
        {(retry || aside) && (
          <div className="title">
            <h2>{retry ? "Practice position" : line?.title}</h2>
          </div>
        )}
        {!retry && !aside && (
          <div className="tabs">
            {(["Overview", "Coach", "Analysis"] as const).map((t, i) => (
              <button
                className={tab === t ? "current" : ""}
                aria-pressed={tab === t}
                key={t}
                onClick={() => {
                  if (line) reset();
                  setTab(t);
                  if (i === 1 && !ply && length) go([0]);
                }}
              >
                <Icon name={(["review", "coach", "analyze"] as const)[i]} />
                {t}
              </button>
            ))}
          </div>
        )}
        {busy && (
          <div className="progress">
            {stage} · {Math.round(done * 100)}%{" "}
            <progress value={done} max={1} />
            <button onClick={() => window.desk.cancel()}>Pause</button>
          </div>
        )}
        <div className="content">
          {line && aside ? (
            <>
              {told && <Talk {...told} />}
              <MoveLine
                className="wrap review-moves"
                first={view.p}
                count={pv.length}
                cell={(i) => (
                  <button
                    className={i + 1 === line.step ? "on" : ""}
                    onClick={() =>
                      setLine({ ...line, step: i + 1, auto: false })
                    }
                  >
                    {pv[i]}
                  </button>
                )}
              />
              {/* What there is to compare it with stays one click away. */}
              {line.ideas ? (
                <Suggestions
                  {...{ browse, theme, flip }}
                  p={view.p}
                  white={view.p.turn === "white"}
                  lines={line.ideas}
                  count={c.pv}
                  playing={line.moves}
                />
              ) : (
                told && (
                  <Ways
                    {...{ browse, theme, flip }}
                    r={r!}
                    p={pre}
                    playing={line.moves}
                  />
                )
              )}
            </>
          ) : retry && r ? (
            <div className="review-focus">
              <Talk
                mood={
                  feedback.startsWith("Strong")
                    ? "wow"
                    : feedback.startsWith("Try")
                      ? "oops"
                      : "calm"
                }
                title="Find a stronger move"
              >
                {feedback}
              </Talk>
              <Tries
                list={s.attempts
                  .slice(tried)
                  .filter((x) => x.i === r.i)
                  .map((x) => ({ name: sans(view.p, [x.move])[0], ok: x.ok }))}
              />
            </div>
          ) : tab === "Analysis" ? (
            <>
              <div className="row review-turn">
                <h2>
                  {end ? (
                    "Game over"
                  ) : (
                    <>
                      <span
                        className="review-side"
                        style={{ background: theme.dark }}
                      >
                        <Piece
                          k={p.turn === "white" ? "K" : "k"}
                          theme={theme}
                        />
                      </span>
                      {p.turn[0].toUpperCase() + p.turn.slice(1)} to move
                      {p.isCheck() && " · Check"}
                    </>
                  )}
                </h2>
                <button
                  className="outline"
                  onClick={() =>
                    navigator.clipboard.writeText(makeFen(p.toSetup()))
                  }
                >
                  Copy FEN
                </button>
              </div>
              {end ? (
                <>
                  <Finish {...{ p, end, theme }} />
                  {onMain && ply > 3 && (
                    <Stations
                      {...{ theme, flip, jump }}
                      keys={own.filter(isKey)}
                      most={3}
                      history={main.history}
                      names={spoken}
                      last={main.root.moves}
                    />
                  )}
                </>
              ) : (
                <Suggestions
                  {...{ p, white, browse, theme, flip }}
                  lines={analysis?.lines}
                  count={c.pv}
                />
              )}
            </>
          ) : !rows.length ? (
            <>
              <Talk
                mood={busy ? "calm" : "happy"}
                title={
                  busy
                    ? "Let me play through it"
                    : length
                      ? "Shall we look at this one?"
                      : "Your move"
                }
              >
                {busy
                  ? "I start with a quick look at every move, then I go deeper."
                  : length
                    ? "I will show you where it turned."
                    : "Play on the board, or bring in a game."}
              </Talk>
              {!!length && (
                <Stations
                  {...{ theme, flip, jump }}
                  history={main.history}
                  names={spoken}
                  last={main.root.moves}
                />
              )}
              {!length && main.root.fen === INITIAL_FEN && (
                <Openers {...{ theme, flip, move }} />
              )}
              {!busy && (
                <button
                  className="primary wide"
                  onClick={() => (length ? run() : show("Import PGN"))}
                >
                  {length ? "Run review" : "Import a game"}
                </button>
              )}
            </>
          ) : tab === "Overview" ? (
            <>
              {kept.length > 1 && !busy && s.report?.complete && (
                <div className="versions" aria-label="Reviews of this game">
                  {kept
                    .sort((a, b) => versionOf(a).localeCompare(versionOf(b)))
                    .map((x) => (
                      <button
                        key={versionOf(x)}
                        aria-pressed={x === s.report}
                        onClick={() =>
                          patch({
                            report: x,
                            others: [s.report!, ...s.others!].filter(
                              (y) => y !== x,
                            ),
                          })
                        }
                      >
                        {versionOf(x)}
                      </button>
                    ))}
                </div>
              )}
              {!!own.length && <Summary recap={saying} jump={jump} />}
              <Overview
                g={g}
                rows={own}
                complete={!!shown?.complete}
                theirs={s.source?.accuracy}
                terms={() => termsFor(s)}
                choose={(l) => {
                  setFilter(l);
                  const sameSide = rows.find(
                    (x) => x.label === l && matchesSide(x),
                  );
                  if (!sameSide) change({ ...opt, side: "Both" });
                  jump((sameSide || own.find((x) => x.label === l)!).i + 1);
                }}
              />
            </>
          ) : r ? (
            <Coach
              r={joined({ r, rows })}
              {...{ p: pre, theme, flip, steps: plan, at, memory, visit }}
              browse={browse}
              point={point}
              go={shows}
              playing={line}
              whom={(id) => {
                const x = items.find((x) => x.id === id),
                  white = past.find((x) => x.id === id)?.white;
                return (
                  x?.pgn.match(
                    white ? /\[Black "([^"]+)"/ : /\[White "([^"]+)"/,
                  )?.[1] || ""
                );
              }}
              story={story!}
              lastBook={
                r.label === "Book" && !!rows[ply] && rows[ply].label !== "Book"
              }
            />
          ) : (
            <>
              <Talk
                mood="calm"
                title={
                  !onMain
                    ? "This is a line of your own"
                    : ply
                      ? "I have not seen this move yet"
                      : "Ready when you are"
                }
              />
              {onMain && (
                <Stations
                  {...{ theme, flip, jump }}
                  keys={own.filter(isKey)}
                  history={main.history}
                  names={spoken}
                  last={main.root.moves}
                />
              )}
              {!(onMain && ply && busy) && (
                <button
                  className="primary wide"
                  onClick={() =>
                    !onMain ? setTab("Analysis") : ply ? run() : jump(1)
                  }
                >
                  {!onMain
                    ? "Analyze this line"
                    : ply
                      ? "Resume review"
                      : "First move"}
                </button>
              )}
            </>
          )}
          {!aside && !retry && (
            <>
              {!onMain && (
                <div className="wrap">
                  <button
                    className="primary"
                    onClick={() => jump(Math.min(ply, length))}
                  >
                    Return to main line
                  </button>
                </div>
              )}
              {notes(
                ply
                  ? [
                      ...(selected.nodes.at(-1)?.data.startingComments || []),
                      ...(selected.nodes.at(-1)?.data.comments || []),
                    ]
                  : g.comments,
              ).map((v, i) => (
                <p className="source" key={i}>
                  Source · {v}
                </p>
              ))}
            </>
          )}
        </div>
        {aside && (
          <div className="guideStart">
            <button className="primary wide" onClick={reset}>
              Return to position
            </button>
          </div>
        )}
        {retry && r && (
          <div className="row actions coach-actions">
            <button
              onClick={() => {
                prove(undefined);
                setHint(r.best.pv[0].slice(0, 2));
              }}
            >
              Hint
            </button>
            <button
              onClick={() => {
                prove(undefined);
                setHint(r.best.pv[0]);
                say("The best move is " + sans(view.p, r.best.pv)[0] + ".");
              }}
            >
              Solution
            </button>
            <button className="primary" onClick={reset}>
              Return to review
            </button>
          </div>
        )}
        {featured && (
          <CoachActions
            r={featured}
            p={pre}
            browse={browse}
            retry={begin}
            next={
              at + 1 < plan.length ||
              (tour.includes(featured.i) ? true : ply < rows.length)
                ? onward
                : undefined
            }
          />
        )}
        {overview && !(again && !busy) && (
          <div className="guideStart">
            <button
              className="primary wide"
              onClick={() => {
                setFilter("All moves");
                // The moves of the student, when it is known who that is.
                const mine = rows.filter(
                    (x) =>
                      matchesSide(x) && (!you || x.white === (you === "white")),
                  ),
                  list = moments(mine).map((x) => x.i);
                setTour(list);
                jump((list[0] ?? (mine[0] || rows[0]).i) + 1);
              }}
            >
              Start guided review <Icon name="arrow" size={23} />
            </button>
          </div>
        )}
        {again && !busy && (
          <div className="again">
            {env.networkOK && (
              <div>
                <b>Engine</b>
                {(["sf", "lc", "hybrid"] as const).map((k) => (
                  <button
                    key={k}
                    aria-pressed={choice.mode === k}
                    onClick={() => setPick({ ...pickCfg, mode: k })}
                  >
                    {engines[k]}
                  </button>
                ))}
              </div>
            )}
            <div>
              <b>Effort</b>
              {(Object.keys(presets) as Config["preset"][]).map((k) => (
                <button
                  key={k}
                  aria-pressed={choice.preset === k}
                  onClick={() => setPick({ ...pickCfg, preset: k })}
                >
                  {k}
                </button>
              ))}
            </div>
            <button className="primary wide" onClick={() => run()}>
              Start review
            </button>
          </div>
        )}
        <footer>
          <span
            title={
              info
                ? [info.device, info.backend, info.network].join(" · ")
                : env.cpu
            }
          >
            <i className={thinking || busy ? "review-thinks" : ""} />
            {info?.name || "Stockfish"}
          </span>
          {!busy &&
            !!length &&
            !retry &&
            !aside &&
            (tab === "Analysis" || !!rows.length) && (
              <button
                aria-expanded={again}
                onClick={() => (s.report?.complete ? setAgain(!again) : run())}
              >
                {s.report?.complete
                  ? "Review again"
                  : rows.length
                    ? "Resume"
                    : "Run review"}
              </button>
            )}
        </footer>
      </section>
      <aside className="review-rail">
        <section className="move-card">
          <ScoreSheet
            className="moves"
            first={main.history[0]}
            count={length}
            cell={moveAt}
            below={linesAt}
            empty={10}
          />
        </section>
        {rows.length > 0 && (
          <section className="moments-card">
            <div className="moments-pick">
              <select
                aria-label="Moves to look at"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="All moves">Key moments</option>
                {labels.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
              <select
                aria-label="Side"
                value={opt.side}
                onChange={(e) => change({ ...opt, side: e.target.value })}
              >
                <option>Both</option>
                <option>White</option>
                <option>Black</option>
              </select>
            </div>
            {(filtered.length > 0 || filter !== "All moves") && (
              <>
                <div className="moment-nav">
                  <button
                    title="Previous key moment"
                    onClick={() => keyMoment(-1)}
                  >
                    <Icon name="back" size={15} />
                  </button>
                  <strong>
                    {/* A guided review counts its own moments. */}
                    {r && tour.includes(r.i)
                      ? tour.indexOf(r.i) + 1 + " / " + tour.length
                      : (momentIndex < 0 ? "–" : momentIndex + 1) +
                        " / " +
                        filtered.length}
                  </strong>
                  <button title="Next key moment" onClick={() => keyMoment(1)}>
                    <Icon name="next" size={15} />
                  </button>
                </div>
                <div className="moment-track">
                  {filtered.map((row) => (
                    <button
                      key={row.i}
                      className={row.i === ply - 1 ? "on" : ""}
                      title={
                        num(main.history[row.i]) +
                        " " +
                        main.nodes[row.i].data.san +
                        " · " +
                        row.label
                      }
                      onClick={() => jump(row.i + 1)}
                    >
                      <Badge name={row.label} />
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        )}
      </aside>
      {strip && (
        <section className="review-strip" aria-label="Course of the game">
          {(graded || !!val) && (
            <div className="strip-eval">
              <small>Evaluation</small>
              <strong>{val || "—"}</strong>
            </div>
          )}
          {!graded && (
            <div className="strip-eval plain">
              <small>Material</small>
              <strong>{signed(points[place])}</strong>
            </div>
          )}
          <Timeline
            rows={graded ? rows : []}
            keys={graded ? filtered : []}
            balance={retry ? points.slice(0, place + 1) : points}
            names={spoken}
            cursor={place}
            jump={retry ? undefined : jump}
          />
        </section>
      )}
    </main>
  );
}
settle()
  .then((restored) =>
    Promise.all([library(), window.desk.env(), restored] as const),
  )
  .then(([initial, env, restored]) =>
    createRoot(document.getElementById("root")!).render(
      <App
        {...{ initial, restored }}
        env={{ ...env, book: "" }}
        first={
          env.welcome &&
          !restored &&
          unknown(Object.keys(localStorage), initial)
        }
      />,
    ),
  )
  .catch((e) => (document.body.textContent = err(e)));
