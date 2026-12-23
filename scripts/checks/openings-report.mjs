// The Openings page of the Progress room: the list, the board where the known
// moves end, the weak spots and the ways out of it to practice.
export const start = { season: true };
/** A few games without a review: most end as soon as the opponent leaves. */
const few = [
  ["1. e4 e5 2. Nf3 a5", "1-0"],
  ["1. e4 e5 2. Nf3 h5", "*"],
  ["1. e4 e5 2. Nf3 Nc6 3. Na3 a5 4. Bc4", "0-1"],
  ["1. d4 d5 2. c4", "1/2-1/2"],
  // One from a position of its own, which belongs to no opening.
  [
    "1. Kd2 Kd7",
    "*",
    '[Opening "Endgame"]\n[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n',
  ],
].map(([moves, result, head = ""], n) => {
  const pgn =
    '[White "Arden"]\n[Black "Birch"]\n[Result "' +
    result +
    '"]\n' +
    head +
    "\n" +
    moves +
    " " +
    result;
  return {
    id: "few-" + n,
    pgn,
    original: pgn,
    saved: [],
    attempts: [],
    date: Date.now() - n * 1e6,
    own: "White",
  };
});
/** Changes the saved games and starts the window again. */
async function rewrite(page, change, more = []) {
  await page.evaluate(
    async ([change, more]) => {
      const db = await new Promise((ok, fail) => {
        const r = indexedDB.open("vesper", 1);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error);
      });
      await new Promise((ok, fail) => {
        const tx = db.transaction("studies", "readwrite"),
          store = tx.objectStore("studies"),
          all = store.getAll();
        all.onsuccess = () => {
          for (const g of all.result) {
            if (change === "repeat" && g.report)
              // The same opening moves again and again, as in a real library.
              for (let n = 1; n <= g.id.length % 3; n++)
                store.put({ ...g, id: g.id + "-" + n, date: g.date - n * 1e7 });
            if (change === "unreviewed") store.put({ ...g, report: undefined });
            if (change === "none") store.delete(g.id);
          }
          for (const g of more) store.put(g);
        };
        tx.oncomplete = ok;
        tx.onabort = () => fail(tx.error);
      });
      db.close();
    },
    [change, more],
  );
  await page.reload();
  await page.locator(".home").waitFor();
}
export default async function check(t) {
  const { page, room, button, shot, size, assert } = t;
  const show = async () => {
    await room("Progress");
    await page.locator('.insights [data-tab="openings"]').click();
  };
  const texts = (css) => page.locator(css).allInnerTexts(),
    /** Nothing may stick out of its box or bring a scrollbar of its own. */
    tight = async (what) => {
      const wide = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            ".repertoire button, .repertoire-line b, .repertoire-side, .repertoire-side h3, .repertoire-list, .train-scroll",
          ),
        ]
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.className + ": " + e.textContent.slice(0, 40)),
      );
      assert.deepEqual(wide, [], what);
      const side = await page.evaluate(() => {
        const box = document.querySelector(".repertoire-side"),
          last = box.lastElementChild.getBoundingClientRect();
        return last.bottom - box.getBoundingClientRect().bottom;
      });
      assert.ok(Math.abs(side) <= 1, what + ": the side is off by " + side);
    };
  await size(1044, 681);
  await show();
  await page.locator(".repertoire .board").waitFor();
  // The list holds every game of the side, the most played opening first.
  const first = page.locator(".repertoire-line").first(),
    parts = page.locator(".repertoire-line.part");
  assert.match(await first.innerText(), /^Italian Game\s+6\s+67%\s+\d\d\.\d$/);
  // Its variations would push the last openings out of the smallest window.
  assert.equal(await first.getAttribute("aria-expanded"), "false");
  assert.equal(await parts.count(), 0);
  assert.ok(
    await page
      .locator(".repertoire-rows")
      .evaluate((e) => e.scrollHeight <= e.clientHeight),
    "Every opening is in sight",
  );
  // Two games are too few for a score or an accuracy.
  assert.match(
    (await texts(".repertoire-line")).find((x) => /^Scand/.test(x)),
    /^Scandinavian Defense\s+2\s*$/,
  );
  assert.equal(await page.locator(".repertoire-spot").count(), 12);
  for (const [w, h] of [
    [1044, 681],
    [1920, 1080],
    [1394, 900],
  ]) {
    await size(w, h);
    await tight("White at " + w);
    await shot("white-" + w);
    await first.click();
    assert.equal(await parts.count(), 4);
    await tight("White with its variations at " + w);
    await first.click();
  }
  await first.click();
  await shot("variations");
  // Another turn of the same opening, then the ones the opponent left.
  const board = () =>
    page.locator(".repertoire-board .piece").evaluateAll((all) => all.length);
  await page.locator(".repertoire-exits button").nth(1).click();
  assert.match(
    await page.locator('.repertoire-exits [aria-pressed="true"]').innerText(),
    /^5\. e5\s+O-O\s*$/,
  );
  assert.ok((await board()) > 20);
  await page.locator(".repertoire-who button").nth(1).click();
  assert.equal(await page.locator(".repertoire-moves .left").count(), 1);
  // Both answers were good, so none has a better one beside it.
  assert.equal(await page.locator(".repertoire-exits button").count(), 2);
  assert.equal(await page.locator(".repertoire-exits .played").count(), 0);
  await shot("they-leave");
  // One variation narrows the board and, when asked, the weak spots.
  await parts.first().click();
  assert.equal(
    await page.locator(".repertoire-side h3").innerText(),
    "Two Knights Defense",
  );
  await button("Two Knights Defense").click();
  assert.ok((await page.locator(".repertoire-spot").count()) < 12);
  await page.locator(".repertoire-line").first().click();
  await page.locator(".repertoire-line").first().click();
  assert.equal(await parts.count(), 0);
  // Black has a list, a board and weak spots of its own.
  await page.locator(".repertoire-list .sides button").nth(1).click();
  assert.match(await first.innerText(), /^Caro-Kann Defense\s+7\s+57%/);
  assert.equal(
    await page
      .locator(".repertoire-board [data-square]")
      .first()
      .getAttribute("data-square"),
    "h1",
  );
  await tight("Black");
  await shot("black");
  // "Queen's Gambit Accepted" and "Declined" can be told apart in the
  // smallest window as well.
  await size(1044, 681);
  await tight("Black in the smallest window");
  await shot("black-small");
  await first.click();
  assert.equal(await parts.count(), 6);
  await tight("Black with its variations");
  await size(1394, 900);
  // A weak spot opens its game at that move.
  const spot = page.locator(".repertoire-spot").first(),
    played = await spot.locator(".played").innerText();
  await spot.locator(".repertoire-look").click();
  await page.locator("main .board").waitFor();
  assert.ok(
    (await page.locator(".move.on").first().innerText()).includes(
      played.trim().replace(/^\d+(…|\.) /, ""),
    ),
  );
  await shot("game");
  // Coming back finds the same side again.
  await show();
  assert.match(await first.innerText(), /^Caro-Kann Defense/);
  // Practice starts with exactly this position.
  await spot.getByRole("button", { name: "Practice" }).click();
  const san = played.trim().split(" ").at(-1);
  await page.getByText("You played " + san + " on move").waitFor();
  await shot("practice");
  await show();
  const family = await spot.locator("small").first().innerText();
  await spot.getByRole("button", { name: "Train line" }).click();
  await page.locator(".lesson-title").waitFor();
  assert.ok((await page.locator(".lesson-title").innerText()).includes(family));
  await shot("train");
  // The same positions in several games.
  await rewrite(page, "repeat");
  await show();
  await page.locator(".repertoire .board").waitFor();
  await tight("repeated games");
  assert.match((await texts(".repertoire-exits b"))[0], /^[2-9]×$/);
  assert.match((await texts(".repertoire-spot .often"))[0], /^[2-9] games$/);
  // The bars of the chart are as high as their numbers say.
  const bars = await page
    .locator(".repertoire-depth > div")
    .evaluateAll((all) =>
      all.map((e) => ({
        n: e.title
          .match(/you (\d+), opponent (\d+)/)
          .slice(1)
          .reduce((s, x) => s + +x, 0),
        height: [...e.querySelectorAll("i")].reduce(
          (s, i) => s + i.getBoundingClientRect().height,
          0,
        ),
      })),
    );
  const high = bars.reduce((a, b) => (b.n > a.n ? b : a));
  assert.ok(high.height > 40);
  for (const b of bars)
    assert.ok(Math.abs(b.height - (high.height * b.n) / high.n) < 2);
  await shot("repeated");
  // Games without a review have results and known moves, but no weak spots.
  await rewrite(page, "unreviewed");
  await show();
  await page.locator(".repertoire .board").waitFor();
  assert.equal(await page.locator(".repertoire-spot").count(), 0);
  await button("Review a game").waitFor();
  assert.doesNotMatch(
    await page.locator(".repertoire").innerText(),
    /NaN|undefined|Infinity/,
  );
  await shot("unreviewed");
  // Without games there are openings to begin with.
  await rewrite(page, "none");
  await show();
  await button("Play a bot").waitFor();
  assert.ok(
    (await page.locator(".repertoire-none .courses button").count()) > 3,
  );
  await shot("none");
  // Of these three the opponent left two, but only the third has a turn of the
  // student to look at.
  await rewrite(page, "none", few);
  await show();
  await page.locator(".repertoire .board").waitFor();
  assert.match(await first.innerText(), /^King's Knight Opening\s+3\s*$/);
  // A list this short has room for the variations from the start.
  assert.equal(await first.getAttribute("aria-expanded"), "true");
  assert.deepEqual(
    await page
      .locator(".repertoire-who button")
      .evaluateAll((all) =>
        all.map((e) => [
          e.innerText.match(/\d+/)[0],
          e.getAttribute("aria-pressed"),
          e.disabled,
        ]),
      ),
    [
      ["1", "true", false],
      ["2", "false", true],
    ],
  );
  assert.match(
    await page.locator(".repertoire-exits button").innerText(),
    /^3\. Na3\s+\S+\s*$/,
  );
  // The game without a result is missing from the bars: two and one are left.
  const [whole, part] = await page
    .locator(".repertoire-bar")
    .evaluateAll((all) => all.map((e) => e.getBoundingClientRect().width));
  assert.ok(Math.abs(whole / part - 2) < 0.05, whole + " and " + part);
  await tight("a few games");
  await shot("few");
  // Nobody left the known moves of this one, so there is nothing to choose.
  await page.locator(".repertoire-line", { hasText: "Queen's Gambit" }).click();
  await page.getByRole("heading", { name: "Queen's Gambit" }).waitFor();
  assert.equal(
    await page.locator('.repertoire-who [aria-pressed="true"]').count(),
    0,
  );
  assert.equal(await page.locator(".repertoire-depth").isVisible(), false);
  await tight("nobody left");
  await shot("nobody-left");
}
