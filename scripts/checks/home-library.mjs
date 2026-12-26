// Home with the problem to work on, and the library with what its games add up
// to, at the sizes of a small, a usual and a large window, and with no games, a
// few games and three thousand of them.
import { moment } from "../test-window.mjs";
export const start = { season: true };
// The smallest window leaves 1044 x 681 for the page.
const sizes = [
  ["small", 1044, 681],
  ["usual", 1394, 900],
  ["large", 1920, 1080],
];
/** Texts that are cut off, and cards whose content is higher than they are. */
const cut = (page, room) =>
  page.evaluate((room) => {
    const seen = (e) => e.getClientRects().length > 0;
    const out = [];
    for (const e of document.querySelectorAll(room + " *")) {
      if (!seen(e) || e.closest("svg, select")) continue;
      const what =
        (e.className || e.tagName) + ": " + e.innerText?.slice(0, 40);
      const style = getComputedStyle(e);
      if (e.matches(".card") && e.scrollHeight > e.clientHeight + 2)
        out.push("too high " + what);
      // Names of variations may end in dots, nothing else.
      if (
        !e.matches(".game-more") &&
        style.overflowX !== "visible" &&
        !e.children.length &&
        e.scrollWidth > e.clientWidth + 1
      )
        out.push("cut off " + what);
    }
    const box = document.querySelector(room);
    if (box.scrollWidth > box.clientWidth) out.push("too wide " + room);
    return out;
  }, room);
export default async function check(t) {
  const { page, room, button, size, requests, assert } = t;
  /** A picture once the last change has faded in. */
  const shot = async (what) => {
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect.getTiming().iterations < 9)
          .map((a) => a.finished.catch(() => {})),
      ),
    );
    await t.shot(what);
  };
  const text = (at) => page.locator(at).first().innerText();
  /** Waits until a text is there, and fails with what is there instead. */
  const says = async (at, what) => {
    await page.locator(at).filter({ hasText: what }).first().waitFor();
  };

  /** Makes the window one of the sizes. */
  const resize = async ([, w, h]) => {
    await size(w, h);
  };
  /** Home shows everything: no scrollbar and no empty strip at the bottom. */
  const whole = async (name) => {
    const { scroll, left } = await page.evaluate(() => {
      const box = document.querySelector(".home"),
        grid = document.querySelector(".home-grid").getBoundingClientRect();
      return {
        scroll: box.scrollHeight - box.clientHeight,
        left: innerHeight - grid.bottom,
      };
    });
    assert.ok(scroll <= 1, name + " scrolls by " + scroll);
    assert.ok(left >= 0 && left < 40, name + " leaves " + left);
    assert.deepEqual(await cut(page, ".home"), [], name);
  };

  for (const s of sizes) {
    await resize(s);
    await room("Home");
    await page.locator(".focus-case").nth(2).waitFor();
    await whole(s[0]);
    await shot("home-" + s[0]);
  }
  await size(1394, 900);

  // The robot has something to say, and the plan is about the same problem.
  assert.match(await text(".hello h1.told"), /^[^.?]+[.?] \S.+[.?]$/);
  assert.match(await text(".step"), /0\/5\s+Solve 5 hanging piece puzzles/);

  // The problem that costs the most, how often it came up, and three boards
  // with the square it is about.
  assert.equal(await text(".focus h3"), "Hanging pieces");
  assert.match(await text(".focus-rate"), /^0\.4\s+per game/);
  assert.equal(await page.locator(".focus-counts i").count(), 20);
  assert.equal(await page.locator(".focus-counts .hit").count(), 7);
  assert.equal(await page.locator(".focus-case .diagram").count(), 3);
  assert.match(await text(".focus-case"), /^Nh7\s+Gale$/);
  // The other two problems take its place and give it back.
  const chips = page.locator(".focus-other button");
  assert.deepEqual(await chips.allInnerTexts(), [
    "Opening mistakes",
    "Missed free pieces",
  ]);
  await chips.nth(1).focus();
  await page.keyboard.press("Enter");
  await says(".focus h3", "Missed free pieces");
  await button("Practice these 4").waitFor();
  assert.deepEqual(await chips.allInnerTexts(), [
    "Hanging pieces",
    "Opening mistakes",
  ]);
  await chips.nth(1).click();
  await says(".focus h3", "Opening mistakes");
  await says(".focus-rate", "per game");
  const other = page.locator(".focus-do .outline");
  assert.equal(await other.innerText(), "Openings");
  await shot("home-second");
  await page.getByRole("button", { name: "Hanging pieces" }).click();

  // Practice is these positions and no others, the latest first.
  await button("Practice these 8").click();
  await says(".lesson-title h2", "Against Gale");
  await says(".say", "You played Nh7");
  await page.getByTitle("Back to the puzzles").click();
  // The theme that trains it. No puzzles are served here, so the request for
  // them has to do.
  await room("Home");
  assert.equal(await other.innerText(), "Puzzles");
  await other.click();
  await button("Try again").waitFor();
  assert.ok(requests.some((r) => r.url.href.includes("hangingPiece")));
  // A board opens the game at that move.
  await room("Home");
  await page.locator(".focus-case").first().click();
  await says(".moves .move.on", "Nh7");

  // The ways to the pages that say more.
  for (const [name, tab] of [
    ["See your progress", "trends"],
    ["See your week", "week"],
  ]) {
    await room("Home");
    await button(name).click();
    await page
      .locator('.insights [data-tab="' + tab + '"][aria-pressed="true"]')
      .waitFor();
  }

  // The library: what the games add up to follows every filter.
  await room("Library");
  const games = page.locator(".game"),
    band = page.locator(".band"),
    openings = page.locator(".band-openings button");
  await games.first().waitFor();
  assert.match(await band.innerText(), /31\s+Games\s+19\s*1\s*10/);
  assert.match(await band.innerText(), /\d\d\.\d\s+Accuracy/);
  assert.ok((await page.locator(".shelf-date").count()) > 2);
  // Each thing once: "Won" says the result, the accuracy that it is reviewed.
  assert.match(
    await text(".game-text:has(strong)"),
    /Won\s+Chess\.com\s+Blitz\s+40 moves · \w+ \d+$/,
  );
  for (const s of sizes) {
    await resize(s);
    assert.deepEqual(await cut(page, ".library"), [], s[0]);
    await shot("library-" + s[0]);
  }
  await size(1394, 900);
  const italian = openings.filter({ hasText: "Italian Game" });
  await italian.click();
  await says(".band b", "6");
  assert.equal(await games.count(), 6);
  assert.equal(await italian.getAttribute("aria-pressed"), "true");
  for (const more of await games.locator(".game-more").allInnerTexts())
    assert.match(more, /^Italian Game/);
  await shot("library-opening");
  await page.getByLabel("Result").selectOption("won");
  await says(".band b", "4");
  assert.equal(await games.count(), 4);
  assert.equal(await page.locator(".games.large .band-curve").count(), 4);
  await shot("library-won");
  await page.locator(".shelf-filters .clear").click();
  await says(".band b", "31");
  await page.getByLabel("Order").selectOption("best");
  await page.locator(".shelf-date").first().waitFor({ state: "detached" });
  await page.getByLabel("Order").selectOption("newest");
  await page.locator(".shelf-date").first().waitFor();

  // Two connected accounts, one of which is not found, and a bot game to go on
  // with. That is the most this page ever has to show.
  await page.evaluate(() => {
    const account = { speeds: ["rapid"], newest: Date.now() };
    localStorage.setItem(
      "accounts",
      JSON.stringify([
        { ...account, site: "chess.com", name: "Arden_the_careful_one" },
        { ...account, site: "lichess", name: "Arden_on_lichess" },
      ]),
    );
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
    );
  });
  await page.reload();
  await page.locator(".home .connect-error").waitFor();
  for (const s of sizes) {
    await resize(s);
    await button("Resume").waitFor();
    await whole(s[0] + " with accounts");
    await shot("home-accounts-" + s[0]);
  }
  await page.evaluate(() => {
    localStorage.removeItem("accounts");
    localStorage.removeItem("bot.live");
  });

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
    await page.locator(".home .focus").waitFor();
  };
  // Three thousand games.
  await keep(30, 100);
  const from = performance.now();
  await room("Library");
  await games.first().waitFor({ timeout: moment });
  console.log(
    "3,001 games open in " + Math.round(performance.now() - from) + " ms",
  );
  await says(".band b", "3,001");
  assert.equal(await games.count(), 90);
  await button("Show 90 more").click();
  await games.nth(179).waitFor();
  const search = performance.now();
  await page.getByLabel("Search games").fill("sicilian");
  await says(".band b", "400");
  console.log(
    "and are searched in " + Math.round(performance.now() - search) + " ms",
  );
  // Another choice starts at its first game, however far down the last one was.
  await page.locator(".games").evaluate((e) => e.scrollTo(0, 5000));
  await page.getByLabel("Result").selectOption("lost");
  await says(".band b", "300");
  assert.equal(await page.locator(".games").evaluate((e) => e.scrollTop), 0);
  await shot("library-many");
  // The pages of Progress read as many games without standing still.
  const drawn = () =>
      page.evaluate(
        () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok))),
      ),
    slow = [];
  for (const name of [
    "Progress",
    "Mistakes",
    "Opponents",
    "Openings",
    "Time",
    "Week",
    "Home",
  ]) {
    const click = performance.now();
    if (["Progress", "Home"].includes(name)) await room(name);
    else
      await page.locator(".insights .sides button", { hasText: name }).click();
    await page
      .locator(name === "Home" ? ".home .focus" : ".insights .card")
      .first()
      .waitFor({ timeout: moment });
    await drawn();
    slow.push(name + " " + Math.round(performance.now() - click) + " ms");
  }
  console.log("Progress with them: " + slow.join(", "));

  // A handful of games, and none but the sample game.
  for (const n of [6, 2, 0]) {
    await keep(n, 0);
    for (const s of sizes) {
      const [name] = s;
      await resize(s);
      await room("Home");
      await says(
        ".focus h3",
        n === 6
          ? "Opening mistakes"
          : n
            ? "Learn from your own games"
            : "Show me a game",
      );
      assert.equal(await page.locator(".focus-case").count(), n ? 3 : 0);
      assert.equal(await page.locator(".focus-bots svg").count(), n ? 0 : 4);
      assert.deepEqual(await cut(page, ".home"), [], name + " with " + n);
      await shot("home-" + n + "-" + name);
      await room("Library");
      await page
        .locator(".games." + (n > 3 ? "roomy" : "large") + " .game")
        .first()
        .waitFor();
      assert.equal(await games.count(), n + 1);
      // With next to no games the ways to more of them stand beside them.
      assert.equal(await button("Import a game").count(), +(n < 4));
      assert.deepEqual(await cut(page, ".library"), [], name + " with " + n);
      if (!n) {
        // The only game is large, and still nothing has to be scrolled.
        const { scroll, left } = await page.evaluate(() => {
          const box = document.querySelector(".games"),
            game = document.querySelector(".game").getBoundingClientRect();
          return {
            scroll: box.scrollHeight - box.clientHeight,
            left: innerHeight - game.bottom,
          };
        });
        assert.ok(scroll <= 1, name + " scrolls by " + scroll);
        assert.ok(left >= 0 && left < 150, name + " leaves " + left);
      }
      await shot("library-" + n + "-" + name);
    }
  }
  await button("Import a game").click();
  await page.getByPlaceholder("Paste PGN here").waitFor();
}
