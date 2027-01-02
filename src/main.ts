import {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  Notification,
  screen,
  session,
  shell,
} from "electron";
import { join } from "node:path";
import { cpus } from "node:os";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { Pool, pathsAt } from "./engine";
import { BotSession } from "./bot-engine";
import { parseGames, position } from "./game";
import { review } from "./review";
import { knownInParts, theory } from "./theory";
import { home, log, releaseHost, testing, updates } from "./home";
import { Releases } from "./releases";
import { isPage } from "./caller";
import * as backups from "./backup-files";
import { Weekly } from "./backup-weekly";
import { breather } from "./breathe";
import { Notices } from "./notices";
import { least, placed } from "./window-state";
import { Online, linkTo, sites } from "./online";
import type { Config, Paths } from "./shared";
// An update runs from its own folder, next to its own interface and data.
const base = join(__dirname, ".."),
  version: string = JSON.parse(
    readFileSync(join(base, "package.json"), "utf8"),
  ).version,
  index = join(base, "dist/index.html");
const bundled = pathsAt(
  join(app.isPackaged ? process.resourcesPath : app.getAppPath(), "engines"),
);
const data = async (name: string) =>
  JSON.parse(await readFile(join(base, "assets", name + ".json"), "utf8"));
let bots: Promise<BotSession> | undefined, playing: BotSession | undefined;
/** What the bots know is read when the first of them has to move. */
const opponent = () =>
  (bots ??= Promise.all([data("players"), data("replies")]).then(
    ([players, replies]) =>
      (playing = new BotSession(bundled, players, replies)),
    (e) => {
      bots = undefined;
      throw e;
    },
  ));
/** One of the five parts of the opening book. */
const volumes = ["a", "b", "c", "d", "e"] as const;
const volume = async (k: (typeof volumes)[number]) =>
  (await readFile(join(base, "assets", k + ".tsv"), "utf8")).trim();
let positions: Promise<Set<string>> | undefined;
/**
 * The opening book is worked out when the first review needs it, a few moves
 * at a time, so that the app answers in the meantime.
 */
const known = () =>
  (positions ??= Promise.all([Promise.all(volumes.map(volume)), data("theory")])
    .then(([parts, often]) =>
      knownInParts(parts.join("\n"), often, breather(8)),
    )
    .catch((e) => {
      positions = undefined;
      throw e;
    }));
/** How Windows draws its three buttons on the title bar of the page. */
const bar = (height: number, night: boolean) => ({
  color: "#00000000",
  symbolColor: night ? "#f2f2ed" : "#17191a",
  height: Math.round(Math.min(120, Math.max(30, Number(height) || 0))),
});
/**
 * The desktop tests begin with an empty profile and a clean backup folder
 * every time, so there these things only happen when a test asks for them.
 */
const wanted = (name: "welcome" | "weekly") =>
  !testing || (process.env.VESPER_ASKS || "").split(",").includes(name);
const settingsFile = join(home, "paths.json");
const pathSchema = z.string().regex(/^[a-zA-Z]:\\[^\r\n\x00]*$/);
let paths = { ...bundled };
try {
  const overrides = JSON.parse(readFileSync(settingsFile, "utf8"));
  for (const k of Object.keys(bundled) as (keyof Paths)[])
    if (overrides[k]) paths[k] = pathSchema.parse(overrides[k]);
} catch {}
const pool = new Pool(paths, join(home, "scores"));
const int = (max: number) => z.number().int().min(1).max(max);
const config = z.object({
  mode: z.enum(["sf", "lc", "hybrid"]),
  preset: z.enum(["Quick", "Balanced", "Deep", "Max"]),
  // Up to eight on any PC. The engine pool runs as many as there are
  // processors, so a request for more is never an error on a small one.
  threads: int(8),
  hash: int(512),
  rev: z.literal(2),
  pv: int(5),
  sensitivity: z.number().min(0).max(1),
  cuts: z
    .array(z.number().positive().lt(1))
    .length(4)
    .refine((a) => a.every((n, i) => !i || n > a[i - 1])),
  backend: z.enum(["cuda-fp16", "cuda", "cuda-auto"]),
});
const move = z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
const query = z.object({
  engine: z.enum(["sf", "lc"]),
  root: z.object({ fen: z.string().max(110), moves: z.array(move).max(1024) }),
  only: move.optional(),
  continuation: z.boolean().optional(),
  budget: int(4000000),
  pv: int(5),
});
let cancel: AbortController | undefined;
// A review nobody is watching. It gives way to the one on screen.
let quiet: AbortController | undefined;
if (!app.requestSingleInstanceLock()) app.quit();
else
  app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, respond) =>
      respond(false),
    );
    session.defaultSession.webRequest.onBeforeRequest(
      { urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] },
      (_, fn) => fn({ cancel: true }),
    );
    // The window itself stays offline. Lessons and puzzles use this session,
    // which lives in memory only, and the few addresses inside Online.
    const web = session.fromPartition("openings", { cache: false });
    web.setUserAgent("opening-trainer/1.0");
    const fake = testing && process.env.VESPER_OPENINGS;
    const online = new Online(
      (url, init) => web.fetch(url, init),
      fake
        ? {
            masters: fake + "/masters",
            books: fake + "/wiki",
            puzzles: fake + "/puzzles",
            next: fake + "/next",
            tables: fake + "/tablebase",
            chesscom: fake + "/chesscom",
            lichess: fake + "/lichess",
          }
        : {},
    );
    // The desktop tests work in a window that stays off the screen and never
    // takes the focus or makes a sound, so they can run while the PC is in use.
    const unseen = process.argv.includes("--vesper-test");
    const placeFile = join(home, "window.json");
    let saved = "";
    try {
      if (!unseen) saved = readFileSync(placeFile, "utf8");
    } catch {}
    const main = screen.getPrimaryDisplay(),
      { maximized, ...bounds } = placed(saved, [
        main.workArea,
        ...screen
          .getAllDisplays()
          .filter((d) => d.id !== main.id)
          .map((d) => d.workArea),
      ]);
    const win = new BrowserWindow({
      ...bounds,
      minWidth: least.width,
      minHeight: least.height,
      backgroundColor: "#ffffff",
      autoHideMenuBar: true,
      // The page draws the title bar. Windows puts its three buttons on it.
      titleBarStyle: "hidden",
      titleBarOverlay: bar(48, false),
      ...(unseen ? { show: false, x: -20000, y: -20000 } : {}),
      webPreferences: {
        preload: join(base, "dist/preload.cjs"),
        sandbox: true,
        nodeIntegration: false,
        contextIsolation: true,
        webSecurity: true,
        backgroundThrottling: !unseen,
      },
    });
    if (unseen) {
      win.showInactive();
      win.webContents.setAudioMuted(true);
    } else {
      // On a monitor with another scale the size only fits once it is there.
      if (bounds.x !== undefined) win.setBounds(bounds);
      if (maximized) win.maximize();
    }
    /** Remembers the size, the place and whether it fills the monitor. */
    const remember = () => {
      clearTimeout(moving);
      if (win.isDestroyed() || win.isMinimized()) return;
      try {
        writeFileSync(
          placeFile,
          JSON.stringify({
            ...win.getNormalBounds(),
            maximized: win.isMaximized(),
          }),
        );
      } catch {}
    };
    let moving: NodeJS.Timeout | undefined;
    const moved = () => {
      clearTimeout(moving);
      moving = setTimeout(remember, 500);
    };
    win.on("resize", moved);
    win.on("move", moved);
    win.on("close", remember);
    const front = () => {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    };
    const notices = new Notices({
      away: () => !win.isDestroyed() && !win.isFocused(),
      show: (title, body, click) => {
        // A test looks at the message instead of the person at the PC.
        if (testing) {
          Object.assign(globalThis, { notice: { title, body, click } });
          return { close: () => {} };
        }
        if (!Notification.isSupported()) return { close: () => {} };
        const note = new Notification({ title, body, silent: true });
        note.on("click", click);
        note.show();
        return note;
      },
      open: (id) => {
        if (!testing) front();
        win.webContents.send("openReview", id);
      },
    });
    win.on("focus", () => notices.seen());
    win.removeMenu();
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    function handle(name: string, fn: (...args: any[]) => unknown) {
      ipcMain.handle(name, (e, ...args) => {
        if (e.sender !== win.webContents || !isPage(index, e.senderFrame?.url))
          throw Error("Invalid caller");
        return fn(...args);
      });
    }
    const gpu = (await app.getGPUInfo("complete").catch(() => ({}))) as {
      gpuDevice?: { deviceString: string }[];
    };
    // A copy without an update folder asks the releases of its repository,
    // over HTTPS only, wherever GitHub sends it for the files.
    const far = session.fromPartition("updates", { cache: false });
    far.setUserAgent("app-updater/1.0", "en");
    far.webRequest.onBeforeRequest(({ url }, fn) =>
      fn({
        cancel: !url.startsWith(releaseHost ? releaseHost + "/" : "https:"),
      }),
    );
    const releases = updates.repository
      ? new Releases(updates, (url, init) => far.fetch(url, init), releaseHost)
      : undefined;
    let trouble = "";
    async function check(asked = false) {
      try {
        const pulled = updates.pull(version, asked),
          found = pulled
            ? { version: pulled }
            : await releases?.check(version, asked);
        if (found && !win.isDestroyed()) win.webContents.send("update", found);
        return found;
      } catch (e) {
        // The folder may be mid-copy, or there is no network. The app goes on
        // as it is and the next check tries again.
        if (String(e) !== trouble) log((trouble = String(e)));
        if (asked) throw Error("Could not look for updates. Try again later.");
      }
    }
    // Go back by itself if a new version never gets its window working.
    const trial = updates.onTrial(version)
      ? setTimeout(() => {
          updates.reject(version);
          app.relaunch();
          app.exit();
        }, 25000)
      : undefined;
    let soon: NodeJS.Timeout | undefined;
    handle("ready", () => {
      clearTimeout(trial);
      clearTimeout(soon);
      soon = setTimeout(check, releases ? 5000 : 1000);
      return updates.confirm(version);
    });
    handle("checkUpdate", () => check(true));
    handle("openRelease", () => {
      if (releases) return shell.openExternal(releases.page);
    });
    handle("restart", () => {
      app.relaunch();
      app.quit();
    });
    const watch = setInterval(check, releases ? 6 * 3600000 : 20000);
    win.on("closed", () => {
      clearInterval(watch);
      clearTimeout(trial);
      clearTimeout(moving);
    });
    handle("bar", (height: number, night: boolean) =>
      win.setTitleBarOverlay(bar(height, night)),
    );
    handle("env", () => ({
      version,
      updates: updates.connected,
      paths,
      home,
      welcome: wanted("welcome"),
      weekly: wanted("weekly"),
      threads: Math.min(8, cpus().length),
      gpu: [
        ...new Set(
          gpu.gpuDevice
            ?.map((d) => d.deviceString)
            .filter((d) => d && !d.includes("Basic Render")),
        ),
      ].join(", "),
      cpu: cpus()[0].model,
      networkOK: existsSync(paths.net),
    }));
    handle("book", (part) => volume(z.enum(volumes).parse(part)));
    handle("reviewReady", (id, game) =>
      notices.ready(
        z.string().min(1).max(100).parse(id),
        z.string().max(200).parse(game),
      ),
    );
    handle("choose", async (k, reset) => {
      const key = z.enum(["sf", "lc", "nn", "net", "tb"]).parse(k);
      if (cancel) throw Error("Pause review before changing paths.");
      if (z.boolean().parse(reset)) paths[key] = bundled[key];
      else {
        const exe = ["sf", "lc"].includes(key);
        const res = await dialog.showOpenDialog(win, {
          title: exe
            ? "Choose a trusted UCI engine. It will run on your PC."
            : "Choose local " + key,
          properties: [key === "tb" ? "openDirectory" : "openFile"],
          filters: exe
            ? [{ name: "UCI application", extensions: ["exe"] }]
            : [],
        });
        if (res.canceled) return paths;
        const file = pathSchema.parse(res.filePaths[0]);
        if (exe && !/\.exe$/i.test(file)) throw Error("Choose a Windows .exe");
        paths[key] = file;
      }
      writeFileSync(
        settingsFile,
        JSON.stringify(
          Object.fromEntries(
            Object.entries(paths).filter(
              ([k, v]) => v !== bundled[k as keyof Paths],
            ),
          ),
        ),
      );
      return paths;
    });
    handle("exportPgn", async (raw) => {
      const text = z.string().min(1).max(8000000).parse(raw);
      const choice = await dialog.showSaveDialog(win, {
        title: "Export PGN",
        defaultPath: "Vesper.pgn",
        filters: [{ name: "Chess PGN", extensions: ["pgn"] }],
      });
      if (choice.canceled || !choice.filePath) return false;
      if (!/\.pgn$/i.test(choice.filePath))
        throw Error("Choose a .pgn filename.");
      await import("node:fs/promises").then((fs) =>
        fs.writeFile(choice.filePath, text, "utf8"),
      );
      return true;
    });
    // Backups. The window packs and unpacks them. It never learns a path, and
    // a file is only written where the person has just said so.
    const safety = join(home, "backups"),
      filters = [{ name: "Vesper backup", extensions: ["vesper"] }],
      packed = z
        .instanceof(Uint8Array)
        .refine(
          (b) => b.length <= backups.LIMIT && b[0] === 0x1f && b[1] === 0x8b,
          "Not a backup",
        );
    // The window only gets a name for the place it may write to, once.
    const places = new Map<string, string>();
    handle("backupPlace", async () => {
      const choice = await dialog.showSaveDialog(win, {
        title: "Save a backup",
        defaultPath: "Vesper " + backups.dayOf(new Date()) + ".vesper",
        filters,
      });
      if (choice.canceled || !choice.filePath) return;
      if (!/\.vesper$/i.test(choice.filePath))
        throw Error("Choose a .vesper filename.");
      const place = randomUUID();
      places.set(place, choice.filePath);
      return place;
    });
    handle("backupWrite", async (place, bytes) => {
      const file = places.get(place);
      places.delete(place);
      if (!file) throw Error("Choose where to save the backup.");
      await backups.write(file, packed.parse(bytes));
      await weekly.follow(file);
    });
    // The one that is made every week. The window packs it when it is time.
    const weekly = new Weekly(safety, join(home, "weekly.json"));
    handle("weeklyDue", () => wanted("weekly") && weekly.due());
    handle("weeklyInfo", () => weekly.info());
    handle("weeklySave", (bytes) => weekly.save(packed.parse(bytes)));
    handle("backupOpen", async () => {
      const choice = await dialog.showOpenDialog(win, {
        title: "Restore a backup",
        properties: ["openFile"],
        filters,
      });
      if (!choice.canceled && choice.filePaths[0])
        return backups.load(choice.filePaths[0]);
    });
    handle("backupKeep", (bytes, undo) =>
      backups.keep(
        safety,
        packed.parse(bytes),
        new Date(),
        z.boolean().parse(undo),
      ),
    );
    handle("backupUsed", () => backups.used(safety));
    handle("backupKept", async () => (await backups.newest(safety))?.made);
    handle("backupLast", async () => {
      const copy = await backups.newest(safety);
      return copy && backups.load(copy.file);
    });
    handle("reload", () => {
      cancel?.abort();
      quiet?.abort();
      playing?.close();
      session.defaultSession.flushStorageData();
      win.webContents.reload();
    });
    handle("search", (q, c) =>
      pool.search(query.parse(q), config.parse(c), true),
    );
    handle("botMove", async (id, moves, time, fen) => {
      const from = z.string().max(110).optional().parse(fen);
      if (from !== undefined) position(from);
      return (await opponent()).think(
        z.string().max(16).parse(id),
        z.array(move).max(1024).parse(moves),
        undefined,
        z.number().int().min(40).max(1100).optional().parse(time),
        from,
      );
    });
    handle("openingMoves", (moves) =>
      online.moves(z.array(move).max(80).parse(moves)),
    );
    const san = z.string().regex(/^[a-hKQRBNOx1-8=+#-]{2,8}$/);
    handle("openingNotes", (sans) =>
      online.notes(z.array(san).max(80).parse(sans)),
    );
    handle("openPage", (page) =>
      shell.openExternal(
        linkTo(
          z.string().max(900).startsWith("Chess Opening Theory/").parse(page),
        ),
      ),
    );
    handle("puzzles", (level, theme) =>
      online.puzzles(
        z.number().int().min(300).max(3500).parse(level),
        z
          .string()
          .regex(/^[A-Za-z0-9]{0,30}$/)
          .parse(theme),
      ),
    );
    handle("tablebase", (fen) => {
      const text = z.string().max(100).parse(fen);
      if (position(text).board.occupied.size() > 7)
        throw Error("The tablebase knows up to seven pieces.");
      return online.tablebase(text);
    });
    // A connected account: only a user name leaves, and public games return.
    const site = z.enum(sites),
      user = z.string().regex(/^[A-Za-z0-9_-]{2,30}$/),
      time = z.number().int().min(0).max(1e14);
    handle("player", (s, name) =>
      online.player(site.parse(s), user.parse(name)),
    );
    handle("games", (s, name, range) =>
      online.games(
        site.parse(s),
        user.parse(name),
        z
          .object({
            since: time.optional(),
            until: time.optional(),
            max: int(100),
          })
          .parse(range),
      ),
    );
    handle("older", (s, name, at) =>
      online.older(site.parse(s), user.parse(name), time.parse(at)),
    );
    handle("botStop", () => playing?.close());
    win.webContents.on("render-process-gone", () => playing?.close());
    handle("cancel", () => cancel?.abort());
    handle("review", async (raw: string, settings: Config, request: number) => {
      const id = int(Number.MAX_SAFE_INTEGER).parse(request);
      const c = config.parse(settings),
        g = parseGames(z.string().max(4000000).parse(raw))[0];
      if ([...g.moves.mainline()].length > 1024)
        throw Error("Review at most 1,024 half-moves at a time.");
      cancel?.abort();
      quiet?.abort();
      const job = (cancel = new AbortController());
      try {
        return await review(
          g,
          theory(g, await known()),
          c,
          (q) => pool.search(q, c, false, job.signal),
          (row, stage, done) => {
            if (!job.signal.aborted && !win.isDestroyed())
              win.webContents.send("progress", id, row, stage, done);
          },
          (engine, id, work) =>
            pool.chain(engine, id, work, c, { signal: job.signal }),
        );
      } finally {
        job.abort();
        if (cancel === job) cancel = undefined;
      }
    });
    handle("reviewQuiet", async (raw: string, settings: Config) => {
      const c = config.parse(settings),
        g = parseGames(z.string().max(4000000).parse(raw))[0];
      if ([...g.moves.mainline()].length > 1024)
        throw Error("Review at most 1,024 half-moves at a time.");
      if (cancel) throw Error("Canceled");
      quiet?.abort();
      const job = (quiet = new AbortController());
      try {
        return await review(
          g,
          theory(g, await known()),
          c,
          (q) => pool.search(q, c, false, job.signal, true),
          () => {},
          (engine, id, work) =>
            pool.chain(engine, id, work, c, {
              signal: job.signal,
              gentle: true,
            }),
        );
      } finally {
        job.abort();
        if (quiet === job) quiet = undefined;
      }
    });
    handle("cancelQuiet", () => quiet?.abort());
    app.on("second-instance", () => {
      front();
    });
    // Unlike loadFile, this also finds a folder with a % in its name.
    await win.loadURL(pathToFileURL(index).href);
  });
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  cancel?.abort();
  quiet?.abort();
  playing?.close();
  pool.close();
});
