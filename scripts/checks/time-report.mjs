// The Time page: the clocks, the rushed mistakes and where they lead.
export const start = { season: true };
export default async function check({
  page,
  room,
  button,
  shot,
  size,
  assert,
}) {
  const scroll = page.locator(".train-scroll"),
    slips = page.locator(".time-slips button"),
    speed = (name) => page.locator(".time-top button", { hasText: name }),
    enter = async () => {
      await room("Progress");
      await page.locator('.insights [data-tab="time"]').click();
    };
  /** A picture once the charts have drawn themselves, at the top or the end. */
  const picture = async (what, end = false) => {
    await scroll.evaluate((e, end) => e.scrollTo(0, end ? 9999 : 0), end);
    await page.waitForFunction(() =>
      // The coach never stops blinking.
      document
        .getAnimations()
        .every(
          (a) =>
            a.playState !== "running" ||
            a.effect.getComputedTiming().endTime === Infinity,
        ),
    );
    // Nothing is wider than its card and no text is cut off. Only a long name
    // ends in dots, and the flag of a lost game may lean over the next bars.
    assert.deepEqual(
      await page.evaluate(() =>
        [...document.querySelectorAll(".time, .time *")]
          .filter(
            (e) =>
              e instanceof HTMLElement &&
              !e.closest(".diagram, .time-plot, .time-low, .time-name") &&
              e.scrollWidth > e.clientWidth + 1 &&
              e.clientWidth,
          )
          .map((e) => e.className + ": " + e.textContent.slice(0, 40)),
      ),
      [],
      what,
    );
    assert.ok(
      await scroll.evaluate((e) => e.scrollWidth <= e.clientWidth),
      what + " scrolls sideways",
    );
    await shot(what);
  };
  await size(1394, 900);
  await enter();
  // It opens on the speed that was played most.
  assert.deepEqual(await page.locator(".time-top button").allInnerTexts(), [
    "Bullet\n1",
    "Blitz\n19",
    "Rapid\n10",
    "All\n30",
  ]);
  assert.equal(await speed("Blitz").getAttribute("aria-pressed"), "true");
  assert.equal(await slips.count(), 4);
  await picture("usual");
  const over = await scroll.evaluate((e) => e.scrollHeight - e.clientHeight);
  assert.ok(over <= 0, "The usual window is too low by " + over);
  await picture("usual-end", true);
  // The columns are as high as their numbers say, each against the tallest.
  const columns = await page
    .locator(".time-columns .me, .time-columns .foe")
    .evaluateAll((list) =>
      list.map((e) => [
        parseInt(e.innerText),
        e.querySelector("i").getBoundingClientRect().height,
      ]),
    );
  assert.equal(columns.length, 6);
  const tall = columns.reduce((a, b) => (b[1] > a[1] ? b : a));
  for (const [percent, height] of columns)
    assert.ok(
      Math.abs(height / tall[1] - percent / tall[0]) < 0.05,
      JSON.stringify(columns),
    );
  // The clock chart follows the mouse and the arrow keys.
  const field = page.locator(".time-field"),
    box = await field.boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
  const middle = +(await field.getAttribute("aria-valuenow"));
  assert.ok(middle > 10 && middle < 18, "Move " + middle);
  await field.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(+(await field.getAttribute("aria-valuenow")), middle + 1);
  await page.keyboard.press("Home");
  assert.equal(await field.getAttribute("aria-valuenow"), "1");
  await page.keyboard.press("End");
  assert.equal(
    await field.getAttribute("aria-valuenow"),
    await field.getAttribute("aria-valuemax"),
  );
  await scroll.evaluate((e) => e.scrollTo(0, 0));
  await shot("hover");
  await field.blur();
  // Every size of the window, and every speed.
  await size(1044, 681);
  await picture("small");
  await picture("small-end", true);
  // The longest move and the longest name still fit.
  await page.evaluate(() => {
    for (const e of document.querySelectorAll(
      ".time-slips b, .time-longest b, .time-name",
    ))
      e.lastChild.data = e.matches("b")
        ? "103… dxe1=Q+"
        : "A_name_as_long_as_they_get_30";
  });
  await picture("long");
  await picture("long-end", true);
  await speed("All").click();
  await speed("Blitz").click();
  await size(1920, 1080);
  await picture("large");
  for (const name of ["Rapid", "All", "Bullet"]) {
    await speed(name).click();
    await picture(name.toLowerCase());
    assert.ok(!/NaN|undefined|Infinity/.test(await scroll.innerText()));
  }
  // One bullet game is no habit.
  await page.locator(".time-few", { hasText: "Two more games" }).waitFor();
  assert.equal(await page.locator(".time-course, .time-paces").count(), 0);
  // Nothing moves for a person who asked for that.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await speed("Rapid").click();
  await page.locator(".time-course").waitFor();
  assert.deepEqual(
    await page.evaluate(() =>
      document
        .getAnimations()
        .map((a) => a.animationName)
        .filter((n) => n?.startsWith("time-")),
    ),
    [],
  );
  await page.emulateMedia({ reducedMotion: null });
  await speed("Bullet").click();
  await size(1044, 681);
  await picture("bullet-small");
  await size(1394, 900);
  // A rushed mistake opens the game at that move.
  await speed("All").click();
  await button("Show all").click();
  const count = +(await page.locator(".time-rushed em").innerText());
  assert.ok(count > 8);
  assert.equal(await slips.count(), count);
  await picture("all-open");
  const name = await slips.nth(1).getAttribute("aria-label"),
    san = name.match(/\s(\S+) against/)[1];
  await slips.nth(1).click();
  await page.locator(".move.on", { hasText: san }).first().waitFor();
  await shot("opened");
  // Practice asks for exactly these moves, the worst one first.
  await enter();
  await speed("Rapid").click();
  const first = (await slips.first().getAttribute("aria-label")).split(
    " against ",
  );
  await button("Practice").click();
  await page.locator(".solve").waitFor();
  await page.getByText(first[1]).first().waitFor();
  await shot("practice");
  // A bar of the lowest clocks leads to its game as well.
  await enter();
  await page.locator(".time-low button").first().click();
  await page.locator(".move.on").first().waitFor();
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
    await page.locator(".home").waitFor();
    await enter();
  };
  // A bot is no opponent to be held against.
  await change("bots");
  await page.locator(".time-course").waitFor();
  assert.equal(await page.locator(".time .foe").count(), 0);
  await picture("bots");
  await picture("bots-end", true);
  // One review is too little for a word of praise.
  await change("one");
  await page.locator(".time-few .ring", { hasText: "1/3" }).waitFor();
  await picture("one-review");
  await change("reviews");
  await page.locator(".time-course").waitFor();
  assert.equal(await page.locator(".time-paces, .time-longest").count(), 0);
  await page.locator(".time-few .ring", { hasText: "0/3" }).waitFor();
  await picture("no-reviews");
  // The button leads to the newest of these games, not to the last one seen.
  const newest = (
    await page.locator(".time-low button").last().getAttribute("aria-label")
  ).split(",")[0];
  await page.locator(".time-few .primary").click();
  await page.locator(".player", { hasText: newest }).first().waitFor();
  await shot("review");
  await enter();
  await change("clocks");
  await page.locator(".time-none").waitFor();
  await shot("no-clocks");
  await size(1044, 681);
  await shot("no-clocks-small");
  await button("Play a bot").click();
  await page.locator(".time-none").waitFor({ state: "detached" });
}
