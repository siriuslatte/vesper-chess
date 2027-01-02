// Home, puzzles, mistakes from a reviewed game and endgames in the real app.
// A small local server stands in for the puzzle set, Lichess and the
// tablebase, so the test needs no internet.
import { moment, painting, patience } from "./test-window.mjs";
import { _electron } from "playwright-core";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const packed = process.argv.includes("--packed");
const home = resolve(".tmp/train-qa");
rmSync(home, { recursive: true, force: true });
mkdirSync(home, { recursive: true });
const tables = JSON.parse(
  readFileSync("tests/fixtures/tablebase.json", "utf8"),
);
// Real puzzles of the Lichess set, with the moves that solve them.
const set = [
  {
    PuzzleId: "eQzK4",
    FEN: "7k/6bp/4K3/4P3/8/p4r2/8/B1R5 b - - 1 56",
    Moves: "f3b3 c1c8 g7f8 c8f8",
    Rating: 1190,
    Themes: ["crushing", "endgame", "short"],
    wrong: "e6f7",
  },
  {
    PuzzleId: "i05U6",
    FEN: "2q5/kp4p1/p6p/P1b5/3n2P1/8/3BQP1P/R5K1 w - - 0 29",
    Moves: "e2c4 d4f3 g1g2 f3d2",
    Rating: 1210,
    Themes: ["crushing", "endgame", "fork", "short"],
    wrong: "h6h5",
  },
  {
    PuzzleId: "oPXsL",
    FEN: "2k4r/1pp2pp1/4pn2/8/6b1/4B1P1/PPP1BP2/3R2K1 w - - 1 22",
    Moves: "g1f1 h8h1 f1g2 h1d1 e2d1 g4d1",
    Rating: 1200,
    Themes: ["endgame", "advantage", "xRayAttack", "long"],
    wrong: "b7b6",
  },
];
const single = {
  game: {
    pgn: "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e6 Nxc6 bxc6 Qd2 Be7 O-O-O d5 exd5 cxd5 Bd3 O-O Bd4 Bd7 g4 Bb4 g5 Ne4 Bxe4 dxe4 Bxg7 Kxg7 Qxd7 Qxg5+ Kb1 Kh8",
  },
  puzzle: {
    id: "QqX3y",
    rating: 1483,
    solution: ["d7d4", "g5g7", "d4b4"],
    themes: ["middlegame", "short", "crushing", "fork"],
  },
};
const lines = {
  ...Object.fromEntries(set.map((p) => [p.PuzzleId, p.Moves.split(" ")])),
  QqX3y: ["g7h8", ...single.puzzle.solution],
};
const levels = {
  ...Object.fromEntries(set.map((p) => [p.PuzzleId, p.Rating])),
  QqX3y: single.puzzle.rating,
};
/** The rating after one of the first puzzles, solved (1) or failed (0). */
const after = (rating, id, solved) =>
  rating +
  Math.round(60 * (solved - 1 / (1 + 10 ** ((levels[id] - rating) / 400))));
/** How far a number has moved, as it is written beside it. */
const signed = (n) => (n < 0 ? "−" : "+") + Math.abs(n);
const asked = [];
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://local");
  asked.push({ url, agent: req.headers["user-agent"] });
  res.setHeader("content-type", "application/json");
  if (url.pathname === "/puzzles")
    res.end(
      JSON.stringify({
        num_rows_total: set.length,
        rows: set.map(({ wrong, ...row }) => ({ row })),
      }),
    );
  else if (url.pathname === "/next") res.end(JSON.stringify(single));
  else if (url.pathname === "/tablebase") {
    const found =
      tables.positions[url.searchParams.get("fen").replaceAll("_", " ")];
    if (!found) res.statusCode = 404;
    res.end(JSON.stringify(found || {}));
  } else {
    res.statusCode = 404;
    res.end("{}");
  }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const app = await _electron.launch({
  executablePath: resolve(
    packed
      ? "release/Vesper-Bots/Vesper.exe"
      : "node_modules/electron/dist/electron.exe",
  ),
  args: [...(packed ? [] : ["."]), "--vesper-test", ...painting],
  env: {
    ...process.env,
    LOCALAPPDATA: home,
    VESPER_OPENINGS: "http://127.0.0.1:" + server.address().port,
  },
});
const errors = [];
try {
  const page = await app.firstWindow();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.setDefaultTimeout(moment);
  const button = (name) =>
      page.getByRole("button", { name, exact: true }).first(),
    /** Opens a room from the bar. */
    room = (name) => page.locator('header [title="' + name + '"]').click(),
    square = (s) => page.locator("[data-square=" + s + "]"),
    group = (name) => page.getByRole("group", { name, exact: true }),
    flat = (text) => text.replace(/\s+/g, " ").trim(),
    /** What stands there, on one line. */
    read = async (what) => flat(await what.innerText()),
    /** A row of a list, by something it says, and all rows as they read. */
    row = (list, text) => group(list).locator(".entry", { hasText: text }),
    rows = async (list) =>
      (await group(list).locator(".entry").allInnerTexts()).map(flat),
    title = page.locator(".say h1"),
    says = (text) => page.locator(".say h1", { hasText: text }).waitFor(),
    told = page.locator(".told p"),
    verdict = page.locator(".verdict"),
    wrong = page.locator(".verdict.wrong"),
    go = page.locator(".acts .go"),
    exercise = page.locator("[data-task]"),
    /** Where the student is, beside an exercise. */
    standing = page.locator(".standing");
  const move = async (m) => {
    // The board takes a move once the piece is the student's to play.
    await page.locator("[data-square=" + m.slice(0, 2) + "].own").waitFor();
    await square(m.slice(0, 2)).click();
    await square(m.slice(2, 4)).click();
  };
  const task = () => exercise.getAttribute("data-task");
  const solve = async () => {
    const id = await task(),
      moves = lines[id];
    for (let i = 1; i < moves.length; i += 2) await move(moves[i]);
    await button("Next").waitFor();
    return id;
  };
  /** Days of this week with some training, on the page of the week. */
  const trained = (days) =>
    page
      .locator(".entry", {
        hasText: new RegExp("^" + days + " of 7\\s*Days trained$"),
      })
      .waitFor();
  // Home opens first, with a plan and nothing done yet.
  await row("Today", "Puzzles").waitFor();
  const plan = await rows("Today");
  assert.deepEqual(plan.slice(0, -1), [
    "Add your games Chess.com, Lichess",
    "10 Puzzles 1200",
    "1 Opening line Your first",
    "1 Endgame Queen and king",
  ]);
  assert.match(plan.at(-1), /^1 Game \S.* \d+$/);
  await page.screenshot({ path: ".tmp/train-home.png" });
  // No day of the week has any training, and four parts of the road lie ahead.
  await room("Progress");
  await button("Week").click();
  await trained(0);
  await button("Goal").click();
  const road = group("Road to candidate master").getByRole("button");
  await road.first().waitFor();
  assert.equal(await road.count(), 4);
  // One puzzle solved on Home, where it counts at once.
  await room("Home");
  await row("Today", "Puzzles").click();
  await exercise.waitFor();
  const first = await solve();
  assert.match(
    await title.innerText(),
    /^(Solved!|Exactly!|Well spotted!|That’s it!)$/,
  );
  const up = after(1200, first, 1);
  assert.ok(up > 1200, "A solved puzzle raises the rating");
  assert.equal(await read(row("Today", "Puzzles")), "9 Puzzles " + up);
  await page.keyboard.press("Enter");
  await page.waitForFunction((old) => {
    const next = document.querySelector("[data-task]")?.dataset.task;
    return next && next !== old;
  }, first);
  // One failed in the room of the puzzles.
  await room("Puzzles");
  await page.locator(".stage:not(.home) [data-task]").waitFor();
  const second = await task();
  assert.notEqual(second, first);
  assert.equal(
    await read(standing),
    up + " Rating " + signed(up - 1200) + " today",
  );
  await move(set.find((p) => p.PuzzleId === second).wrong);
  await wrong.waitFor();
  assert.match(await verdict.innerText(), /^Not /);
  assert.equal(
    await page
      .getByRole("img", { name: "0 of 1 right", exact: true })
      .locator('[data-mark="wrong"]')
      .count(),
    1,
  );
  // A hint asks first, then marks what it asked about.
  const marked = page.locator('[data-square][style*="213, 82, 76"]');
  await button("Hint").click();
  assert.match(await page.locator(".told p:not(.verdict)").innerText(), /\?$/);
  assert.equal(await marked.count(), 0);
  await button("Show me").click();
  await marked.first().waitFor();
  await button("Solution").click();
  await button("Next").waitFor();
  const down = after(up, second, 0);
  assert.ok(down < up, "A failed puzzle lowers it");
  assert.equal(await read(standing), down + " Rating " + signed(down - up));
  assert.match(await title.innerText(), /how it goes/);
  await page.screenshot({ path: ".tmp/train-puzzle.png" });
  // The coach goes through it, one move at a time.
  await button("Explain").click();
  for (let i = 0; i < lines[second].length; i++) {
    assert.ok((await told.innerText()).length > 5);
    await button("Next step").click();
  }
  await button("Next puzzle").click();
  const third = set
    .map((p) => p.PuzzleId)
    .find((id) => id !== first && id !== second);
  await page.locator("[data-task=" + third + "]").waitFor();
  // The next one stands beside the rating, the day and the other ways to train.
  assert.equal(
    await read(standing),
    down + " Rating " + signed(down - 1200) + " today",
  );
  const mine = row("Ways to train", "Your mistakes");
  assert.equal(await read(mine), "Your mistakes Review a game first");
  assert.equal(
    await read(row("Ways to train", "Try again")),
    "Try again Nothing due right now",
  );
  await standing.click();
  assert.equal(
    await read(row("Your puzzles", "Solved today")),
    "1 Solved today 1 missed",
  );
  await standing.click();
  console.log("Home, a solved puzzle, a failed one and the rating passed");
  // A rare theme comes from Lichess itself.
  await row("Ways to train", "By theme").click();
  await row("Themes", "Smothered mate").click();
  assert.equal(await go.innerText(), "Smothered mate");
  await go.click();
  await page.locator("[data-task=QqX3y]").waitFor();
  await says("White to move");
  await solve();
  const level = after(down, "QqX3y", 1);
  assert.equal(await read(standing), level + " Rating " + signed(level - down));
  const themed = asked.filter((a) => a.url.pathname === "/next");
  assert.ok(themed.length);
  assert.equal(themed[0].url.searchParams.get("angle"), "smotheredMate");
  // A blunder from a reviewed game comes back as an exercise.
  await room("Games");
  await button("Add games").click();
  await page
    .getByLabel("PGN")
    .fill('[White "Arden"]\n[Black "Blake"]\n\n1. f3 e5 2. g4 Qh4# 0-1');
  await button("Add").click();
  await page
    .locator(".tally")
    .getByText("Accuracy", { exact: true })
    .waitFor({ timeout: patience });
  await page
    .getByRole("progressbar", { name: "Review" })
    .waitFor({ state: "detached", timeout: patience });
  await room("Puzzles");
  await exercise.waitFor();
  assert.equal(await read(mine), "Your mistakes 1 left");
  await mine.click();
  await page.locator('[data-task$=":2"]').waitFor();
  assert.match(await told.innerText(), /^You played 2\. g4\./);
  await move("g2g4");
  await wrong.waitFor();
  assert.match(
    await verdict.innerText(),
    /^That is what you played in the game\. /,
  );
  await button("Solution").click();
  await button("Next").waitFor();
  assert.equal(await page.locator(".story h3").innerText(), "In the game: g4");
  assert.match(
    await read(standing),
    /^Arden – Blake Comes back (later today|tomorrow)$/,
  );
  await page.screenshot({ path: ".tmp/train-mistake.png" });
  await button("Open game").click();
  await says(/^g4 /);
  assert.equal(await page.getByText("Find a stronger move").count(), 0);
  console.log("A theme from Lichess and a mistake from a reviewed game passed");
  // An endgame against the tablebase: one slip, then the whole win.
  await room("Learn");
  await button("Endgames").click();
  // A second click on the kind lists all of them.
  await group("Kind").locator('[aria-pressed="true"]').click();
  await page.locator(".endgames .scroller h3").first().waitFor();
  const total = await page.locator("[data-lesson]").count();
  assert.ok(total >= 45);
  const card = page.locator("[data-lesson=square]"),
    learned = page.getByTitle("Lessons played without a mistake"),
    lesson = page.getByText("The square, First steps", { exact: true });
  const play = async () => {
    for (const m of tables.line.filter((_, i) => i % 2 === 0)) {
      await move(m);
      if (m.length > 4) await page.locator(".promotion button").first().click();
    }
    await says("That’s won");
  };
  // The first click puts a lesson on the board.
  await card.click();
  await says("The square");
  await go.click();
  await lesson.waitFor();
  await move("b1c2");
  await wrong.waitFor();
  assert.match(
    await verdict.innerText(),
    /^Kc2 lets the win slip\. The answer is Kc4, and it is a draw\./,
  );
  await move(tables.line[0]);
  await page.locator(".verdict.right").waitFor();
  assert.match(await verdict.innerText(), /h4 is the only move/);
  await page.screenshot({ path: ".tmp/train-endgame.png" });
  await button("Restart").click();
  await verdict.waitFor({ state: "detached" });
  await move("b1c2");
  await wrong.waitFor();
  await play();
  assert.equal(
    await page.locator(".say p").innerText(),
    "1 slip on the way. It comes back tomorrow.",
  );
  await page.getByTitle("All endgames").click();
  assert.equal(await learned.innerText(), "0 of " + total + " learned");
  assert.match(await card.getAttribute("aria-label"), /, Try again$/);
  // It is still on the board, so one click opens it.
  await card.click();
  await lesson.waitFor();
  await play();
  assert.equal(
    await page.locator(".say p").innerText(),
    "Without a single slip. It comes back tomorrow.",
  );
  await page.getByTitle("All endgames").click();
  assert.equal(await learned.innerText(), "1 of " + total + " learned");
  assert.match(await card.getAttribute("aria-label"), /, Learned$/);
  console.log("An endgame with a slip, then played clean, passed");
  // Home asks which of the two players is the student.
  await room("Home");
  await says("Which one is you?");
  assert.deepEqual(await rows("Your name in imported games"), [
    "Arden 1 game",
    "Blake 1 game",
  ]);
  await row("Your name in imported games", "Arden").click();
  assert.equal(await page.evaluate(() => localStorage.getItem("me")), "Arden");
  // It has counted all of it. What is done has no number in front.
  await row("Today", "Puzzles").waitFor();
  assert.deepEqual(await rows("Today"), [
    "Mistakes 1",
    "7 Puzzles " + level,
    "1 Opening line Your first",
    "Endgames 2",
    "Games 1",
  ]);
  assert.equal(
    await row("Today", "Puzzles").getAttribute("aria-current"),
    "true",
  );
  await exercise.waitFor();
  await page.screenshot({ path: ".tmp/train-home-done.png" });
  // So has the week, where the game is one that Arden lost.
  await room("Progress");
  await button("Week").click();
  await trained(1);
  assert.equal(
    await page
      .locator("[data-day]", { hasText: "Today" })
      .getByRole("button")
      .first()
      .getAttribute("title"),
    "3 puzzles, 1 own mistake, 2 endgames, 1 review",
  );
  await button("Lost against Blake").waitFor();
  await page.locator(".entry", { hasText: /^1\s*Game\s*1 lost$/ }).waitFor();
  // Requests hold a level, a theme or a lesson position, nothing about the student.
  for (const { url, agent } of asked) {
    assert.equal(agent, "opening-trainer/1.0");
    assert.ok(
      ["/puzzles", "/next", "/tablebase"].includes(url.pathname),
      url.pathname,
    );
    assert.doesNotMatch(url.search, /Arden|Blake/);
  }
  const where = asked.find((a) => a.url.pathname === "/puzzles").url
    .searchParams;
  assert.match(where.get("where"), /^"Rating">=1140 AND "Rating"<1260 AND /);
  assert.deepEqual([...where.keys()].sort(), [
    "config",
    "dataset",
    "length",
    "split",
    "where",
  ]);
  console.log("Home counted the work, and nothing personal was sent");
  // Without the internet: the puzzle kept on this PC, and no solved one again.
  // Endgames go on with Stockfish.
  server.closeAllConnections();
  await new Promise((ok) => server.close(ok));
  await room("Puzzles");
  await exercise.waitFor();
  const last = await solve();
  assert.ok(![first, second].includes(last), last + " came twice");
  await page.keyboard.press("Enter");
  await says("No puzzles came through");
  await button("Load again").waitFor();
  await room("Learn");
  await says("Queen and king");
  await go.click();
  await page.getByText("No connection. Stockfish judges the moves.").waitFor();
  await move("a1a6");
  await group("Moves")
    .filter({ hasText: /Qa6\s*K[a-h][1-8]/ })
    .waitFor();
  assert.equal(await wrong.count(), 0);
  console.log("Offline puzzles and an endgame judged by Stockfish passed");
  assert.deepEqual(errors, []);
} catch (e) {
  const page = await app.firstWindow();
  await page.screenshot({ path: ".tmp/train-failed.png" });
  console.log(errors);
  console.log((await page.locator("body").innerText()).slice(0, 1200));
  throw e;
} finally {
  await app.close();
  server.close();
}
