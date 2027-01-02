import { createRoot } from "react-dom/client";
import { useEffect, useMemo, useRef, useState } from "react";
import "@fontsource-variable/special-gothic/standard.css";
import "./base.css";
import { Accounts, useAccounts } from "./accounts";
import { AddGames, type Taking } from "./add-games";
import { Icon, Logo, Skin, upgradeTheme, type Theme } from "./art";
import { occupied } from "./attention";
import { about } from "./backup";
import { backup, settle, stored } from "./backup-store";
import { BotRoom, running, sparring } from "./bots";
import { breather } from "./breathe";
import { collect, LARGEST, scan, twin, type Bunch } from "./collection";
import { Editor } from "./editor";
import { Endgames } from "./endgames";
import { Shapes } from "./figures";
import {
  demo,
  INITIAL_FEN,
  mainTrace,
  makePgn,
  parseGames,
  position,
  sans,
  tagIn,
  type Root,
} from "./game";
import { telling } from "./general-rows";
import { HereSheet } from "./here-sheet";
import { unseen, useReviews } from "./inbox";
import { Insights } from "./insights";
import { reviewed } from "./keeping";
import { Looks, Over, useFrame } from "./kit";
import { echoFor } from "./ladder";
import { Library } from "./library";
import { owner, sideOf, usualRating } from "./mistakes";
import { written } from "./notation";
import { Openings, type Entry } from "./openings";
import type { Target } from "./progress";
import { Puzzles } from "./puzzles";
import type { Found } from "./releases";
import { along, display, reason, upgradeConfig, type Config } from "./shared";
import type { View } from "./shelf";
import { restock } from "./stash";
import {
  create,
  library,
  remove,
  save,
  saveAll,
  type Env,
  type Study,
} from "./store";
import { firstPuzzles, KEY, unknown, type Student } from "./student";
import { appearance, StudyView, type Options } from "./study";
import { Today } from "./today";
import { Settings } from "./tools";
import { Welcome } from "./welcome";
type Room =
  | "home"
  | "review"
  | "bots"
  | "puzzles"
  | "openings"
  | "endgames"
  | "insights"
  | "library";
/** The rooms in the bar, by name. Some names stand for two of them. */
const places: [name: string, rooms: Room[]][] = [
  ["Play", ["bots"]],
  ["Puzzles", ["puzzles"]],
  ["Learn", ["openings", "endgames"]],
  ["Games", ["library", "review"]],
  ["Progress", ["insights"]],
];
function load<T>(k: string, def: T): T {
  try {
    return { ...def, ...JSON.parse(localStorage.getItem(k) || "{}") };
  } catch {
    return def;
  }
}
/** Whether something is being written in this place. */
const typing = (at: EventTarget) =>
  at instanceof Element &&
  !!at.closest("input, textarea, select, [contenteditable]");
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
function entryOf(s: Study, me: string): Entry | undefined {
  const { root, nodes } = mainTrace(parseGames(s.pgn)[0]);
  if (root.fen !== INITIAL_FEN || nodes.length < 3) return;
  return {
    sans: nodes.map((n) => n.data.san),
    side: sideOf(s, me) || "white",
  };
}
function App({ initial, env, restored, first }: Start) {
  const [items, setItems] = useState(initial);
  // Every day starts with the plan for it.
  const [room, enter] = useState<Room>("home");
  useFrame();
  const [entry, setEntry] = useState<Entry>();
  const [aim, setAim] = useState<Target>();
  const [chosen, setChosen] = useState(localStorage.getItem("me") || "");
  const [watching, watch] = useState(false);
  /** The game the list begins with, after it was open. */
  const was = useRef<string>(undefined);
  function destination(to: Room) {
    localStorage.setItem("screen", to);
    if (room === "review") was.current = id;
    else if (room === "library") was.current = undefined;
    if (to !== "openings") setEntry(undefined);
    enter(to);
    show("");
    tell("");
  }
  const [id, setId] = useState(localStorage.getItem("recent") || initial[0].id),
    [modal, show] = useState(""),
    [message, tell] = useState(() => {
      const n = initial.filter((x) => !x.example).length;
      return restored ? "Restored " + n + (n === 1 ? " game" : " games") : "";
    });
  const [editorFen, setEditorFen] = useState(INITIAL_FEN);
  const [spot, setSpot] = useState<Root>();
  const [start, setStart] = useState<number>(),
    [bunch, pick] = useState<Bunch>(),
    // A file with many games on its way into the library.
    [taking, take] = useState<Taking>();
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
      saveAll(list).catch((e) => tell(reason(e)));
    },
    (text) => tell(text),
    () => filling.current,
  );
  const me = useMemo(
    () => owner(items, chosen || linked.accounts[0]?.name),
    [items, chosen, linked.accounts],
  );
  /** Which of the players in imported games the student is. */
  function playAs(name: string) {
    localStorage.setItem("me", name);
    setChosen(name);
  }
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
  useEffect(() => {
    let last: HTMLButtonElement | undefined,
      name = "";
    // The second half of a double click is for what the first one pressed. By
    // then something else may stand in the same place.
    const first = (e: MouseEvent) => {
      if (!e.detail) return;
      const at = (e.target as Element).closest("button") ?? undefined,
        words = at?.textContent ?? "";
      if (
        e.detail > 1 &&
        last &&
        at &&
        (at !== last || (at.closest(".acts") && words !== name))
      ) {
        e.preventDefault();
        e.stopPropagation();
        at.blur();
      }
      last = at;
      name = words;
    };
    // A click with the mouse leaves no focus on its button. Enter is then for
    // what the page is about, and not for the same button once more.
    const free = (e: MouseEvent) => {
      const at = document.activeElement;
      if (
        e.detail &&
        at instanceof HTMLButtonElement &&
        at.contains(e.target as Node)
      )
        at.blur();
    };
    window.addEventListener("click", first, true);
    window.addEventListener("click", free);
    return () => {
      window.removeEventListener("click", first, true);
      window.removeEventListener("click", free);
    };
  }, []);
  const s = items.find((x) => x.id === id) || items[0];
  // Games of the student review themselves while nobody is looking.
  const [auto, setAuto] = useState(
    localStorage.getItem("autoReview") !== "off",
  );
  const front = useRef(false);
  // Where the student is and when they last did something there.
  const there = useRef({ room, playing: false, last: Date.now() });
  useEffect(() => {
    const look = (solving = false) => {
      there.current.last = Date.now();
      there.current.playing =
        room === "bots" ? !!running() : room === "home" && solving;
    };
    there.current.room = room;
    look();
    // The room itself has to do its part with the click first. An exercise on
    // Home counts from the first touch, not from the first look at the page.
    const soon = (e: Event) => {
      const exercise = ".stage.home.puzzles",
        on =
          there.current.playing ||
          // A typed move arrives at the page itself.
          (e instanceof KeyboardEvent &&
            e.key.length === 1 &&
            e.target === document.body) ||
          (e.target instanceof Element &&
            !!e.target.closest(`${exercise} :is(.field, .acts)`));
      setTimeout(() => look(on && !!document.querySelector(exercise)));
    };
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
      save(game).catch((e) => tell(reason(e)));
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
      (e) => tell(reason(e)),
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
        save(x).catch((e) => tell(reason(e)));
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
      save(first).catch((e) => tell(reason(e)));
    }
    if (ids.includes(id)) {
      setId(left[0].id);
      localStorage.setItem("recent", left[0].id);
    }
    setItems(left);
    remove(ids).catch((e) => tell(reason(e)));
  }
  function patch(value: Partial<Study>) {
    Object.assign(s, value);
    setItems((a) => a.slice());
    save(s).catch((e) => tell(reason(e)));
  }
  function open(item: Study, retry?: number, look = false) {
    watch(look);
    destination("review");
    show("");
    tell("");
    setStart(retry);
    setId(item.id);
    localStorage.setItem("recent", item.id);
    setItems((a) => [item, ...a.filter((x) => x.id !== item.id)]);
    save(item).catch((e) => tell(reason(e)));
  }
  function add(pgn: string) {
    // Also one that was put away. It does not come in a second time.
    open(twin(items, pgn) || create(pgn));
    pick(undefined);
  }
  async function read(text: string) {
    if (!text.trim()) return;
    if (taking) return show("Add games");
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
      if (!many.fresh) return tell("These games are in your library already.");
      pick(many);
      show("Add games");
    } catch (e) {
      tell(reason(e));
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
      if (looking.current === "Add games") {
        show("");
        if (came.length) go({ room: "library", tab: "all" });
      }
      tell(
        came.length.toLocaleString("en") +
          (came.length === 1 ? " game imported" : " games imported") +
          (bad ? " · " + bad.toLocaleString("en") + " could not be read" : ""),
      );
    } catch (e) {
      tell(reason(e));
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
        tell(reason(e));
      }
    }
  }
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
      tell(reason(e));
    }
  }
  async function download(pgn: string) {
    try {
      if (await window.desk.exportPgn(pgn)) tell("PGN saved");
    } catch (e) {
      tell(reason(e));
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
          display(along(r.actual), r.white) +
          " · " +
          r.info.name +
          " · Best line " +
          best,
      ];
    }
    download(makePgn(g));
  }
  /** The last room behind "Learn", which the name opens again. */
  const learn = useRef<Room>("openings");
  if (room === "openings" || room === "endgames") learn.current = room;
  const [round, renew] = useState(0);
  /** Opens a room from the bar. A second click begins it anew. */
  function enterFrom(to: Room) {
    setAim(undefined);
    setEntry(undefined);
    setVisit(visit + 1);
    // New reviews first, when there are some.
    if (to === "library") setShelfTab(news.length ? "new" : "all");
    // A finished game makes room for the next one. One that goes on stays.
    if (to === "bots" && !localStorage.getItem("bot.live")) renew((n) => n + 1);
    destination(to);
    if (news.length) was.current = undefined;
  }
  // A board someone picks in the settings is to be seen right away, also in a
  // game that has the colors of its opponent.
  const [trying, tryOut] = useState(false);
  useEffect(() => tryOut(false), [modal]);
  // A file that was only looked at does not wait for the next visit.
  useEffect(() => {
    if (modal !== "Add games" && !taking) pick(undefined);
  }, [modal]);
  const close = () => show(""),
    turnAuto = (on: boolean) => {
      localStorage.setItem("autoReview", on ? "on" : "off");
      setAuto(on);
    },
    looks = useMemo(
      () => ({ page: opt.page, rivals: opt.rivals && !trying }),
      [opt.page, opt.rivals, trying],
    );
  // A game can be pasted anywhere, also when nothing has the focus. Text for a
  // field, such as the name of an account, belongs there.
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if (modal || asking || !e.clipboardData || typing(e.target!)) return;
      e.preventDefault();
      void read(e.clipboardData.getData("text"));
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  });
  // A message goes by itself once somebody had the time to read it.
  useEffect(() => {
    if (!message) return;
    let left = 8;
    const timer = setInterval(() => {
      if (document.hasFocus() && !--left) tell("");
    }, 1000);
    return () => clearInterval(timer);
  }, [message]);
  const find = (id: string) => items.find((x) => x.id === id);
  return (
    <Skin value={theme}>
      <Looks value={looks}>
        <Shapes />
        <div
          inert={asking}
          className="shell"
          style={
            {
              "--light": theme.light,
              "--dark": theme.dark,
            } as React.CSSProperties
          }
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files[0]) file(e.dataTransfer.files[0]);
            else if (!typing(e.target)) read(e.dataTransfer.getData("text"));
          }}
        >
          <header className="top">
            <button
              className="home-button"
              title="Home"
              aria-current={room === "home" ? "page" : undefined}
              onClick={() => enterFrom("home")}
            >
              <Logo />
            </button>
            <nav>
              {places.map(([name, rooms]) => (
                <button
                  key={name}
                  title={name}
                  className={rooms.includes(room) ? "current" : ""}
                  aria-current={rooms.includes(room) ? "page" : undefined}
                  onClick={() =>
                    enterFrom(name === "Learn" ? learn.current : rooms[0])
                  }
                >
                  {name}
                  {name === "Games" && !!news.length && (
                    <i
                      aria-label={
                        news.length +
                        (news.length === 1 ? " new review" : " new reviews")
                      }
                    >
                      {news.length}
                    </i>
                  )}
                </button>
              ))}
            </nav>
            {update && (
              <button
                className="update"
                title={
                  "Version " +
                  update.version +
                  (update.page
                    ? " is out."
                    : " is ready. Your games are saved.")
                }
                onClick={() =>
                  update.page
                    ? window.desk.openRelease()
                    : window.desk.restart()
                }
              >
                Update
              </button>
            )}
            <button
              className="icon"
              title="Settings"
              aria-pressed={modal === "Settings"}
              onClick={() => show(modal === "Settings" ? "" : "Settings")}
            >
              <Icon name="sliders" />
            </button>
          </header>
          {!environment.book && room !== "home" ? (
            <main aria-busy="true" />
          ) : room === "bots" ? (
            <BotRoom
              key={round}
              {...{ theme, items, me, tell }}
              book={environment.book}
              train={(next) => {
                setEntry(next);
                destination("openings");
              }}
              archive={(game) => {
                setItems((prev) => [
                  game,
                  ...prev.filter((x) => x.id !== game.id),
                ]);
                save(game).catch((e) => tell(reason(e)));
              }}
              review={(game) => open(game)}
            />
          ) : room === "openings" ? (
            <Openings
              key={visit + (entry?.sans.join() || "")}
              {...{ theme, entry, items, me }}
              today={!entry && aim?.room === "openings" ? aim.line : undefined}
              turn={() => enterFrom("endgames")}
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
              analyze={launch}
              add={() => show("Add games")}
              choose={playAs}
            />
          ) : room === "puzzles" ? (
            <Puzzles
              key={visit}
              skin={theme}
              {...{ items, me }}
              start={aim}
              analyze={launch}
              watch={(id, ply) => {
                const item = find(id);
                if (item) open(item, ply, true);
              }}
            />
          ) : room === "endgames" ? (
            <Endgames
              key={visit}
              skin={theme}
              {...{ items, me }}
              turn={() => enterFrom("openings")}
              start={aim?.room === "endgames" ? aim.lesson : undefined}
            />
          ) : room === "insights" ? (
            <Insights
              key={visit}
              {...{ items, me, theme, go }}
              book={environment.book}
              start={aim?.room === "insights" ? aim.tab : undefined}
              open={(id, ply) => {
                const item = find(id);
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
              add={() => show("Add games")}
              connect={
                linked.accounts.length ? undefined : () => show("Accounts")
              }
              last={was.current}
              trouble={linked.problem}
              accounts={() => show("Accounts")}
            />
          ) : (
            <StudyView
              library={() => destination("library")}
              train={
                entryOf(s, me) &&
                (() => {
                  setEntry(entryOf(s, me));
                  destination("openings");
                })
              }
              save={(what) =>
                what === "review"
                  ? exportGame()
                  : // A game recorded on the board began without any moves.
                    void download(
                      what === "original" &&
                        parseGames(s.original)[0].moves.children.length
                        ? s.original
                        : s.pgn,
                    )
              }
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
                const item = find(id);
                if (item) open(item, ply, true);
              }}
              front={front}
              more={news.filter((x) => x.id !== s.id)}
              next={(game) => open(game)}
              opt={opt}
              env={environment}
            />
          )}
          {modal === "Add games" ? (
            <AddGames
              {...{ close, bunch, taking, file }}
              read={(text) => void read(text)}
              all={() => bunch && void takeAll(bunch)}
              one={(pgn) => {
                try {
                  add(makePgn(parseGames(pgn)[0]));
                } catch (e) {
                  tell(reason(e));
                }
              }}
              stop={() => (stop.current = true)}
              accounts={() => show("Accounts")}
              board={() => launch(INITIAL_FEN)}
              editor={() => {
                setEditorFen(INITIAL_FEN);
                show("Position editor");
              }}
            />
          ) : modal === "Accounts" ? (
            <Over name="Accounts" close={close}>
              <Accounts
                x={linked}
                setAuto={turnAuto}
                choose={playAs}
                {...{ auto, items, me }}
              />
            </Over>
          ) : modal === "Position editor" ? (
            <Editor initial={editorFen} {...{ theme, launch, tell, close }} />
          ) : modal === "Play from here" && spot ? (
            <HereSheet
              root={spot}
              bot={s.match?.bot}
              echo={echoFor(items, usualRating(items, me))}
              enter={() => destination("bots")}
              close={close}
            />
          ) : (
            modal === "Settings" && (
              <Settings
                {...{ c, opt, theme, items, tell, close, auto }}
                env={environment}
                setAuto={turnAuto}
                accounts={() => show("Accounts")}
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
                    tryOut(!!value.theme);
                    if (value.config) setConfig(value.config);
                  } catch {
                    tell("Theme is too large. Try smaller images.");
                  }
                }}
              />
            )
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
      </Looks>
    </Skin>
  );
}
settle()
  .then((restored) =>
    Promise.all([
      library(),
      window.desk.env(),
      restored,
      // Some parts measure their text, so the letters come first.
      document.fonts.load("1rem 'Special Gothic Variable'"),
    ] as const),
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
  .catch((e) => (document.body.textContent = reason(e)));
