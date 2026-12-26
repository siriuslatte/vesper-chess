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
    page.getByRole("button", { name, exact: true }).first();
  const square = (s) => page.locator("[data-square=" + s + "]");
  const move = async (m) => {
    // The board takes a move once the piece is the student's to play.
    await page.locator("[data-square=" + m.slice(0, 2) + "].own").waitFor();
    await square(m.slice(0, 2)).click();
    await square(m.slice(2, 4)).click();
  };
  const task = () => page.locator(".lesson").getAttribute("data-task");
  const solve = async () => {
    const id = await task(),
      moves = lines[id];
    for (let i = 1; i < moves.length; i += 2) await move(moves[i]);
    await page.locator(".outcome").waitFor();
    return id;
  };
  const rating = async () =>
    Number(
      (await page.locator(".outcome b").first().innerText()).match(/\d+/)[0],
    );
  // Home opens first, with a plan and nothing done yet.
  await page.locator(".home .step").first().waitFor();
  assert.equal(await page.locator(".home .step").count(), 4);
  // A greeting by the time of day, and nothing under it.
  assert.match(
    await page.locator(".hello h1").innerText(),
    /^(Good (morning|afternoon|evening)|Still up\?)$/,
  );
  assert.equal(await page.locator(".hello p").count(), 0);
  assert.match(await page.locator(".streak").innerText(), /^0\s/);
  assert.equal(await page.locator(".road .mark").count(), 4);
  await page.screenshot({ path: ".tmp/train-home.png" });
  await page.locator(".step").filter({ hasText: "Solve 10 puzzles" }).click();
  // One puzzle solved, one failed.
  await page.locator(".lesson[data-task]").waitFor();
  const first = await solve();
  assert.match(
    await page.locator(".say h3").innerText(),
    /Solved!|Exactly!|Well spotted!|That’s it!/,
  );
  const up = await rating();
  assert.ok(up > 1200, "A solved puzzle raises the rating");
  assert.equal(await page.locator(".outcome em.up").count(), 1);
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    (old) => document.querySelector(".lesson")?.dataset.task !== old,
    first,
  );
  const second = await task();
  assert.notEqual(second, first);
  await move(set.find((p) => p.PuzzleId === second).wrong);
  await page.locator(".verdict.wrong").waitFor();
  assert.match(await page.locator(".verdict").innerText(), /^Not /);
  assert.equal(await page.locator(".dots .lost").count(), 1);
  // A hint asks first, then marks what it asked about.
  await button("Hint").click();
  assert.match(await page.locator(".say p").innerText(), /\?$/);
  await button("Show me").click();
  await button("Solution").click();
  await page.locator(".outcome").waitFor();
  const down = await rating();
  assert.ok(down < up, "A failed puzzle lowers it");
  assert.match(await page.locator(".say h3").innerText(), /how it goes/);
  await page.screenshot({ path: ".tmp/train-puzzle.png" });
  // The coach goes through it, one move at a time.
  await button("Explain").click();
  for (let i = 0; i < lines[second].length; i++) {
    assert.ok((await page.locator(".say p").innerText()).length > 5);
    await button("Next step").click();
  }
  await button("Next puzzle").waitFor();
  await button("Back to the puzzles").click();
  assert.equal(Number(await page.locator(".level b").innerText()), down);
  const cards = await page.locator(".modes").first().innerText();
  assert.match(cards, /1 solved today/);
  assert.match(cards, /Nothing due right now/);
  assert.match(cards, /Review a game to fill this/);
  console.log("Home, a solved puzzle, a failed one and the rating passed");
  // A rare theme comes from Lichess itself.
  await page
    .locator(".theme-grid button")
    .filter({ hasText: "Smothered mate" })
    .click();
  await page.locator(".lesson[data-task=QqX3y]").waitFor();
  assert.match(await page.locator(".say").innerText(), /White to move/);
  await solve();
  const themed = asked.filter((a) => a.url.pathname === "/next");
  assert.ok(themed.length);
  assert.equal(themed[0].url.searchParams.get("angle"), "smotheredMate");
  // A blunder from a reviewed game comes back as an exercise.
  await button("Import PGN").click();
  await page
    .locator("textarea")
    .fill('[White "Arden"]\n[Black "Blake"]\n\n1. f3 e5 2. g4 Qh4# 0-1');
  await button("Import game").click();
  await button("Review again").waitFor({ timeout: patience });
  await button("Puzzles").click();
  const mine = page.locator(".mode").filter({ hasText: "Your mistakes" });
  assert.match(await mine.innerText(), /1 position from your games/);
  await mine.click();
  await page.locator('.lesson[data-task$=":2"]').waitFor();
  assert.match(
    await page.locator(".say").innerText(),
    /You played g4 on move 2/,
  );
  await move("g2g4");
  await page.locator(".verdict.wrong").waitFor();
  assert.match(
    await page.locator(".verdict").innerText(),
    /^That is what you played in the game\. /,
  );
  await button("Solution").click();
  await page.locator(".said").waitFor();
  assert.match(await page.locator(".said h3").innerText(), /In the game: g4/);
  assert.match(await page.locator(".outcome").innerText(), /Comes back/);
  await page.screenshot({ path: ".tmp/train-mistake.png" });
  await button("Open game").click();
  await page.locator(".bubble h2").getByText(/^g4 /).waitFor();
  assert.equal(await page.getByText("Find a stronger move").count(), 0);
  console.log("A theme from Lichess and a mistake from a reviewed game passed");
  // An endgame against the tablebase: one slip, then the whole win.
  await button("Endgames").click();
  const total = await page.locator(".endgame-grid button").count();
  assert.ok(total >= 45);
  const card = page
    .locator(".endgame-grid button")
    .filter({ hasText: "The square" });
  const play = async () => {
    for (const m of tables.line.filter((_, i) => i % 2 === 0)) {
      await move(m);
      if (m.length > 4) await page.locator(".promotion button").first().click();
    }
    await page.locator(".say h3").getByText("That’s won").waitFor();
  };
  await card.click();
  await move("b1c2");
  await page.locator(".verdict.wrong").waitFor();
  assert.match(
    await page.locator(".verdict").innerText(),
    /^Kc2 lets the win slip\. The answer is Kc4, and it is a draw\./,
  );
  await move(tables.line[0]);
  await page.locator(".verdict.right").waitFor();
  assert.match(
    await page.locator(".verdict").innerText(),
    /h4 is the only move/,
  );
  await page.screenshot({ path: ".tmp/train-endgame.png" });
  await button("Restart").click();
  await page.locator(".verdict").waitFor({ state: "detached" });
  await move("b1c2");
  await page.locator(".verdict.wrong").waitFor();
  await play();
  assert.match(await page.locator(".say p").innerText(), /1 slip on the way/);
  await button("All endgames").click();
  const learned = (n) => new RegExp("\\b" + n + " / " + total + "$");
  assert.match(await page.locator(".level").innerText(), learned(0));
  assert.match(await card.innerText(), /Try again/);
  await card.click();
  await play();
  assert.match(
    await page.locator(".say p").innerText(),
    /Without a single slip/,
  );
  await button("All endgames").click();
  assert.match(await page.locator(".level").innerText(), learned(1));
  assert.match(await card.innerText(), /Learned/);
  console.log("An endgame with a slip, then played clean, passed");
  // Home has counted all of it.
  await button("Home").click();
  const plan = await page.locator(".plan").innerText();
  assert.match(plan, /3\/10/);
  assert.match(plan, /Fix 1 mistake from your games\s*Done/);
  assert.match(plan, /Endgame: [^\n]+\s*Done/);
  assert.match(await page.locator(".streak").innerText(), /^1\s/);
  assert.match(
    await page.locator(".week").innerText(),
    /4 puzzles · 2 endgames · 1 game/,
  );
  assert.match(await page.locator(".resume").innerText(), /Arden – Blake/);
  await page.getByLabel("Your name in imported games").selectOption("Arden");
  assert.equal(await page.evaluate(() => localStorage.getItem("me")), "Arden");
  await page.screenshot({ path: ".tmp/train-home-done.png" });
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
  await button("Puzzles").click();
  await page.locator(".mode.lead").click();
  await page.locator(".lesson[data-task]").waitFor();
  const last = await solve();
  assert.ok(![first, second].includes(last), last + " came twice");
  await page.keyboard.press("Enter");
  await page.getByText("No puzzles came through").waitFor();
  await button("Back").click();
  await button("Endgames").click();
  await page
    .locator(".endgame-grid button")
    .filter({ hasText: "Queen and king" })
    .click();
  await page.getByText(/Stockfish is judging the moves/).waitFor();
  await move("a1a6");
  await page.locator(".solve .strip span").nth(1).waitFor();
  assert.equal(await page.locator(".verdict.wrong").count(), 0);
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
