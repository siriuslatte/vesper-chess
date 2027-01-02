// Learns and practices one opening line in the real app, then starts a bot
// game from it and opens the trainer from a reviewed game. A small local
// server stands in for Lichess and Wikibooks, so the test needs no internet.
import { moment, painting, patience } from "./test-window.mjs";
import { _electron } from "playwright-core";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { walk } from "./line.mjs";
const packed = process.argv.includes("--packed");
const home = resolve(".tmp/trainer-qa");
rmSync(home, { recursive: true, force: true });
mkdirSync(home, { recursive: true });
const SECRET = "Zebras gallop over the center";
// The Advance Variation, carried on the way masters would.
const base = "e4 c6 d4 d5 e5".split(" "),
  full = "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4 Nxd4 Ne7 Nd2 Nbc6".split(
    " ",
  ),
  ucis = walk(full);
const asked = [];
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://local");
  asked.push({ url, agent: req.headers["user-agent"] });
  res.setHeader("content-type", "application/json");
  if (url.pathname === "/masters") {
    const n = url.searchParams.get("play").split(",").length;
    const row = (i, white) => ({
      uci: ucis[i],
      san: full[i],
      white,
      draws: 100,
      black: 100,
    });
    res.end(
      JSON.stringify({
        white: 800,
        draws: 100,
        black: 100,
        moves: full[n] ? [row(n, 800)] : [],
      }),
    );
  } else if (url.pathname === "/wiki")
    res.end(
      JSON.stringify({
        query: {
          pages: url.searchParams
            .get("titles")
            .split("|")
            .map((title) => ({
              title,
              revisions: [
                {
                  slots: {
                    main: {
                      content:
                        "{{Chess Opening Theory/Position|x}}\n== Title ==\n" +
                        SECRET +
                        ", and this [[sentence|line]] explains the '''move'''.\n* list",
                    },
                  },
                },
              ],
            })),
        },
      }),
    );
  else {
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
  // No puzzles are fetched ahead, so the requests here are the ones asked for.
  await page.locator(".stage.home").waitFor();
  await page.evaluate(() => localStorage.setItem("pc.stock", "off"));
  const button = (name) =>
      page.getByRole("button", { name, exact: true }).first(),
    /** Opens a room from the bar. */
    room = (name) => page.locator('header [title="' + name + '"]').click(),
    square = (s) => page.locator("[data-square=" + s + "]"),
    title = page.locator(".say h1"),
    go = page.locator(".acts .go"),
    later = page.locator(".strip .later"),
    families = page.locator(".families > button");
  const move = async (a, b) => {
    await square(a).click();
    await square(b).click();
  };
  const total = full.length;
  await room("Learn");
  const everything = page.locator(".courses > [data-tile=all]");
  await everything.click();
  await families.first().waitFor();
  // 13 courses, and the square with every opening.
  assert.equal(await page.locator(".courses > button").count(), 14);
  assert.ok((await families.count()) > 120);
  await button("Black").click();
  await families.filter({ hasText: /^Caro-Kann Defense/ }).click();
  await page.getByLabel("Find a variation").fill("advance");
  await page
    .locator(".variations .variation")
    .filter({ hasText: /^3\. e5\s*Main line/ })
    .click();
  await later.nth(total - base.length - 1).waitFor();
  assert.equal(await page.locator(".strip button").count(), total);
  assert.match(await page.locator(".say .words").innerText(), /Zebras|space/);
  assert.equal(await page.locator(".nexts button").count(), 1);
  const play = async (learn) => {
    for (let i = 1; i < total; i += 2) {
      // The other side has answered, and it is the student's turn.
      await page
        .locator('.lesson-progress[aria-valuenow="' + i + '"]')
        .waitFor();
      assert.equal(
        await title.innerText(),
        learn ? "Play " + full[i] : "Your move",
      );
      // The coach has his own words for the known moves, and further on adds
      // what Wikibooks says to what stands on the board.
      if (learn && i === 7)
        assert.match(
          await page.locator(".say").innerText(),
          /the bishop is outside and the chain is closed/,
        );
      if (learn && i === 11)
        assert.match(
          await page.locator(".say").innerText(),
          /Zebras.*this line explains the move\.\s*Wikibooks/s,
        );
      await move(ucis[i].slice(0, 2), ucis[i].slice(2, 4));
    }
    await page.locator(".finished").waitFor();
    // The game goes on after the last known move, and so does the coach.
    const plan = page
        .getByRole("group", { name: "Your plan from here", exact: true })
        .getByRole("button"),
      names = await plan.allInnerTexts();
    assert.ok(names.length >= 3, "Two things to do, and what they want");
    assert.match(names[0], /^Plan\s/);
    assert.match(names.at(-1), /^What they want$/);
    // He says more about the one that is chosen.
    const words = page.locator(".say .words"),
      first = await words.innerText();
    await plan.last().click();
    await plan.last().and(page.locator("[aria-current]")).waitFor();
    assert.notEqual(await words.innerText(), first);
  };
  assert.equal(await go.innerText(), "Learn");
  await go.click();
  const before = asked.length;
  await play(true);
  await button("Practice it").click();
  await title.getByText("Your move", { exact: true }).waitFor();
  // A poor move is explained and does not end the line.
  await move("g7", "g5");
  await page.locator(".verdict.wrong").waitFor();
  assert.match(await page.locator(".verdict").innerText(), /^Not g5/);
  await button("Restart").click();
  await page.locator(".verdict").waitFor({ state: "detached" });
  await play(false);
  assert.equal(await title.innerText(), "Perfect");
  assert.match(await page.locator(".say").innerText(), /tomorrow/i);
  assert.equal(asked.length, before, "A lesson asks for nothing twice");
  await page.screenshot({ path: ".tmp/trainer-done.png" });
  console.log("Learn, wrong move, practice and review schedule passed");
  // Requests hold opening moves and nothing about the student.
  for (const { url, agent } of asked) {
    assert.equal(agent, "opening-trainer/1.0");
    assert.ok(["/masters", "/wiki"].includes(url.pathname));
  }
  // Leaving drops the lesson. Only the moves and the schedule are kept.
  await button("Play a bot").click();
  await page.locator(".stage.match").waitFor();
  assert.ok((await page.locator(".scroller .turn").count()) >= total / 2);
  const kept = await page.evaluate(() => localStorage.getItem("openings"));
  assert.ok(kept.includes("Nbc6") && !kept.includes("Zebras"));
  assert.ok(!(await page.locator("body").innerText()).includes("Zebras"));
  for (const e of readdirSync(home, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    let text = "";
    try {
      text = readFileSync(join(e.parentPath, e.name), "latin1");
    } catch {
      continue; // Locked by the running app.
    }
    assert.ok(!text.includes("Zebras gallop"), "Lesson text left in " + e.name);
  }
  console.log("Nothing of the lesson stays on disk");
  // The bar leads out of the bot game. The example game is reviewed on its
  // first visit.
  await room("Games");
  await page.locator(".game[aria-current] .name").click();
  await page
    .locator(".tally")
    .getByText("Accuracy", { exact: true })
    .waitFor({ timeout: patience });
  // Without internet the lesson still works, with Stockfish filling in.
  server.closeAllConnections();
  await new Promise((ok) => server.close(ok));
  await page.getByTitle("Game details").click();
  await button("Train this opening").click();
  await page.locator(".stage.variation").waitFor();
  await page.getByText(/No connection/).waitFor({ timeout: patience });
  await button("All openings").click();
  await everything.click();
  await families.first().click();
  // The variations stand in groups, and a group is closed until it is clicked.
  const list = page.locator(".variations > button");
  await list.and(page.locator("[aria-expanded=false]")).first().click();
  await list.and(page.locator(".variation")).first().click();
  // One search for every move of the line.
  await page
    .getByText(/Stockfish picked the next moves/)
    .waitFor({ timeout: patience });
  assert.ok((await later.count()) >= 6);
  await go.click();
  await title.getByText(/^Play /).waitFor();
  console.log(
    "Bot game from a line, training from a review and offline passed",
  );
  assert.deepEqual(errors, []);
} catch (e) {
  const page = await app.firstWindow();
  await page.screenshot({ path: ".tmp/trainer-failed.png" });
  console.log(errors);
  console.log((await page.locator("body").innerText()).slice(0, 900));
  throw e;
} finally {
  await app.close();
  server.close();
}
