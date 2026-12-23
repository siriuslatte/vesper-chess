// The Overview and the Week of the Progress room: the chart with its filters,
// a week with games and training, and what both show before the first game.
import { season } from "../../tests/season.ts";
const now = new Date(),
  monday = now.getDate() - ((now.getDay() + 6) % 7);
/** A day of this month's calendar as the app saves it, in local time. */
const key = (date) => {
  const d = new Date(now.getFullYear(), now.getMonth(), date, 12),
    two = (n) => String(n).padStart(2, "0");
  return [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join("-");
};
const none = {
  puzzles: 0,
  fixes: 0,
  endgames: 0,
  openings: 0,
  reviews: 0,
  drills: 0,
};
// Last week: puzzles on three days, other training on two of them. The
// Sunday before it holds the rating the week began with.
export const start = {
  season: true,
  storage: {
    puzzles: JSON.stringify({
      rating: 1286,
      played: 60,
      days: {
        [key(monday - 8)]: [1240, 9, 3],
        [key(monday - 7)]: [1229, 8, 4],
        [key(monday - 5)]: [1268, 12, 2],
        [key(monday - 2)]: [1286, 10, 4],
      },
      themes: {},
    }),
    activity: JSON.stringify({
      [key(monday - 8)]: { ...none, puzzles: 12 },
      [key(monday - 7)]: { ...none, puzzles: 12, endgames: 1, fixes: 5 },
      [key(monday - 5)]: { ...none, puzzles: 14, openings: 3, reviews: 1 },
      [key(monday - 2)]: { ...none, puzzles: 14 },
    }),
  },
};
const sizes = [
  [1044, 681, "small"],
  [1394, 900, "usual"],
  [1920, 1080, "large"],
];
export default async function check(t) {
  const { page, room, shot, size, assert } = t;
  const text = (at) => page.locator(at).first().innerText(),
    tab = (id) => page.locator('.insights [data-tab="' + id + '"]').click();
  /** Nothing is cut off, and no page is wider than the window. */
  const fits = async (what) =>
    assert.deepEqual(
      await page.evaluate(() => {
        const out = [],
          scroll = document.querySelector(".train-scroll");
        if (scroll.scrollWidth > scroll.clientWidth) out.push("page");
        for (const el of scroll.querySelectorAll(
          "b, strong, h2, button, select, p, .card, .trends-tip, .trends-tip > div",
        ))
          if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth)
            out.push(el.className + ": " + el.textContent.slice(0, 40));
        // The dates and numbers of the chart keep clear of each other.
        const marks = [...scroll.querySelectorAll(".trends-grid text")].map(
          (x) => [x.textContent, x.getBoundingClientRect()],
        );
        marks.forEach(([a, p], i) => {
          for (const [b, q] of marks.slice(i + 1))
            if (
              p.left < q.right &&
              q.left < p.right &&
              p.top < q.bottom &&
              q.top < p.bottom
            )
              out.push(a + " on " + b);
        });
        return out;
      }),
      [],
      what,
    );
  /** Pictures of a page in every size, each checked for cut text. */
  const pictures = async (what) => {
    for (const [w, h, name] of sizes) {
      await size(w, h);
      await page.waitForTimeout(450);
      await shot(what + "-" + name);
      await fits(what + " " + name);
      // Only the smallest window may need to scroll, and then only a little.
      const over = await page
        .locator(".train-scroll")
        .evaluate((e) => e.scrollHeight - e.clientHeight);
      assert.ok(over <= (w ? 0 : 40), what + " " + name + " by " + over);
    }
    await size(1394, 900);
  };
  await room("Progress");
  await page.locator(".trends-plot svg").waitFor();
  const dots = () => page.locator(".trends-dots circle").count();
  const games = season(),
    days = (n) =>
      games.filter(
        (g) =>
          g.date >=
          new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() - n + 1,
          ).getTime(),
      ).length;
  // The last 30 days come first, held against the 30 before.
  assert.equal(await dots(), days(30));
  assert.match(
    await text('[data-tile="games"] b'),
    new RegExp("^" + days(30) + "\\s"),
  );
  assert.ok((await page.locator(".trends-tiles .trends-delta").count()) >= 3);
  assert.equal(await page.locator(".trends-labels > div").count(), 11);
  await pictures("month");
  await page.getByRole("button", { name: "All", exact: true }).click();
  assert.equal(await dots(), 30);
  await pictures("all");
  // A point shows its game, and the same from the keyboard.
  const plot = page.locator(".trends-plot"),
    point = await page.locator(".trends-dots circle").nth(14).boundingBox();
  await page.mouse.move(point.x + point.width / 2, point.y + point.height / 2);
  await page.locator(".trends-tip .diagram").waitFor();
  await page.waitForTimeout(250);
  await shot("hover");
  await page.mouse.move(5, 5);
  await page.locator(".trends-tip").waitFor({ state: "detached" });
  await page.locator('[data-metric="accuracy"]').focus();
  await page.keyboard.press("Tab");
  while (!(await plot.evaluate((e) => e === document.activeElement)))
    await page.keyboard.press("Tab");
  await page.keyboard.press("End");
  const newest = await plot.getAttribute("aria-valuetext");
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(250);
  await shot("keyboard");
  assert.notEqual(await plot.getAttribute("aria-valuetext"), newest);
  assert.equal(await plot.getAttribute("aria-valuenow"), "29");
  await page.keyboard.press("Escape");
  // The other numbers.
  await page.locator('[data-metric="rating"]').click();
  await page.waitForTimeout(450);
  await shot("rating");
  await fits("rating");
  await page.locator('[data-metric="elo"]').click();
  assert.equal(await text('[data-metric="elo"]'), "Chess.com rating");
  assert.equal(await page.locator(".trends-pools button").count(), 3);
  await page.locator(".trends-pools button").nth(1).click();
  await page.waitForTimeout(450);
  await shot("site-rating");
  await fits("site rating");
  // Filters. There are no bots in these games, so none can be chosen.
  await page.locator('[data-metric="accuracy"]').click();
  assert.deepEqual(
    await page
      .locator(".trends-filters select")
      .evaluateAll((all) => all.map((s) => s.getAttribute("aria-label"))),
    ["Color", "Speed", "Opening"],
  );
  const whites = games.filter((g) => g.own === "White").length;
  await page.getByLabel("Color", { exact: true }).selectOption("white");
  await page.waitForFunction(
    (n) => document.querySelectorAll(".trends-dots circle").length === n,
    whites,
  );
  await page
    .getByLabel("Opening", { exact: true })
    .selectOption("Italian Game");
  await page.waitForTimeout(450);
  await shot("filtered");
  await fits("filtered");
  const italian = await dots();
  assert.ok(italian >= 3 && italian < whites);
  // A click on a point opens the game, and the way back finds the same view.
  await plot.focus();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.locator(".insights").waitFor({ state: "detached" });
  await room("Progress");
  await page.locator(".trends-plot svg").waitFor();
  assert.equal(await dots(), italian);
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.waitForFunction(
    () => document.querySelectorAll(".trends-dots circle").length === 30,
  );

  // The week. Last week has games on most days whatever day today is.
  await tab("week");
  await page.locator(".week-page").waitFor();
  assert.equal(await page.locator(".week-day").count(), 7);
  assert.equal(await page.locator(".week-day.today").count(), 1);
  assert.ok(await t.button("Week after").isDisabled());
  await pictures("week-now");
  // A week without a puzzle asks for one and draws no empty chart.
  assert.equal(await text(".week-none button"), "Solve puzzles");
  assert.equal(await page.locator(".week-solved").count(), 0);
  await t.button("Week before").click();
  await page.locator('[data-day="' + key(monday - 7) + '"]').waitFor();
  const last = games.filter(
    (g) =>
      g.date >=
        new Date(now.getFullYear(), now.getMonth(), monday - 7).getTime() &&
      g.date < new Date(now.getFullYear(), now.getMonth(), monday).getTime(),
  );
  assert.equal(
    await page.locator(".week-marks button").count(),
    last.length,
    "Every game of the week has its mark",
  );
  assert.deepEqual(
    (await page.locator(".week-puzzles .week-figures b").allInnerTexts()).map(
      (x) => x.replace(/\s+/g, " ").trim(),
    ),
    ["30", "10", "1286 46"],
  );
  assert.deepEqual(await page.locator(".week-work button b").allInnerTexts(), [
    "5",
    "1",
    "3",
    "1",
    "0",
  ]);
  await pictures("week-last");
  // The columns are as high as their numbers say, each against the tallest.
  const columns = await page
      .locator(".week-trend span")
      .evaluateAll((all) =>
        all.map((e) => [
          parseInt(e.innerText),
          e.querySelector("i").getBoundingClientRect().height,
        ]),
      ),
    judged = columns.filter(([n]) => n),
    tall = judged.reduce((a, b) => (b[1] > a[1] ? b : a));
  assert.ok(tall[1] > 40, JSON.stringify(columns));
  for (const [n, height] of judged)
    assert.ok(
      Math.abs(height / tall[1] - n / tall[0]) < 0.05,
      JSON.stringify(columns),
    );
  // The best game opens at its end, the most expensive move on the board.
  const played = await text(".week-move");
  await page.locator('[data-look="worst"]').click();
  await page.locator(".insights").waitFor({ state: "detached" });
  await page.waitForTimeout(500);
  await shot("moment");
  assert.ok(
    (await page.locator(".move.on").innerText()).includes(played.trim()),
  );
  // Nine weeks back there is the first game, and no way further.
  await room("Progress");
  await tab("week");
  let back = 0;
  while (!(await t.button("Week before").isDisabled()) && back < 20) {
    await t.button("Week before").click();
    back++;
  }
  assert.ok(back >= 9 && back <= 12);
  await page.waitForTimeout(300);
  await shot("week-first");
  await fits("first week");
  await t.button("This week").click();
  await page.locator(".week-day.today").waitFor();

  /** Starts again with only these games in the library. */
  const restart = async (list) => {
    await page.evaluate(async (list) => {
      const db = await new Promise((ok) => {
        const r = indexedDB.open("vesper", 1);
        r.onsuccess = () => ok(r.result);
      });
      await new Promise((ok) => {
        const tx = db.transaction("studies", "readwrite"),
          all = tx.objectStore("studies");
        all.clear();
        for (const s of list) all.put(s);
        tx.oncomplete = ok;
      });
      db.close();
    }, list);
    await page.reload();
    await room("Progress");
  };
  const sane = async () =>
    assert.ok(!/NaN|undefined|Infinity/.test(await text(".insights")));
  // Two reviewed games are too few for an average.
  await restart(games.slice(-2));
  await page.locator(".trends-plot svg").waitFor();
  assert.equal(await dots(), 2);
  assert.match(await text('[data-tile="accuracy"]'), /—/);
  assert.equal(await page.locator(".trends-line").count(), 0);
  await pictures("two");
  await sane();
  // Long names, a bot game from a set-up position, a game from a clock that
  // ran ahead, and a review that lacks the better move.
  const DAY = 86400000,
    odd = games.slice(-12).map((g) => ({
      ...g,
      pgn: g.pgn.replace(
        /\[(White|Black) "(?!Arden)[^"]+"/,
        '[$1 "The_Slow_Brown_Bear_Of_25"',
      ),
    })),
    worst = odd[10].report.rows.find((r) => r.loss > 0.1);
  worst.loss = 0.95;
  worst.best = { ...worst.best, pv: [] };
  odd[5].date = now.getTime() + 2 * DAY;
  await restart([
    ...odd,
    {
      ...games[0],
      id: "bot",
      date: Date.now(),
      source: undefined,
      report: undefined,
      match: { bot: "otter", side: "Black", result: "0-1" },
      pgn: '[White "Otter"]\n[Black "You"]\n[Result "0-1"]\n[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 Kd7 0-1',
    },
  ]);
  await page.locator(".trends-plot svg").waitFor();
  await pictures("odd");
  const box = await plot.boundingBox();
  for (const dot of await page.locator(".trends-dots circle").all()) {
    const at = await dot.boundingBox();
    assert.ok(at.x + at.width <= box.x + box.width, "Every point is inside");
  }
  await plot.focus();
  for (const key of ["End", "ArrowLeft"]) {
    await page.keyboard.press(key);
    await page.locator(".trends-tip").waitFor();
    await fits("the game under the pointer");
  }
  await shot("odd-tip");
  // Bots state no rating of a site, and nobody reviewed this game yet.
  await page.getByLabel("Opponent", { exact: true }).selectOption("bots");
  assert.match(await text(".trends-none"), /haven’t looked/);
  await page.locator('[data-metric="elo"]').click();
  assert.match(await text(".trends-none"), /No rating/);
  assert.equal(await text('[data-tile="games"] b'), "1");
  await shot("no-rating");
  await page.locator('[data-metric="accuracy"]').click();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await tab("week");
  await page.locator(".week-page").waitFor();
  await pictures("odd-week");
  await t.button("Week before").click();
  await page.locator(".week-page .outline").waitFor();
  await pictures("odd-week-before");
  await sane();
  // A short game says little. As long as another one has no review, nothing
  // is said about the whole week.
  const brief = (g) => ({
      ...g,
      report: {
        ...g.report,
        rows: g.report.rows
          .slice(0, 10)
          .map((r) => ({ ...r, loss: 0, label: "Best" })),
      },
    }),
    bare = ({ report, ...g }) => g;
  assert.ok(last.length > 1);
  for (const [list, says, name] of [
    [[brief(last[0]), ...last.slice(1).map(bare)], /haven’t seen all/, "part"],
    [last.map(brief), /Only short games that week/, "short"],
  ]) {
    await restart(list);
    await tab("week");
    await t.button("Week before").click();
    await page.locator(".week-wide").waitFor();
    assert.match(await text(".week-wide"), says);
    if (name === "part") await t.button("Mate in 1").waitFor();
    await page.waitForTimeout(450);
    await shot(name + "-week");
    await fits(name + " week");
  }
  // Games without a review have their rating at the site, and a way on.
  await restart(games.map(({ report, ...g }) => g));
  await page.locator(".trends-plot svg").waitFor();
  assert.deepEqual(
    await page
      .locator("[data-metric]")
      .evaluateAll((all) => all.map((b) => b.dataset.metric)),
    ["elo"],
  );
  await pictures("unseen");
  await sane();
  await tab("week");
  await t.button("Week before").click();
  await page.locator(".week-say").waitFor();
  await pictures("unseen-week");
  await sane();
  await t.button("Review a game").click();
  await page.locator(".insights").waitFor({ state: "detached" });
  // Before the first game both pages still have something to offer.
  await page.evaluate(() => {
    for (const k of ["puzzles", "activity", "me"]) localStorage.removeItem(k);
  });
  await restart([]);
  await t.button("Play a bot").waitFor();
  await pictures("empty");
  await tab("week");
  await page.locator(".week-page").waitFor();
  assert.ok(await t.button("Week before").isDisabled());
  // Each button offers something else.
  await t.button("Play a bot").waitFor();
  await t.button("Mate in 1").waitFor();
  await pictures("empty-week");
  await sane();
}
