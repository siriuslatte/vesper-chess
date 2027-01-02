// The list of games: what it says of each one, what they add up to under every
// filter, a few at a time, and three thousand that slow nothing down.
import { misfits, moment } from "../test-window.mjs";
export const start = { season: true };
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
export default async function check(t) {
  const { page, room, button, shot, size, assert } = t;
  const list = page.getByRole("group", { name: "Games", exact: true }),
    games = list.locator(".game"),
    band = page.locator(".band"),
    now = list.locator(".game[aria-current]"),
    title = page.locator(".say h1"),
    go = page.locator(".acts .go"),
    flat = (text) => text.replace(/\s+/g, " ").trim(),
    text = async (at) => flat(await at.innerText());
  /** Waits until the line above the games counts so many of them. */
  const counts = (n) =>
    band.locator(".lead", { hasText: new RegExp("^" + n + "$") }).waitFor();
  const filter = (name, value) =>
    page.getByLabel(name, { exact: true }).selectOption(value);
  /** Everything is in sight, whatever the size of the window. */
  const fits = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(150);
      assert.deepEqual(await page.evaluate(misfits), [], what + " at " + w);
      await shot(what + "-" + w);
    }
    await size(1440, 900);
  };

  // All games of the season and the sample game, below their months.
  await room("Games");
  await games.first().waitFor();
  assert.match(await text(band), /^31 games 19 won 1 drawn 10 lost \d\d\.\d$/);
  assert.ok((await list.locator(".shelf-date").count()) > 2);
  await fits("all");
  // The newest one is on the board, and its row says more than the others.
  assert.match(
    await text(now),
    /^Paul Morphy – Duke & Count Philidor .*1.0 Pasted · \w+ \d+ · 17 moves$/,
  );
  // The arrow keys go through the list, and the board goes along.
  const shown = () =>
      page
        .locator(".board")
        .first()
        .evaluate((b) =>
          [...b.querySelectorAll("[data-square]")]
            .map((s) => s.querySelector("img")?.src.slice(-40) || "-")
            .join(),
        ),
    sample = await shown();
  await page.keyboard.press("ArrowDown");
  await now.getByText("Chess.com").waitFor();
  assert.match(
    await text(now),
    /^\w+ .+ (Won|Lost|Drawn) \d\d\.\d \d{3,4} · Chess\.com \w+ · \w+ \d+ · \d+ moves$/,
  );
  assert.notEqual(await shown(), sample);
  // Enter opens the review of the game on the board.
  await page.keyboard.press("Enter");
  await page.locator(".stage.review").waitFor();
  await room("Games");

  // What the games add up to follows every filter.
  await filter("Opening", "Italian Game");
  await counts("6");
  assert.equal(await games.count(), 6);
  for (const at of await games.locator(".name").all())
    assert.match(await at.getAttribute("title"), /^Italian Game/);
  await fits("opening");
  await filter("Result", "won");
  await counts("4");
  assert.match(await text(band), /^4 games 4 won \d\d\.\d$/);
  await fits("won");
  // Three leave the coach room to tell about the one on the board.
  await filter("Time", "blitz");
  await counts("2");
  await title.waitFor();
  await fits("two");
  await button("Clear").click();
  await counts("31");
  await filter("Result", "drawn");
  // The filters one needs less stand behind "More".
  await button("More").click();
  await filter("Side", "white");
  await title.getByText("No games match").waitFor();
  assert.equal(await text(go), "Clear the filters");
  await fits("none");
  await go.click();
  await counts("31");
  // Only an order in time has months.
  await filter("Order", "best");
  await list.locator(".shelf-date").first().waitFor({ state: "detached" });
  const marks = (await games.locator(".mark").allInnerTexts())
    .filter(Boolean)
    .map(Number);
  assert.deepEqual(
    marks,
    marks.toSorted((a, b) => b - a),
  );
  await filter("Order", "newest");
  await list.locator(".shelf-date").first().waitFor();

  // Picked together, put away together, and brought back.
  for (const n of [1, 3]) await games.nth(n).getByLabel("Select").click();
  const chosen = page.locator(".entry.chosen");
  assert.match(await text(chosen), /^2 selected/);
  await fits("chosen");
  await button("Archive").click();
  await counts("29");
  await filter("Show", "archive");
  await counts("2");
  await button("Select").click();
  await button("Select all 2").click();
  await button("Put back").click();
  await title.getByText("The archive is empty").waitFor();
  await button("Show all games").click();
  await counts("31");
  // Deleting asks first.
  await button("Delete").click();
  await page.getByText("Delete this game for good?").waitFor();
  await fits("delete");
  await button("Keep").click();
  assert.equal(await games.count(), 31);

  /** Changes the saved games and starts again. */
  const keep = async (few, many) => {
    await page.evaluate(
      async ([few, many]) => {
        const db = await new Promise((ok) => {
          const r = indexedDB.open("vesper", 1);
          r.onsuccess = () => ok(r.result);
        });
        await new Promise((ok, fail) => {
          const tx = db.transaction("studies", "readwrite"),
            store = tx.objectStore("studies");
          store.getAll().onsuccess = (e) => {
            const old = e.target.result.filter((s) =>
                s.id.startsWith("season"),
              ),
              all = old.filter((s) => /^season-\d+$/.test(s.id));
            for (const s of old)
              if (!all.slice(0, few).includes(s)) store.delete(s.id);
            for (let i = 1; i < many; i++)
              for (const s of all)
                store.put({
                  ...s,
                  id: s.id + "-" + i,
                  date: s.date - i * 70 * 86400000,
                  // Most games of a long history were never reviewed.
                  report: i < 10 ? s.report : undefined,
                });
          };
          tx.oncomplete = ok;
          tx.onabort = () => fail(tx.error);
        });
        db.close();
      },
      [few, many],
    );
    await page.reload();
    await page.locator(".stage.home").waitFor();
  };
  // Three thousand games.
  await keep(30, 100);
  const from = performance.now();
  await room("Games");
  await games.first().waitFor({ timeout: moment });
  console.log(
    "3,001 games open in " + Math.round(performance.now() - from) + " ms",
  );
  await counts("3,001");
  assert.equal(await games.count(), 90);
  await button("Show 90 more").click();
  await games.nth(179).waitFor();
  const search = performance.now();
  await page.getByLabel("Search games").fill("sicilian");
  await counts("400");
  console.log(
    "and are searched in " + Math.round(performance.now() - search) + " ms",
  );
  // Another choice starts at its first game, however far down the last one was.
  await list.evaluate((e) => e.scrollTo(0, 5000));
  await filter("Result", "lost");
  await counts("300");
  assert.equal(await list.evaluate((e) => e.scrollTop), 0);
  await fits("many");
  // The pages of Progress read as many games without standing still.
  const drawn = () =>
      page.evaluate(
        () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok))),
      ),
    pages = page.getByRole("group", { name: "Progress", exact: true }),
    took = [];
  for (const name of [
    "Overview",
    "Mistakes",
    "Opponents",
    "Openings",
    "Time",
    "Week",
    "Goal",
    "Home",
  ]) {
    const click = performance.now();
    if (name === "Home") await room(name);
    else {
      if (name === "Overview") await room("Progress");
      await pages
        .getByRole("button", { name, exact: true })
        .click({ timeout: moment });
      await pages
        .locator('[aria-pressed="true"]', { hasText: name })
        .waitFor({ timeout: moment });
    }
    await page.locator(".stage .panel").waitFor({ timeout: moment });
    await drawn();
    took.push(name + " " + Math.round(performance.now() - click) + " ms");
  }
  console.log("Progress with them: " + took.join(", "));

  // A handful of games, and none but the sample game.
  for (const n of [6, 2, 0]) {
    await keep(n, 0);
    await fits("home-" + n);
    await room("Games");
    await games.first().waitFor();
    assert.equal(await games.count(), n + 1);
    // With next to no games the coach asks for more of them.
    assert.equal(
      await page.getByRole("button", { name: "Connect an account" }).count(),
      +(n < 4),
    );
    await fits("games-" + n);
  }
  await page.getByRole("button", { name: "Connect an account" }).click();
  await page.getByRole("dialog", { name: "Accounts" }).waitFor();
}
