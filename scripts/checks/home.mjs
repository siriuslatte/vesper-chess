// Home: what is open today, solved one after the other right on the page, and
// the road to candidate master once the day is done.
import { misfits } from "../test-window.mjs";
export const start = { season: true };
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
export default async function check(t) {
  const { page, room, button, shot, size, requests, assert } = t;
  const row = (text) =>
      page.locator('[aria-label="Today"] .entry', { hasText: text }).first(),
    title = (text) => page.locator(".say h1", { hasText: text }).waitFor(),
    task = () => page.locator("[data-task]").getAttribute("data-task");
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
  const saved = (key) =>
    page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "{}"), key);
  await room("Home");
  // The day begins with the mistakes of the student's own games.
  await row("Mistakes").waitFor();
  assert.equal(await row("Mistakes").getAttribute("aria-current"), "true");
  assert.match(await row("Mistakes").innerText(), /^5\s+Mistakes$/);
  assert.match(
    await row("Puzzles").innerText(),
    /^5\s+Puzzles\s+Hanging piece$/,
  );
  await title(/^(White|Black) to move$/);
  await page
    .locator(".told", {
      hasText: /^You played \d+\.(\.\.)? \S+ against \w+\. /,
    })
    .waitFor();
  await fits("mistake");
  const first = await task();
  await button("Solution").click();
  await title("Here is the move");
  assert.match(await row("Mistakes").innerText(), /^4\s/);
  await fits("solved");
  await button("Next").click();
  assert.notEqual(await task(), first);
  // A hint is a help, so the mistake comes back another day.
  await button("Hint").click();
  await fits("hint");
  for (let left = 3; left >= 0; left--) {
    await button("Solution").click();
    await button("Next").waitFor();
    // The last one stays on the board until the student goes on.
    await row(left === 1 ? /^1\s*Mistake$/ : /Mistakes/).waitFor();
    assert.equal(await row("Mistake").getAttribute("aria-current"), "true");
    await button("Next").click();
  }
  assert.match(await row("Mistakes").innerText(), /^Mistakes\s+5$/);
  assert.equal(Object.keys(await saved("slips")).length, 5);
  // Then puzzles about the weak spot. None are served here, so the request for
  // them has to do.
  assert.equal(await row("Puzzles").getAttribute("aria-current"), "true");
  await title("No puzzles came through");
  assert.ok(requests.some((r) => r.url.href.includes("hangingPiece")));
  await fits("offline");
  // The other steps show what they are about before they begin.
  await row("Endgame").click();
  await title("Queen and king");
  await fits("endgame");
  await button("Start").click();
  await page.locator(".stage.endgames").waitFor();
  await room("Home");
  await row("Opening line").click();
  await title("Your first opening");
  await fits("opening");
  await button("Choose one").click();
  await page.locator(".stage.openings").waitFor();
  // A game against a bot that was not finished comes before everything else.
  await page.evaluate(() =>
    localStorage.setItem(
      "bot.live",
      JSON.stringify({
        id: "game",
        bot: "otter",
        side: "White",
        clock: 3,
        date: "2026.12.20",
        moves: ["e2e4", "e7e5"],
        times: [600000, 600000],
      }),
    ),
  );
  await page.reload();
  await button("Resume").waitFor();
  assert.match(await row(/^1\s*Game/).innerText(), /^1\s+Game\s+\w+, move 2$/);
  await fits("game");
  await button("Resume").click();
  await page.locator(".stage.match").waitFor();
  await room("Home");
  await button("Resume").waitFor();
  await page.evaluate(() => localStorage.removeItem("bot.live"));
  // The goal of the day is kept, and what was done for it is as well.
  await page.reload();
  await row("Puzzles").waitFor();
  assert.match(await row("Mistakes").innerText(), /^Mistakes\s+5$/);
  // A day on which everything is done: four pawns on their way.
  await page.evaluate(() => {
    const day = Object.keys(JSON.parse(localStorage.getItem("activity"))).at(
      -1,
    );
    localStorage.setItem(
      "activity",
      JSON.stringify({
        [day]: {
          puzzles: 12,
          fixes: 5,
          endgames: 1,
          openings: 3,
          reviews: 9,
          drills: 0,
        },
      }),
    );
    const kept = JSON.parse(localStorage.getItem("puzzles") || "{}");
    localStorage.setItem(
      "puzzles",
      JSON.stringify({
        ...kept,
        rating: 1480,
        played: 60,
        lately: { day, themes: { hangingPiece: [9, 0] } },
      }),
    );
  });
  await page.reload();
  await title("Done for today");
  const road = page.locator('[aria-label="Road to candidate master"] button');
  assert.deepEqual(
    (await road.allInnerTexts()).map((x) => x.replace(/\s+/g, " ")),
    [
      (await road.first().innerText()).replace(/\s+/g, " "),
      "2600 1480 Puzzles",
      "49 0 Endgames",
      "24 0 Openings",
    ],
  );
  assert.match(
    (await road.first().innerText()).replace(/\s+/g, " "),
    /^2200 \d{3,4} Rating$/,
  );
  await fits("done");
  await road.nth(2).click();
  await page.locator(".stage.endgames").waitFor();
  /** Starts anew with a few games, all of them against a bot. */
  const only = async (few) => {
    await page.evaluate(async (few) => {
      localStorage.clear();
      localStorage.setItem("pc.stock", "off");
      const db = await new Promise((ok) => {
          const r = indexedDB.open("vesper", 1);
          r.onsuccess = () => ok(r.result);
        }),
        tx = db.transaction("studies", "readwrite"),
        games = tx.objectStore("studies");
      games.getAll().onsuccess = (e) => {
        games.clear();
        for (const { source, ...s } of e.target.result.slice(0, few)) {
          const [, result] = s.pgn.match(/\[Result "([^"]*)"/);
          games.put({ ...s, match: { bot: "bear", side: s.own, result } });
        }
      };
      await new Promise((ok) => (tx.oncomplete = ok));
      db.close();
    }, few);
    await page.reload();
    await row("Add your games").waitFor();
  };
  // Somebody who only plays the bots has every row there is.
  await only(12);
  await row("Mistakes").waitFor();
  assert.equal(await page.locator('[aria-label="Today"] .entry').count(), 6);
  await fits("bots");
  // Nothing but the sample game: the way to one's own games stands first.
  await only(0);
  assert.equal(await row("Mistakes").count(), 0);
  await fits("new");
  await row("Add your games").click();
  await page.getByRole("dialog", { name: "Add games" }).waitFor();
}
