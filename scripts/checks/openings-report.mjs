// The Openings page of the Progress room: the list, the board where the known
// moves end, the weak spots and the ways out of it to practice.
import { misfits } from "../test-window.mjs";
export const start = { season: true };
/** A game without a review. */
const game = ([moves, result, head = ""], n) => {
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
};
/** A few of them: most end as soon as the opponent leaves. */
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
].map(game);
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
  await page.locator(".stage").waitFor();
}
// The first one is what the smallest window leaves for the page.
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
export default async function check(t) {
  const { page, room, button, shot, size, assert } = t;
  const flat = (text) => text.replace(/\s+/g, " ").trim(),
    line = async (at) => flat(await at.innerText()),
    all = async (at) => (await at.allInnerTexts()).map(flat),
    titles = (at) => at.evaluateAll((list) => list.map((e) => e.title)),
    group = (name) => page.getByRole("group", { name, exact: true }),
    act = (name) =>
      page.locator(".acts").getByRole("button", { name, exact: true }),
    side = (name) =>
      group("Color").getByRole("button", { name: RegExp("^" + name) }),
    title = page.locator(".say h1"),
    words = page.locator(".say p"),
    arrows = page.locator(".board .arrow"),
    // The openings, and the variations of the one that is open.
    rows = group("Openings").getByRole("button"),
    first = rows.first(),
    parts = group("Openings").locator("button:not([aria-expanded])"),
    // Who left the known moves, with which ones, and which one is chosen.
    left = (who) => page.getByTitle(who + " left book", { exact: true }),
    turns = (who) => page.locator('[title="' + who + ' left book"] ~ button'),
    chosen = page.locator('.exits [aria-pressed="true"]'),
    columns = page
      .getByRole("list", { name: "Moves on which the book ended", exact: true })
      .getByRole("listitem"),
    spots = group("Weak spots").getByRole("button", { name: /, better / }),
    spot = spots.first(),
    // The move on the board of a review.
    now = page.locator('.scroller .move[aria-current="step"]');
  const show = async () => {
    await room("Progress");
    await group("Progress")
      .getByRole("button", { name: "Openings", exact: true })
      .click();
  };
  /** Everything is in sight, and no name of an opening ends in dots. */
  const whole = async (what) => {
    await page.waitForTimeout(150);
    assert.deepEqual(await page.evaluate(misfits), [], what);
    assert.deepEqual(
      await page
        .locator(".entry > b")
        .evaluateAll((list) =>
          list
            .filter((e) => e.scrollWidth > e.clientWidth + 1)
            .map((e) => e.textContent),
        ),
      [],
      what + ": cut names",
    );
    await shot(what);
  };
  /** And that whatever the size of the window. */
  const fits = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await whole(what + "-" + w);
    }
    await size(1440, 900);
  };
  /** The list of a color, without and with the variations of its first one. */
  const both = async (what, count) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      assert.equal(await parts.count(), 0);
      await whole(what + "-" + w);
      await first.click();
      assert.equal(await parts.count(), count);
      await whole(what + "-variations-" + w);
      await first.click();
    }
    await size(1440, 900);
  };
  await size(1044, 681);
  await show();
  // The list holds every game of the side, the most played opening first.
  await first.waitFor();
  assert.match(await line(first), /^67% Italian Game 6 games ?\d\d\.\d$/);
  assert.equal(await line(side("White")), "White 16");
  // Its variations would push the last openings out of the smallest window.
  assert.equal(await first.getAttribute("aria-expanded"), "false");
  assert.equal(await parts.count(), 0);
  assert.ok(
    await group("Openings").evaluate((e) => e.scrollHeight <= e.clientHeight),
    "Every opening is in sight",
  );
  // Two games are too few for a score or an accuracy.
  assert.equal(
    (await all(rows)).find((x) => x.includes("Scand")),
    "Scandinavian Defense 2 won",
  );
  await both("white", 4);
  await first.click();
  // Another turn of the same opening, then the ones the opponent left.
  await turns("You").nth(1).click();
  assert.deepEqual(await titles(chosen), ["5. e5, better O-O"]);
  assert.equal(await line(words), "You left book with 5. e5. O-O is better.");
  assert.ok((await page.locator(".board .piece").count()) > 20);
  assert.equal(await arrows.count(), 2);
  await turns("They").first().click();
  assert.equal(await page.locator(".strip b").count(), 1);
  // Both answers were good, so none has a better one beside it.
  assert.deepEqual(await titles(turns("They")), ["4. O-O", "4. d4"]);
  assert.equal(
    await line(words),
    "They left book with 3... Qf6, and you played 4. O-O. Nothing wrong with it.",
  );
  assert.equal(await arrows.count(), 1);
  await fits("they-leave");
  // One variation narrows the board and, when asked, the weak spots.
  await parts.first().click();
  assert.equal(await line(title), "Two Knights Defense");
  await act("Weak spots").click();
  await spot.waitFor();
  assert.equal(await spots.count(), 12);
  await fits("weak-spots");
  const only = page.getByRole("switch", { name: "Only Two Knights Defense" });
  assert.equal(await only.getAttribute("aria-checked"), "false");
  await only.click();
  assert.equal(await only.getAttribute("aria-checked"), "true");
  const fewer = await spots.count();
  assert.ok(fewer > 0 && fewer < 12, "Weak spots: " + fewer);
  await act("Openings").click();
  // The first click goes back to the whole opening, the second one closes it.
  await first.click();
  assert.equal(await line(title), "Italian Game");
  await first.click();
  assert.equal(await parts.count(), 0);
  // Black has a list, a board and weak spots of its own. "Queen’s Gambit
  // Accepted" and "Declined" can be told apart in the smallest window as well.
  await side("Black").click();
  assert.match(await line(first), /^57% Caro-Kann Defense 7 games ?\d\d\.\d$/);
  assert.equal(
    await page
      .locator(".board [data-square]")
      .first()
      .getAttribute("data-square"),
    "h1",
  );
  await both("black", 6);
  // A weak spot opens its game at that move.
  await act("Weak spots").click();
  await spot.click();
  const name = await spot.getAttribute("aria-label"),
    [, number, dots, san] = name.match(/^(\d+)(\.\.\.|\.) (\S+), better /),
    ply = 2 * number - (dots === "..." ? 1 : 2);
  await act("Open game").click();
  await now.filter({ hasText: san }).waitFor();
  await shot("game");
  // Coming back finds the same side and the same position again.
  await show();
  assert.equal(await side("Black").getAttribute("aria-pressed"), "true");
  assert.equal(await spot.getAttribute("aria-label"), name);
  assert.equal(await spot.getAttribute("aria-current"), "true");
  await act("Openings").click();
  assert.match(await line(first), /^57% Caro-Kann Defense /);
  // Practice starts with exactly this position, and there is no other.
  await act("Weak spots").click();
  await button("Practice this one").click();
  await page
    .locator(".told", {
      hasText: `You played ${number}${dots} ${san} against `,
    })
    .waitFor();
  const task = await page.locator("[data-task]").getAttribute("data-task");
  assert.ok(task.endsWith(":" + ply), task);
  assert.equal(
    await line(
      group("Ways to train").getByRole("button", { name: "Your mistakes" }),
    ),
    "Your mistakes 1 left",
  );
  await shot("practice");
  await show();
  const family = await spot.locator(".flow").innerText();
  await button("Train line").click();
  await page
    .locator(".stage.openings.variation .say h1", { hasText: family })
    .waitFor();
  await shot("train");
  // The same positions in several games.
  await rewrite(page, "repeat");
  await show();
  await first.waitFor();
  const [often] = await titles(turns("You")),
    [, move, times] = often.match(/^(\d+\. \S+), better \S+, ([2-9]) times$/),
    told = await line(words);
  assert.ok(
    told.startsWith("You left book " + times + " times with " + move + ". "),
    told,
  );
  await fits("repeated");
  // The columns of the chart are as high as their numbers say.
  for (const [who, at] of [
    ["You", 1],
    ["They", 2],
  ]) {
    await left(who).click();
    await columns.first().waitFor();
    // Once they stand still.
    await page.waitForFunction(() =>
      document.getAnimations().every((a) => a.playState !== "running"),
    );
    const found = await columns.evaluateAll(
        (list, at) =>
          list.map((e) => ({
            n: +e
              .querySelector("[title]")
              .title.match(/^Move \d: you (\d+), opponent (\d+)$/)[at],
            says: e.querySelector("small b").textContent,
            height: e.querySelector("i")?.getBoundingClientRect().height || 0,
          })),
        at,
      ),
      high = found.reduce((a, b) => (b.n > a.n ? b : a));
    assert.ok(high.height > 40);
    for (const c of found) {
      assert.equal(c.says, c.n ? String(c.n) : "—");
      assert.ok(
        Math.abs(c.height - (high.height * c.n) / high.n) < 2,
        who + ": " + JSON.stringify(found),
      );
    }
    assert.equal(
      await line(left(who)),
      who + " " + found.reduce((s, c) => s + c.n, 0),
    );
  }
  await fits("book-ended");
  await act("Weak spots").click();
  assert.match(await line(spot.locator(".note")), /^[2-9] times$/);
  assert.match(
    await line(words),
    /^\S+ is better\. You went wrong here in all [2-9] games\.$/,
  );
  await fits("repeated-weak-spots");
  // Games without a review have results and known moves, but no weak spots.
  const numbers = async () =>
    assert.doesNotMatch(
      await page.locator(".stage").innerText(),
      /NaN|undefined|Infinity/,
    );
  await rewrite(page, "unreviewed");
  await show();
  await first.waitFor();
  await numbers();
  await fits("unreviewed");
  await act("Weak spots").click();
  await act("Review a game").waitFor();
  assert.equal(await spots.count(), 0);
  await numbers();
  await fits("unreviewed-weak-spots");
  // Without games there are openings to begin with.
  await rewrite(page, "none");
  await show();
  await act("Play a bot").waitFor();
  assert.ok(
    (await group("Openings to begin with").getByRole("button").count()) > 3,
  );
  await fits("none");
  // Of these three the opponent left two, but only the third has a turn of the
  // student to look at. One has no result, so there are too few for a score.
  await rewrite(page, "none", few);
  await show();
  await first.waitFor();
  assert.deepEqual(await all(rows), [
    "King’s Knight Opening 3 games",
    "Main line 2 games",
    "Normal Variation 1 lost",
    "Queen’s Gambit 1 drawn",
  ]);
  // A list this short has room for the variations from the start.
  assert.equal(await first.getAttribute("aria-expanded"), "true");
  assert.equal(await line(left("You")), "You 1");
  assert.equal(await line(left("They")), "They 2");
  const [shown] = await titles(chosen);
  assert.match(shown, /^3\. Na3, usual \S+$/);
  assert.deepEqual(await titles(turns("You")), [shown]);
  assert.equal(await turns("They").count(), 0);
  await fits("few");
  // On which move those two ended is there to see all the same.
  await left("They").click();
  assert.deepEqual(await titles(chosen), ["They left book"]);
  assert.equal(await line(words), "They left book 2 times, on move 2.");
  // Nobody left the known moves of this one, so there is nothing to choose.
  await rows.filter({ hasText: "Queen’s Gambit" }).click();
  await page
    .getByRole("heading", { name: "Queen’s Gambit", exact: true })
    .waitFor();
  assert.equal(await line(words), "This game never left book.");
  assert.equal(await chosen.count(), 0);
  assert.ok(await left("You").isDisabled());
  assert.ok(await left("They").isDisabled());
  assert.equal(await columns.count(), 0);
  await fits("nobody-left");
  // With one more win there is a score. The game without a result is missing
  // from its colors: two and one are left.
  await rewrite(page, "", [game(["1. e4 e5 2. Nf3 a5", "1-0"], few.length)]);
  await show();
  await first.waitFor();
  assert.equal(await line(first), "67% King’s Knight Opening 4 games");
  const score = first.locator(".lead");
  assert.equal(await score.getAttribute("title"), "2 won, 1 lost");
  const [won, lost] = await score
    .locator("i")
    .evaluateAll((list) => list.map((e) => e.getBoundingClientRect().width));
  assert.ok(Math.abs(won / lost - 2) < 0.05, won + " and " + lost);
  await shot("score");
}
