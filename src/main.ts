import { app, BrowserWindow, ipcMain, dialog, session, shell } from "electron";
import { join } from "node:path";
import { cpus } from "node:os";
import { pathToFileURL } from "node:url";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { z } from "zod";
import { Pool, pathsAt } from "./engine";
import { BotSession } from "./bot-engine";
import { parseGames, position } from "./game";
import { review } from "./review";
import { knownPositions, theory } from "./theory";
import { home, testing, updates } from "./home";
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
const data = (name: string) =>
  JSON.parse(readFileSync(join(base, "assets", name + ".json"), "utf8"));
const replies = data("replies"),
  opponent = new BotSession(bundled, data("players"), replies);
const book = Array.from("abcde", (k) =>
  readFileSync(join(base, "assets", k + ".tsv"), "utf8").trim(),
).join("\n");
let positions: Set<string> | undefined;
/** The opening book is worked out when the first review needs it. */
const known = () => (positions ??= knownPositions(book, data("theory")));
const settingsFile = join(home, "paths.json");
const pathSchema = z.string().regex(/^[a-zA-Z]:\\[^\r\n\x00]+$/);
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
    // takes the focus, so they can run while the PC is in use.
    const unseen = process.argv.includes("--vesper-test");
    const win = new BrowserWindow({
      width: 1410,
      height: 940,
      minWidth: 1060,
      minHeight: 720,
      backgroundColor: "#131819",
      autoHideMenuBar: true,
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
    if (unseen) win.showInactive();
    win.removeMenu();
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    function handle(name: string, fn: (...args: any[]) => unknown) {
      ipcMain.handle(name, (e, ...args) => {
        if (
          e.sender !== win.webContents ||
          e.senderFrame?.url !== pathToFileURL(index).href
        )
          throw Error("Invalid caller");
        return fn(...args);
      });
    }
    const gpu = (await app.getGPUInfo("complete").catch(() => ({}))) as {
      gpuDevice?: { deviceString: string }[];
    };
    function check() {
      try {
        const found = updates.pull(version);
        if (found && !win.isDestroyed()) win.webContents.send("update", found);
        return found;
      } catch (e) {
        // The folder may be mid-copy. The next check tries again.
        console.error(e);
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
    handle("ready", () => {
      clearTimeout(trial);
      setTimeout(check, 1000);
      return updates.confirm(version);
    });
    handle("checkUpdate", () => check());
    handle("restart", () => {
      app.relaunch();
      app.quit();
    });
    const watch = setInterval(check, 20000);
    win.on("closed", () => {
      clearInterval(watch);
      clearTimeout(trial);
    });
    handle("env", () => ({
      version,
      updates: updates.connected,
      paths,
      book,
      home,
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
    handle("search", (q, c) =>
      pool.search(query.parse(q), config.parse(c), true),
    );
    handle("botMove", (id, moves, time) =>
      opponent.think(
        z.string().max(16).parse(id),
        z.array(move).max(1024).parse(moves),
        undefined,
        z.number().int().min(40).max(1100).optional().parse(time),
      ),
    );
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
    handle("botStop", () => opponent.close());
    win.webContents.on("render-process-gone", () => opponent.close());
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
          theory(g, known()),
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
          theory(g, known()),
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
      win.restore();
      win.focus();
    });
    await win.loadFile(index);
  });
app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  cancel?.abort();
  quiet?.abort();
  opponent.close();
  pool.close();
});
