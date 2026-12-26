// The student's rating against the bots, the opponent at their level, the coach
// beside a bot game, looking back through the moves, and draws and
// resignations that come from the opponent.
import { moment } from "../test-window.mjs";
export const start = { season: true };
const sizes = [
  [1044, 681],
  [1366, 700],
  [1920, 1080],
  [1394, 900],
];
export default async function check(t) {
  const { app, page, room, button, shot, square, size, assert } = t;
  const text = (s) => page.getByText(s, { exact: true }).first();
  const log = () =>
    page
      .locator(".bot-log b")
      .allInnerTexts()
      .then((all) => all.filter(Boolean));
  const views = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(250);
      await shot(what + "-" + w);
      assert.deepEqual(
        await page.evaluate(() =>
          [
            document.documentElement,
            document.body,
            ...document.querySelectorAll(
              ".level-row > *, .rival-grid button, .bot-profile, .profile-body, .bot-desk, .coach-word, .bot-steps, .bot-actions button",
            ),
          ]
            .filter(
              (e) =>
                e.scrollWidth > e.clientWidth + 1 ||
                e.scrollHeight > e.clientHeight + 1,
            )
            .map((e) => e.className || e.tagName),
        ),
        [],
        what + " at " + w,
      );
    }
  };
  const click = async (...squares) => {
    for (const s of squares) await square(s).click();
  };
  const holds = (s) => square(s).locator(".piece").count();

  // Without games against bots there is no rating, and nothing in its place.
  await room("Play bots");
  await page.locator(".echo-pick").waitFor();
  assert.equal(await page.locator(".my-rank").count(), 0);
  await views("roster-new");
  // Four of the student's games, as if they had been played against bots.
  await page.evaluate(async () => {
    const db = await new Promise((ok) => {
      const r = indexedDB.open("vesper", 1);
      r.onsuccess = () => ok(r.result);
    });
    const store = db.transaction("studies", "readwrite").objectStore("studies");
    const all = await new Promise((ok) => {
      const r = store.getAll();
      r.onsuccess = () => ok(r.result);
    });
    let last;
    for (const [i, s] of all
      .filter((x) => x.own)
      .slice(0, 4)
      .entries()) {
      const { own, source, ...rest } = s;
      last = store.put({
        ...rest,
        id: "bot-" + i,
        match: { bot: "bear", side: "White", result: i % 2 ? "1-0" : "0-1" },
      });
    }
    await new Promise((ok) => (last.onsuccess = ok));
    db.close();
  });
  await page.reload();
  await room("Play bots");
  await text("Provisional").waitFor();
  const rating = +(await page.locator(".my-rank strong").innerText());
  assert.ok(rating > 1000 && rating < 1500, "Rating " + rating);
  await page.locator(".echo-pick").click();
  await views("roster-ranked");

  // The coach and the opponent say what this check wants.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("botMove");
    ipcMain.handle(
      "botMove",
      (_, id, moves) =>
        new Promise((ok) => {
          globalThis.asked = { moves, ok };
        }),
    );
    globalThis.looks = 0;
    ipcMain.removeHandler("search");
    ipcMain.handle("search", (_, { root }) => {
      globalThis.looks++;
      const line =
        root.moves.length % 2 === 0
          ? { cp: 30, pv: ["g1f3"] }
          : root.moves.at(-1) === "d1g4"
            ? { cp: 900, pv: ["f6g4", "h2h3", "g4f6"] }
            : { cp: -20, pv: ["a7a6"] };
      return { lines: [{ depth: 12, nodes: 1, tb: 0, ...line }], cached: true };
    });
  });
  const looks = () => app.evaluate(() => globalThis.looks);
  /** The opponent makes this move and thinks this of its position. */
  const bot = async (move, view) => {
    const late = performance.now() + moment;
    for (;;) {
      const played = (await log()).length;
      const done = await app.evaluate(
        (_, [move, view, played]) => {
          const { asked } = globalThis;
          if (asked?.moves.length !== played) return false;
          globalThis.asked = undefined;
          asked.ok({ move, mood: { top: view, picked: view } });
          return true;
        },
        [move, view, played],
      );
      if (done) break;
      assert.ok(performance.now() < late, "Nobody asked for " + move);
      await page.waitForTimeout(50);
    }
    // The answer comes after a moment, as from a person.
    await page
      .locator('.bot-player[data-active="true"]')
      .filter({ hasText: "You" })
      .waitFor();
  };

  await button("White").click();
  // Without the coach nobody looks at the student's moves.
  await button("Play Echo").click();
  await click("e2", "e4");
  await bot("e7e5", 0);
  assert.equal(await looks(), 0);
  assert.equal(await page.locator(".bot-status small").count(), 0);
  // Look back and return with one click, or with the keys.
  await button("Previous move").click();
  assert.equal(await holds("e7"), 1);
  await page.keyboard.press("ArrowLeft");
  assert.equal(await holds("e2"), 1);
  assert.ok(await button("Previous move").isDisabled());
  await shot("looking-back");
  await button("Back to the game").click();
  assert.deepEqual([await holds("e4"), await holds("e5")], [1, 1]);
  await page.locator(".bot-log b button").first().click();
  assert.equal(await holds("e5"), 0);
  // Nothing can be played there.
  assert.equal(await page.locator(".square.own").count(), 0);
  await page.keyboard.press("End");
  assert.equal(await holds("e5"), 1);
  await button("Resign").click();
  await button("Confirm resignation").click();
  await button("Change opponent").click();

  // With him, a blunder waits for a second thought.
  await page.getByRole("switch", { name: "Coach beside you" }).click();
  await button("Play Echo").click();
  await text("With coach").waitFor();
  await click("e2", "e4");
  await bot("e7e5", -20);
  await click("b1", "c3");
  await bot("g8f6", -20);
  await click("d1", "g4");
  const word = page.locator(".coach-word");
  await word.waitFor();
  assert.match(await word.innerText(), /queen/);
  // He names no better move.
  assert.doesNotMatch(await word.innerText(), /f3/);
  assert.equal((await log()).length, 4);
  await views("warning");
  await button("Take it back").click();
  await word.waitFor({ state: "detached" });
  assert.equal(await holds("d1"), 1);
  await click("d1", "g4");
  await word.waitFor();
  await button("Play it anyway").click();
  await bot("f6g4", 900);
  assert.equal((await log()).length, 6);
  await button("Resign").click();
  await button("Confirm resignation").click();
  await button("Review game").waitFor();
  // They talk about what happened.
  const said = await page.locator(".bot-speech").innerText();
  assert.match(said, /3\. Qg4/);
  assert.match(said, /a queen/);
  await views("talk");
  const stored = await page.evaluate(async () => {
    const db = await new Promise((ok) => {
      const r = indexedDB.open("vesper", 1);
      r.onsuccess = () => ok(r.result);
    });
    const all = await new Promise((ok) => {
      const r = db.transaction("studies").objectStore("studies").getAll();
      r.onsuccess = () => ok(r.result);
    });
    db.close();
    return all.filter((s) => s.match?.coach).map((s) => s.match);
  });
  assert.equal(stored.length, 1);
  assert.match(stored[0].bot, /^mirror:\d+$/);
  await room("Library");
  await page.locator(".game-tags").getByText("With coach").waitFor();

  // An offer of the opponent, in a game that is saved with one standing.
  await page.evaluate(() =>
    localStorage.setItem(
      "bot.live",
      JSON.stringify({
        id: "offer",
        bot: "bear",
        side: "White",
        clock: 0,
        date: "2026.01.02",
        moves: ["e2e4", "e7e5"],
        times: [0, 0],
        asked: 2,
      }),
    ),
  );
  await page.reload();
  await room("Play bots");
  await text("Bram offers a draw").waitFor();
  await views("offer");
  await button("Decline").click();
  assert.equal(await button("Accept draw").count(), 0);
  await button("Take back").waitFor();
  await page.reload();
  await room("Play bots");
  await button("Accept draw").click();
  await text("Draw by agreement").waitFor();
}
