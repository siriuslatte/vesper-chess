// The Time page of the Progress room: the clocks, the rushed mistakes and
// where they lead.
import { misfits } from "../test-window.mjs";
export const start = { season: true };
// The first one is what the smallest window leaves for the page.
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
/** The rows of the page, and something that only this one says. */
const topics = {
  left: "Time left",
  phase: "Time per move",
  pace: "Mistakes by thinking time",
  low: "under 10%",
  rushed: "Rushed mistake",
  longest: "Longest thinks",
};
export default async function check(t) {
  const { page, room, button, shot, size, assert } = t;
  const flat = (text) => text.replace(/\s+/g, " ").trim(),
    line = async (at) => flat(await at.innerText()),
    percent = (x) => Math.round(x * 100) + "%",
    group = (name) => page.getByRole("group", { name, exact: true }),
    speeds = group("Speed").getByRole("button"),
    speed = (name) =>
      group("Speed").getByRole("button", { name: RegExp("^" + name) }),
    topic = (name) =>
      group("Your clock").getByRole("button", { name: topics[name] }),
    title = page.locator(".say h1"),
    words = page.locator(".say p"),
    plot = page.getByRole("slider", { name: "Move", exact: true }),
    columns = (name) =>
      page.getByRole("list", { name, exact: true }).getByRole("button"),
    // A few rushed mistakes are on the page, all of them behind "Show all".
    slips = page.locator(".examples button[aria-label]"),
    dialog = page.getByRole("dialog", { name: "Rushed mistakes", exact: true }),
    listed = dialog.locator(".entry"),
    // The move on the board of a review, and who played.
    now = page.locator('.scroller .move[aria-current="step"]'),
    players = page.locator(".turn.names"),
    enter = async () => {
      await room("Progress");
      await group("Progress")
        .getByRole("button", { name: "Time", exact: true })
        .click();
    };
  /** Everything is in sight, and only a long name of a person ends in dots. */
  const whole = async (what) => {
    assert.deepEqual(await page.evaluate(misfits), [], what);
    assert.deepEqual(
      await page
        .locator(".entry > :is(b, .note)")
        .evaluateAll((list) =>
          list
            .filter((e) => e.scrollWidth > e.clientWidth + 1)
            .map((e) => e.textContent),
        ),
      [],
      what + ": cut rows",
    );
    assert.doesNotMatch(
      await page.locator(".stage").innerText(),
      /NaN|undefined|Infinity/,
      what,
    );
    await shot(what);
  };
  /** And that whatever the size of the window, for each of these rows. */
  const fits = async (what, names = []) => {
    // A picture is not to show a column on its way.
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(150);
      if (!names.length) await whole(what + "-" + w);
      for (const name of names) {
        if (await topic(name).isDisabled()) continue;
        await topic(name).click();
        await whole(what + "-" + name + "-" + w);
      }
    }
    await size(1440, 900);
    await page.emulateMedia({ reducedMotion: null });
  };
  const every = (what) => fits(what, Object.keys(topics));
  await size(1440, 900);
  await enter();
  // It opens on the speed that was played most.
  await speed("Blitz").waitFor();
  assert.deepEqual((await speeds.allInnerTexts()).map(flat), [
    "Bullet 1",
    "Blitz 19",
    "Rapid 10",
    "All 30",
  ]);
  assert.equal(await speed("Blitz").getAttribute("aria-pressed"), "true");
  await topic("rushed").click();
  assert.equal(await slips.count(), 4);
  await every("blitz");
  // The columns are as high as their numbers say, each against the tallest.
  await topic("pace").click();
  const paces = columns("Mistakes by thinking time");
  await paces.first().waitFor();
  // Once they stand still.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running"),
  );
  const rates = await paces.evaluateAll((list) =>
      list.map((e) => {
        const high = (at) => e.querySelector(at).getBoundingClientRect().height,
          [name, ...n] = e.title
            .match(
              /^(\w+), you (\d+) of (\d+) moves, opponents (\d+) of (\d+)$/,
            )
            .slice(1);
        return {
          name,
          says: e.querySelector("small b").textContent,
          wrong: n[0] + " of " + n[1],
          me: [n[0] / n[1], high("i:not(.other)")],
          foe: [n[2] / n[3], high("i.other")],
        };
      }),
    ),
    bars = rates.flatMap((r) => [r.me, r.foe]),
    tall = bars.reduce((a, b) => (b[1] > a[1] ? b : a));
  assert.equal(bars.length, 6);
  for (const [rate, height] of bars)
    assert.ok(
      Math.abs(height / tall[1] - rate / tall[0]) < 0.05,
      JSON.stringify(rates),
    );
  // The coach says both numbers of the one that is chosen.
  for (const [i, { name, says, wrong, me, foe }] of rates.entries()) {
    assert.equal(says, percent(me[0]));
    await paces.nth(i).click();
    assert.equal(await line(title), name + " moves " + says + " go wrong");
    const told = await line(words);
    assert.ok(
      told.startsWith(wrong + ", with ") &&
        told.endsWith(" for each. Your opponents: " + percent(foe[0]) + "."),
      told,
    );
  }
  // The clock chart follows the mouse and the arrow keys.
  await topic("left").click();
  const box = await plot.boundingBox(),
    move = async () => +(await plot.getAttribute("aria-valuenow"));
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
  await page.locator(".tip").waitFor();
  const middle = await move();
  assert.ok(middle > 10 && middle < 18, "Move " + middle);
  await plot.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await move(), middle + 1);
  await page.keyboard.press("Home");
  assert.equal(await move(), 1);
  await page.keyboard.press("End");
  assert.equal(await move(), +(await plot.getAttribute("aria-valuemax")));
  await shot("pointer");
  await plot.blur();
  await page.mouse.move(5, 5);
  // Every other speed.
  for (const name of ["Rapid", "All", "Bullet"]) {
    await speed(name).click();
    await every(name.toLowerCase());
  }
  // One bullet game is no habit.
  for (const name of ["left", "phase", "pace"])
    assert.ok(await topic(name).isDisabled(), name);
  await topic("low").click();
  await words.filter({ hasText: "Two more games" }).waitFor();
  assert.equal(await page.locator(".plot, .columns").count(), 0);
  // Nothing moves for a person who asked for that.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await speed("Rapid").click();
  for (const name of Object.keys(topics)) {
    await topic(name).click();
    assert.deepEqual(
      await page.evaluate(() =>
        document
          .getAnimations()
          .map((a) => a.animationName || a.transitionProperty),
      ),
      [],
      name,
    );
  }
  await page.emulateMedia({ reducedMotion: null });
  // The list has every rushed mistake, and it opens the game at that move.
  await speed("All").click();
  await topic("rushed").click();
  const count = +(await topic("rushed").locator(".lead").innerText());
  assert.ok(count > 8);
  await button("Show all").click();
  assert.equal(await listed.count(), count);
  await fits("all-open");
  const second = listed.nth(1),
    san = (await second.getAttribute("aria-label")).match(/\s(\S+) against/)[1];
  await second.click();
  assert.equal(await second.getAttribute("aria-current"), "true");
  await dialog.getByRole("button", { name: "Open game", exact: true }).click();
  await now.filter({ hasText: san }).waitFor();
  await shot("opened");
  // Practice asks for exactly these moves, the worst one first.
  await enter();
  await speed("Rapid").click();
  await topic("rushed").click();
  await button("Show all").click();
  const asked = await listed.evaluateAll((list) =>
    list.map((e) => e.getAttribute("aria-label")),
  );
  await page.keyboard.press("Escape");
  await button("Practice " + asked.length).click();
  for (const [i, name] of asked.entries()) {
    const [, move, foe] = name.match(/(\d+\.(?:\.\.)? \S+) against (.+)$/);
    await page
      .locator(".told", { hasText: `You played ${move} against ${foe}.` })
      .waitFor();
    assert.equal(
      await line(
        group("Ways to train").getByRole("button", { name: "Your mistakes" }),
      ),
      "Your mistakes " + (asked.length - i) + " left",
    );
    if (!i) await shot("practice");
    await button("Solution").click();
    await button("Next").click();
  }
  await page.getByRole("heading", { name: "All done", exact: true }).waitFor();
  // A column of the lowest clocks leads to its game as well.
  await enter();
  await topic("low").click();
  const lows = columns("Lowest clock"),
    whose = async (at) => (await at.getAttribute("aria-label")).split(",")[0],
    oldest = await whose(lows.first());
  await lows.first().click();
  await players.filter({ hasText: oldest }).waitFor();
  await now.waitFor();
  /**
   * Changes the saved games and starts the window again: into games against a
   * bot, into one reviewed game without a mistake among many, into games
   * without a review, or without clocks.
   */
  const change = async (what) => {
    await page.evaluate(async (what) => {
      const db = await new Promise((ok) => {
        const r = indexedDB.open("vesper", 1);
        r.onsuccess = () => ok(r.result);
      });
      await new Promise((ok) => {
        const tx = db.transaction("studies", "readwrite"),
          store = tx.objectStore("studies"),
          all = store.getAll();
        all.onsuccess = () => {
          for (const s of all.result) {
            if (what === "bots")
              s.match = {
                bot: "otter",
                side: s.own,
                result: s.pgn.match(/Result "([^"]+)/)[1],
              };
            else delete s.match;
            if (what === "one" && s.id === "season-29")
              for (const r of s.report.rows) r.label = "Good";
            else if (what !== "bots") delete s.report;
            if (what === "clocks")
              s.pgn = s.original = s.pgn.replace(/ \{\[%clk [^\]]+\]\}/g, "");
            store.put(s);
          }
        };
        tx.oncomplete = ok;
      });
      db.close();
    }, what);
    await page.reload();
    await page.locator(".stage").waitFor();
    await enter();
  };
  // A bot is no opponent to be held against.
  await change("bots");
  await plot.waitFor();
  for (const name of Object.keys(topics)) {
    await topic(name).click();
    assert.equal(
      await page.locator(".trend.foe, .columns .other").count(),
      0,
      name,
    );
    for (const at of [page.locator(".say"), group("Your clock")])
      assert.doesNotMatch(await at.innerText(), /opponent/i, name);
  }
  await every("bots");
  // The longest move and the longest name still fit.
  const long = () =>
    page.evaluate(() => {
      const write = (css, end, text) => {
        for (const e of document.querySelectorAll(css)) e[end].data = text;
      };
      const [number, san] = ["103...", "dxe1=Q+"],
        name = "A_name_as_long_as_they_get_30";
      write(".examples span > i", "firstChild", number);
      write(".examples span:has(> i)", "lastChild", san);
      write(".say h1", "firstChild", number + " " + san);
      write(".say h1 > small", "lastChild", name);
      write(".over .entry > b", "lastChild", number + " " + san);
      write(".over .entry > .flow", "lastChild", name);
    });
  await topic("longest").click();
  await long();
  await fits("long-think");
  await topic("rushed").click();
  await button("Show all").click();
  await long();
  await fits("long-list");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  await fits("long-rushed");
  // One review is too little for a word of praise.
  await change("one");
  await topic("rushed").click();
  assert.equal(await line(topic("rushed")), "Rushed mistakes 1 of 3 reviewed");
  assert.match(await line(words), /^Review these games /);
  await every("one-review");
  await change("reviews");
  await plot.waitFor();
  for (const name of ["pace", "longest"])
    assert.ok(await topic(name).isDisabled(), name);
  assert.equal(await line(topic("rushed")), "Rushed mistakes 0 of 3 reviewed");
  await every("no-reviews");
  // The button leads to the newest of these games, not to the last one seen.
  await topic("low").click();
  const newest = await whose(lows.last());
  assert.notEqual(newest, oldest);
  await button("Review").click();
  await players.filter({ hasText: newest }).waitFor();
  await shot("review");
  await change("clocks");
  await page
    .getByRole("heading", { name: "Play a game with a clock", exact: true })
    .waitFor();
  await fits("no-clocks");
  await button("Play a bot").click();
  await page.locator(".stage.rivals").waitFor();
}
