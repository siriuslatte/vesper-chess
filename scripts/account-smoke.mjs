// Connects a Chess.com and a Lichess account in the real app and lets their
// games come in. A small local server stands in for both sites, so the test
// needs no internet and no real account.
import { misfits, moment, painting, patience } from "./test-window.mjs";
import { _electron } from "playwright-core";
import { createServer } from "node:http";
import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
// VESPER_EXE tests another packaged copy, such as the one that is given away.
const other = process.env.VESPER_EXE;
const packed = process.argv.includes("--packed") || !!other;
const home = resolve(".tmp/account-qa");
rmSync(home, { recursive: true, force: true });
mkdirSync(home, { recursive: true });
const moves =
  "1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:03:00]} 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 1/2-1/2";
const pgn = (white, black, id, date) =>
  `[Event "Live Chess"]\n[Site "Chess.com"]\n[Date "${date}"]\n[White "${white}"]\n[Black "${black}"]\n[Result "1/2-1/2"]\n[WhiteElo "1510"]\n[BlackElo "1490"]\n[TimeControl "180"]\n[Link "https://www.chess.com/game/live/${id}"]\n\n${moves}`;
const at = (text) => Date.parse(text) / 1000;
// One game a month, so asking for older games has something to find.
const game = (id, end, white, black, extra = {}) => ({
  uuid: id,
  url: "https://www.chess.com/game/live/" + id,
  pgn: pgn(white, black, id, end.slice(0, 10).replaceAll("-", ".")),
  end_time: at(end),
  time_class: "blitz",
  rules: "chess",
  white: { username: white, rating: 1510 },
  black: { username: black, rating: 1490 },
  ...extra,
});
const months = {
  "2026/07": [game("g-jul", "2026-07-09T10:00:00Z", "Arden", "Old")],
  "2026/08": [game("g-aug", "2026-08-09T10:00:00Z", "Foe", "Arden")],
  "2026/09": [game("g-sep", "2026-09-09T10:00:00Z", "Arden", "Foe")],
  "2026/10": [game("g-oct", "2026-10-09T10:00:00Z", "Foe", "Arden")],
  "2026/11": [
    game("g-nov", "2026-11-09T10:00:00Z", "Arden", "Foe"),
    // No moves at all: such records are left out.
    { ...game("g-bad", "2026-11-10T10:00:00Z", "Arden", "Foe"), pgn: "x" },
  ],
  "2026/12": [
    game("g-fast", "2026-12-18T10:00:00Z", "Arden", "Quick", {
      time_class: "bullet",
    }),
    game("g-960", "2026-12-19T10:00:00Z", "Arden", "Odd", {
      rules: "chess960",
    }),
    // Reviewed on the site, so it comes with the site's own accuracy.
    game("g-new", "2026-12-20T10:00:00Z", "Blitzer", "Arden", {
      accuracies: { white: 81.5, black: 64.2 },
    }),
  ],
};
const lichess = [
  {
    id: "LiGame02",
    end: "2026-12-20T12:00:00Z",
    white: "Guest",
    black: "Blake_L",
  },
  {
    id: "LiGame01",
    end: "2026-12-19T12:00:00Z",
    white: "Blake_L",
    black: "Guest",
  },
].map((g) => ({
  id: g.id,
  variant: "standard",
  speed: "rapid",
  lastMoveAt: Date.parse(g.end),
  players: {
    white: { user: { name: g.white } },
    black: { user: { name: g.black } },
  },
  pgn: pgn(g.white, g.black, g.id, "2026.12.20").replace(
    /\[Link[^\n]*/,
    '[GameId "' + g.id + '"]',
  ),
}));
const asked = [];
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://local");
  asked.push({
    url,
    agent: req.headers["user-agent"],
    accept: req.headers.accept,
  });
  res.setHeader("content-type", "application/json");
  const path = url.pathname,
    miss = () => {
      res.statusCode = 404;
      res.end('{"message":"not found"}');
    };
  let m;
  if ((m = path.match(/^\/chesscom\/player\/([^/]+)$/)))
    m[1].toLowerCase() === "arden"
      ? res.end(
          JSON.stringify({
            username: "arden",
            url: "https://www.chess.com/member/Arden",
          }),
        )
      : miss();
  else if (path === "/chesscom/player/Arden/games/archives")
    res.end(
      JSON.stringify({
        archives: Object.keys(months).map(
          (k) => "https://api.chess.com/pub/player/arden/games/" + k,
        ),
      }),
    );
  else if (
    (m = path.match(/^\/chesscom\/player\/Arden\/games\/(\d{4}\/\d\d)$/))
  )
    res.end(JSON.stringify({ games: months[m[1]] || [] }));
  else if ((m = path.match(/^\/lichess\/user\/([^/]+)$/)))
    m[1].toLowerCase() === "blake_l"
      ? res.end(JSON.stringify({ id: "blake_l", username: "Blake_L" }))
      : miss();
  else if (path === "/lichess/games/user/Blake_L") {
    const since = Number(url.searchParams.get("since") || 0);
    res.end(
      lichess
        .filter((g) => g.lastMoveAt >= since)
        .map((g) => JSON.stringify(g))
        .join("\n") + "\n",
    );
  } else miss();
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const app = await _electron.launch({
  executablePath: resolve(
    other ||
      (packed
        ? "release/Vesper-Bots/Vesper.exe"
        : "node_modules/electron/dist/electron.exe"),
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
    toast = (text) => page.locator(".toast").getByText(text).waitFor(),
    room = (title) => page.locator(`header [title="${title}"]`).click(),
    title = page.locator(".say h1"),
    go = page.locator(".acts .go"),
    flat = (text) => text.replace(/\s+/g, " ").trim(),
    text = async (at) => flat(await at.innerText());
  const filter = (name, value) =>
    page.getByLabel(name, { exact: true }).selectOption(value);
  const shown = () => page.locator(".game").count();
  /** How many games the library holds outside the archive. */
  const games = async () => {
    await room("Games");
    await filter("Show", "all");
    const n = Number(await page.locator(".band .lead").innerText());
    assert.equal(await shown(), n);
    return n;
  };
  /** Reviews that finished in the background and wait to be looked at. */
  const ready = (n) =>
    page.waitForFunction(
      (want) => (document.querySelector("nav i")?.textContent || "0") === want,
      String(n),
      { timeout: patience },
    );
  const box = page.getByRole("dialog", { name: "Accounts" }),
    account = box.locator(".account");
  // Home asks for games as long as there are none.
  const first = page.locator('[aria-label="Today"] .entry');
  await first.filter({ hasText: "Add your games" }).click();
  await page
    .getByRole("dialog", { name: "Add games" })
    .getByRole("button", { name: "Accounts" })
    .click();
  // Both sites to choose from, and hardly any text to read first.
  await box.locator(".connect").waitFor();
  assert.match(await text(box), /Chess\.com Lichess Connect$/);
  assert.equal(await account.count(), 0);
  assert.ok((await text(box.locator(".say .words"))).length < 80);
  await page.screenshot({ path: ".tmp/account-first.png" });
  // A name nobody has is refused, and nothing is kept.
  const name = box.getByLabel("User name"),
    connect = box.getByRole("button", { name: "Connect", exact: true });
  await name.fill("nobody-here");
  await connect.click();
  await box
    .getByRole("alert")
    .getByText("There is no Chess.com player with that name")
    .waitFor();
  await name.fill("two words");
  await connect.click();
  await box.getByRole("alert").getByText("Type the user name only").waitFor();
  assert.equal(
    await page.evaluate(() => localStorage.getItem("accounts")),
    null,
  );
  // The real one brings its latest games, newest month first.
  await name.fill("arden");
  await connect.click();
  await toast("5 new games imported");
  assert.match(
    await text(account.locator(".account-head")),
    /Arden Chess\.com Checked/,
  );
  await button("Close").click();
  // They review themselves. The bar counts the ones that are ready.
  await ready(5);
  await room("Home");
  assert.equal(await first.filter({ hasText: "Add your games" }).count(), 0);
  const news = first.filter({ hasText: "New reviews" });
  assert.equal(await text(news.locator(".lead")), "5");
  await news.click();
  await button("See all").waitFor();
  await page.screenshot({ path: ".tmp/account-home.png" });
  // The newest one opens ready, on the owner's side.
  await go.getByText("Open review").click();
  const tally = page.locator(".tally");
  await tally.waitFor();
  assert.match(await text(tally), /You Blitzer/);
  // The owner comes first, and had the black pieces.
  assert.match(await text(tally), /On Chess\.com 64\.2 81\.5/);
  assert.equal(
    await page
      .locator(".board [data-square]")
      .first()
      .getAttribute("data-square"),
    "h1",
  );
  await page.screenshot({ path: ".tmp/account-review.png" });
  await tally.getByTitle("Game details").click();
  const details = page.getByRole("dialog", { name: "Game details" });
  await details.getByText("Review again").waitFor();
  await page.keyboard.press("Escape");
  await details.waitFor({ state: "detached" });
  // Under Analysis the bar never drops back to the middle between two moves:
  // it keeps a value while the engine looks at the new position.
  await button("Analysis").click();
  await page.locator(".say .words").getByText("Ruy Lopez").waitFor();
  const lines = page.getByRole("group", { name: "Engine lines" });
  await lines.locator("button").first().waitFor();
  for (const step of ["Previous move", "Previous move", "Next move"]) {
    await page.getByTitle(step, { exact: true }).click();
    const seen = await page.evaluate(async () => {
      const out = [];
      for (let t = performance.now(); performance.now() - t < 1200;) {
        out.push(document.querySelector(".meter").getAttribute("aria-label"));
        await new Promise((ok) => setTimeout(ok, 25));
      }
      return out;
    });
    assert.ok(
      seen.length > 20 && seen.every((x) => /^Evaluation \S/.test(x)),
      step + ": " + seen,
    );
  }
  await button("Coach").click();
  assert.deepEqual(await page.locator(".names b").allInnerTexts(), [
    "Blitzer",
    "You",
  ]);
  // The next unseen one is a click away.
  await ready(4);
  await button("Summary").click();
  await page.getByRole("button", { name: "Next new (4)" }).click();
  await ready(3);
  console.log(
    "Wrong names, a first import and reviews in the background passed",
  );
  // The library: new reviews, filters, the archive and deleting.
  assert.equal(await games(), 6, "Five games and the example");
  assert.match(
    await text(page.locator(".entry").filter({ hasText: "Mark all as seen" })),
    /^3 new reviews/,
  );
  await filter("Show", "new");
  assert.equal(await shown(), 3);
  await page.screenshot({ path: ".tmp/account-new.png" });
  await button("Mark all as seen").click();
  await title.getByText("No new reviews").waitFor();
  assert.equal(await games(), 6);
  // The filters one needs less stand behind "More" in a small window.
  if (await button("More").isVisible()) await button("More").click();
  await filter("Source", "chess.com");
  assert.equal(await shown(), 5);
  await filter("Side", "black");
  assert.equal(await shown(), 2);
  await filter("Time", "bullet");
  await title.getByText("No games match").waitFor();
  await go.getByText("Clear the filters").click();
  assert.equal(await shown(), 6);
  await filter("Result", "drawn");
  assert.equal(await shown(), 5);
  await filter("Result", "any");
  await filter("Review", "reviewed");
  assert.equal(await shown(), 5);
  await filter("Review", "any");
  await filter("Order", "oldest");
  const oldest = page.locator(".game").first();
  assert.match(await text(oldest), /^Foe .*Sep 9/);
  await page.screenshot({ path: ".tmp/account-library.png" });
  // Put one away and bring it back.
  await button("Archive").click();
  assert.equal(await shown(), 5);
  await filter("Show", "archive");
  assert.equal(await shown(), 1);
  await page.locator(".acts").getByText("Put back").click();
  await title.getByText("The archive is empty").waitFor();
  await filter("Show", "all");
  await filter("Order", "oldest");
  // Delete two for good. They do not come back with the next check.
  for (const n of [0, 1])
    await page
      .locator(".game")
      .nth(n)
      .getByRole("button", { name: "Select", exact: true })
      .click();
  const chosen = page.locator(".entry.chosen");
  assert.match(await text(chosen), /^2 selected/);
  await button("Delete").click();
  assert.match(await text(chosen), /^Delete 2 games for good\?/);
  await button("Delete for good").click();
  assert.equal(await shown(), 4);
  assert.equal(
    JSON.parse(await page.evaluate(() => localStorage.getItem("dropped")))
      .length,
    2,
  );
  console.log("New reviews, filters, the archive and deleting passed");
  // The accounts window: older games, kinds of games, new ones.
  await room("Settings");
  await page
    .getByRole("dialog", { name: "Settings" })
    .getByRole("button", { name: "Accounts" })
    .click();
  await account.waitFor();
  assert.match(
    await text(account.locator(".account-head")),
    /Arden Chess\.com Checked/,
  );
  await page.screenshot({ path: ".tmp/account-window.png" });
  await button("Import 20 older games").click();
  await toast("2 new games imported");
  await button("Import 20 older games").click();
  await toast("No older games");
  // The rest of the history: nothing is left, and that is said.
  await button("Import all games").click();
  await toast("All games of Arden are here");
  await box.getByText("All games are here").waitFor();
  assert.equal(await button("Import 20 older games").count(), 0);
  await button("Bullet").click();
  months["2026/12"].push(
    game("g-fast2", "2026-12-21T09:00:00Z", "Arden", "Quick", {
      time_class: "bullet",
    }),
    game("g-newer", "2026-12-21T10:00:00Z", "Arden", "Late"),
  );
  await button("Check for new games").click();
  await toast("1 new game imported");
  await button("Check for new games").click();
  await toast("No new games");
  const kept = JSON.parse(
    await page.evaluate(() => localStorage.getItem("accounts")),
  );
  assert.deepEqual(
    [kept.length, kept[0].site, kept[0].name, kept[0].speeds.join()],
    [1, "chess.com", "Arden", "blitz,rapid,daily"],
  );
  assert.equal(kept[0].newest, Date.parse("2026-12-21T10:00:00Z"));
  assert.equal(kept[0].oldest, Date.parse("2026-07-09T10:00:00Z"));
  // A second account, on the other site.
  await box.getByRole("button", { name: "Lichess" }).click();
  await name.fill("blake_l");
  await connect.click();
  await toast("2 new games imported");
  assert.equal(await account.count(), 2);
  await name.fill("Blake_L");
  await connect.click();
  await box.getByText("That account is already connected").waitFor();
  // Both accounts and what went wrong have room in the smallest window.
  assert.deepEqual(await page.evaluate(misfits), []);
  await page.screenshot({ path: ".tmp/account-two.png" });
  // Disconnecting keeps the games.
  await box.getByTitle(/^Disconnect Arden/).click();
  assert.equal(await account.count(), 1);
  assert.match(await text(account), /^Blake_L Lichess/);
  const auto = box.getByRole("switch", {
      name: "Review my games by themselves",
    }),
    checked = () => auto.getAttribute("aria-checked");
  assert.equal(await checked(), "true");
  await auto.click();
  assert.equal(await checked(), "false");
  assert.equal(
    await page.evaluate(() => localStorage.getItem("autoReview")),
    "off",
  );
  await auto.click();
  assert.equal(await checked(), "true");
  await button("Close").click();
  assert.equal(await games(), 9, "Nine games of two accounts and the example");
  console.log(
    "Older games, kinds of games, new games and a second site passed",
  );
  // Requests carry a user name that was typed in, and nothing else. The ones
  // for the puzzle on Home carry no name at all.
  const sites = asked.filter((a) => !/^\/(puzzles|next)/.test(a.url.pathname)),
    paths = sites.map((a) => a.url.pathname);
  assert.ok(paths.includes("/chesscom/player/Arden/games/2026/12"));
  assert.ok(!paths.some((p) => /nobody|two/.test(p) && p.includes("games")));
  for (const { url, agent } of asked) {
    assert.equal(agent, "opening-trainer/1.0");
    if (/^\/(puzzles|next)/.test(url.pathname))
      assert.doesNotMatch(url.search, /arden|blake|nobody|two/i);
  }
  for (const path of paths)
    assert.match(path, /^\/(chesscom\/player|lichess\/(user|games\/user))\//);
  const stream = asked.find((a) => a.url.pathname.startsWith("/lichess/games"));
  assert.equal(stream.accept, "application/x-ndjson");
  assert.equal(stream.url.searchParams.get("pgnInJson"), "true");
  assert.deepEqual(errors, []);
  console.log("Only the typed user names were sent");
} catch (e) {
  const page = await app.firstWindow();
  await page.screenshot({ path: ".tmp/account-failed.png" });
  console.log(errors);
  console.log(asked.map((a) => a.url.pathname + a.url.search).join("\n"));
  console.log((await page.locator("body").innerText()).slice(0, 1200));
  throw e;
} finally {
  await app.close();
  server.close();
}
