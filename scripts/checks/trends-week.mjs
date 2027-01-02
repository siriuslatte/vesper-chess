// The Overview and the Week of the Progress room: every number with its
// picture, the filters and the games behind the points, a week with games and
// training, and what both pages show before the first game.
import { season } from "../../tests/season.ts";
import { misfits } from "../test-window.mjs";
const DAY = 86400000,
  now = new Date(),
  monday = now.getDate() - ((now.getDay() + 6) % 7),
  /** The first moment of a day, counted on from the first of this month. */
  day = (date) => new Date(now.getFullYear(), now.getMonth(), date).getTime(),
  /** The day of a moment as the app saves it, in local time. */
  dayOf = (time) => new Date(time).toLocaleDateString("sv"),
  key = (date) => dayOf(day(date));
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
// The first one is what the smallest window leaves for the page. Whatever
// needs only one size goes on in the last one.
const sizes = [
  [1044, 681],
  [1920, 1032],
  [3440, 1392],
  [1440, 900],
];
const tag = (g, name) => g.pgn.match(RegExp("\\[" + name + ' "([^"]*)"'))[1],
  foe = (g) => tag(g, g.own === "White" ? "Black" : "White"),
  /** How a game went for the student, in the word of the app. */
  went = (g) => {
    const result = tag(g, "Result");
    if (result === "1/2-1/2") return "Drew";
    return (result === "1-0") === (g.own === "White") ? "Won" : "Lost";
  };
/**
 * Runs in the page and names what misfits lets pass: names that end in "…" or
 * stick out of their square, and words of a chart that run into each other.
 */
function crowded() {
  const found = [
      ...document.querySelectorAll(
        ".rows :is(b, .note), .head h2, .filters span, .columns small, .tip > div",
      ),
    ]
      .filter((e) => e.scrollWidth > e.clientWidth + 1)
      .map((e) => "too wide: " + e.innerText.replace(/\s+/g, " ")),
    words = [...document.querySelectorAll(".squares > small")].map((e) => {
      const range = document.createRange();
      range.selectNodeContents(e);
      return [e.innerText, range.getBoundingClientRect()];
    });
  words.forEach(([a, p], i) => {
    for (const [b, q] of words.slice(i + 1))
      if (
        p.left < q.right &&
        q.left < p.right &&
        p.top < q.bottom &&
        q.top < p.bottom
      )
        found.push(a + " on " + b);
  });
  return found;
}
export default async function check(t) {
  const { page, room, button, shot, size, assert } = t;
  const flat = (text) => text.replace(/\s+/g, " ").trim(),
    line = async (at) => flat(await at.first().innerText()),
    all = async (at) => (await at.allInnerTexts()).map(flat),
    titles = (at) => at.evaluateAll((list) => list.map((e) => e.title)),
    press = (key) => page.keyboard.press(key),
    group = (name) => page.getByRole("group", { name, exact: true }),
    /** One of a few that stand beside each other. */
    option = (label, name) =>
      group(label).getByRole("button", { name, exact: true }),
    act = (name) =>
      page.locator(".acts").getByRole("button", { name, exact: true }),
    /** The columns of a chart. */
    columns = (name) =>
      page.getByRole("list", { name, exact: true }).getByRole("listitem"),
    title = page.locator(".say h1"),
    words = page.locator(".say p"),
    review = page.locator(".stage.review"),
    chosen = async (at) =>
      assert.equal(await at.getAttribute("aria-current"), "true"),
    /** The game that was opened last. */
    recent = () => page.evaluate(() => localStorage.getItem("recent"));
  /** Everything is in sight, and no number is missing its value. */
  const whole = async (what) => {
    assert.deepEqual(await page.evaluate(misfits), [], what);
    assert.deepEqual(await page.evaluate(crowded), [], what);
    assert.doesNotMatch(
      await page.locator(".stage").innerText(),
      /NaN|undefined|Infinity/,
      what,
    );
  };
  /** And that in every window, with a picture of the smallest. */
  const pictures = async (what, states) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      for (const [name, choose] of Object.entries(states)) {
        await choose();
        await page.evaluate(
          () =>
            new Promise((ok) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => setTimeout(ok)),
              ),
            ),
        );
        const at = [what, name, w].join("-");
        await whole(at);
        if (w === 1044) await shot(at);
      }
    }
  };

  // The Overview: a row for each number, and the chosen one on the squares.
  const plot = page.locator(".plot"),
    dots = plot.locator(".dots:not(.here) > circle"),
    tip = plot.locator(".tip"),
    said = () => plot.getAttribute("aria-valuetext"),
    tile = (id) => page.locator('[data-tile="' + id + '"]');
  /** Chooses a number, and one of its pictures when it has several. */
  const number = (id, view) => async () => {
    await tile(id).click();
    if (view)
      await page
        .locator(".views")
        .getByRole("button", { name: view, exact: true })
        .click();
  };
  const numbers = {
    blitz: number("elo", "Blitz 1237"),
    rapid: number("elo", "Rapid 1220"),
    rating: number("rating"),
    accuracy: number("accuracy", "Games"),
    phases: async () => {
      await number("accuracy", "Phases")();
      // Their numbers come a moment later.
      await columns("Accuracy, phases")
        .filter({ hasText: /^\d/ })
        .nth(2)
        .waitFor();
    },
    colors: number("accuracy", "Colors"),
    speeds: number("accuracy", "Speeds"),
    score: number("score"),
    games: number("games"),
    blunders: number("blunders"),
    moves: number("moves", "All moves"),
    mistakes: number("moves", "Mistakes"),
  };
  /** Every number of these games, each with its first picture. */
  const tiles = async () =>
    Object.fromEntries(
      (
        await page
          .locator("[data-tile]")
          .evaluateAll((list) => list.map((e) => e.dataset.tile))
      ).map((id) => [id, number(id)]),
    );
  const games = season(),
    whites = games.filter((g) => g.own === "White").length;
  // No picture is to show a column on its way.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await room("Progress");
  await plot.locator("svg").waitFor();
  await chosen(tile("elo"));
  // The last 30 days come first, held against the 30 before.
  const list = await all(page.locator("[data-tile]"));
  assert.equal(list.length, 7);
  for (const [i, like] of [
    /^1237 Chess\.com rating Blitz −75$/,
    /^\d{3,4} Game rating [+−]\d+$/,
    /^\d\d\.\d Accuracy [+−]\d+\.\d$/,
    /^70% Score \+10$/,
    /^15 Games \+5$/,
    /^0\.9 Blunders per game \+0\.6$/,
    /^30 Moves per game$/,
  ].entries())
    assert.match(list[i], like);
  await pictures("month", numbers);
  await numbers.accuracy();
  assert.equal(await dots.count(), 15);
  assert.match(
    await line(words),
    /^10 won, 1 drawn, 4 lost\. The best was against \w+, with \d\d\.\d\.$/,
  );
  await numbers.score();
  assert.deepEqual(await all(columns("Score")), [
    "10 Won",
    "1 Drawn",
    "4 Lost",
  ]);
  await numbers.games();
  const played = (await all(columns("Games"))).map(parseFloat);
  assert.equal(played.length, 8);
  assert.equal(
    played.reduce((a, b) => a + b),
    15,
  );
  // All mistakes stand in one column beside the good moves, or have their own.
  await numbers.moves();
  const good = await all(columns("Moves per game"));
  assert.match(good.pop(), /^[\d.]+ Mistakes$/);
  await numbers.mistakes();
  assert.deepEqual(
    [...good, ...(await all(columns("Moves per game")))].map(
      (bar) => bar.match(/^<?[\d.]+ (\w+)$/)[1],
    ),
    [
      "Brilliant",
      "Great",
      "Tricky",
      "Book",
      "Best",
      "Excellent",
      "Good",
      "Inaccuracy",
      "Mistake",
      "Miss",
      "Blunder",
    ],
  );
  // Up and Down go through the numbers and stop at both ends.
  await tile("elo").click();
  for (const [key, id] of [
    ["ArrowUp", "elo"],
    ["ArrowDown", "rating"],
    ["ArrowDown", "accuracy"],
    ["ArrowDown", "score"],
    ["ArrowDown", "games"],
    ["ArrowDown", "blunders"],
    ["ArrowDown", "moves"],
    ["ArrowDown", "moves"],
    ["ArrowUp", "blunders"],
  ]) {
    await press(key);
    await chosen(tile(id));
  }
  await option("Range", "All").click();
  await pictures("all", {
    blitz: numbers.blitz,
    rating: numbers.rating,
    accuracy: numbers.accuracy,
    phases: numbers.phases,
    speeds: numbers.speeds,
    games: numbers.games,
  });
  assert.equal(await line(tile("score")), "65% Score");
  assert.equal(await line(tile("games")), "30 Games");
  assert.equal(await line(tile("blunders")), "0.7 Blunders per game");
  // Each kind of game has a rating of its own.
  for (const [kind, n, row] of [
    ["Bullet 1147", 1, "1147 Chess.com rating Bullet"],
    ["Rapid 1220", 10, "1220 Chess.com rating Rapid −73"],
    ["Blitz 1237", 19, "1237 Chess.com rating Blitz +116"],
  ]) {
    await number("elo", kind)();
    assert.equal(await dots.count(), n);
    assert.equal(await line(tile("elo")), row);
  }

  // A point shows its game, and the same from the keyboard.
  await numbers.accuracy();
  assert.equal(await dots.count(), 30);
  const point = await dots.nth(14).boundingBox(),
    spot = [point.x + point.width / 2, point.y + point.height / 2];
  await page.mouse.move(...spot);
  await tip.locator(".diagram").waitFor();
  const card = await line(tip);
  assert.match(card, /^\d\d\.\d Lost against Heath 1173 Italian Game: /);
  await whole("hover");
  await shot("hover");
  await page.mouse.move(5, 5);
  await tip.waitFor({ state: "detached" });
  // It is the first thing below the header, and begins with the newest game.
  await button("Settings").focus();
  await press("Tab");
  assert.ok(await plot.evaluate((e) => e === document.activeElement));
  await tip.waitFor();
  const newest = await said();
  assert.match(newest, /^\w{3} \d+, won against Cole, \d\d\.\d$/);
  await press("End");
  assert.equal(await said(), newest);
  await press("ArrowLeft");
  assert.notEqual(await said(), newest);
  assert.equal(await plot.getAttribute("aria-valuenow"), "29");
  await whole("keyboard");
  await shot("keyboard");
  await press("Home");
  for (let i = 0; i < 14; i++) await press("ArrowRight");
  assert.equal(await line(tip), card);
  await press("Escape");
  await tip.waitFor({ state: "detached" });
  // A click opens the game, and the way back finds the same number again.
  await page.mouse.click(...spot);
  await review.waitFor();
  assert.equal(await recent(), games[14].id);
  await room("Progress");
  await chosen(tile("accuracy"));
  assert.equal(await dots.count(), 30);

  // Filters. There are no bots in these games, so none can be chosen.
  const filter = (name) => page.getByLabel(name, { exact: true });
  assert.deepEqual(
    await page
      .locator(".filters select")
      .evaluateAll((list) => list.map((e) => e.getAttribute("aria-label"))),
    ["Color", "Speed", "Opening"],
  );
  await filter("Color").selectOption("white");
  assert.equal(await dots.count(), whites);
  await filter("Opening").selectOption("Italian Game");
  const italian = await dots.count();
  assert.ok(italian >= 3 && italian < whites, String(italian));
  await pictures("filtered", { accuracy: numbers.accuracy });
  // Enter opens the game of the point, and the filters are still set after it.
  await plot.focus();
  await press("End");
  const name = await said();
  await press("Enter");
  await review.waitFor();
  const id = await recent(),
    opened = games.find((g) => g.id === id);
  assert.equal(opened.own, "White");
  assert.ok(name.includes(" against " + foe(opened) + ", "), name);
  await room("Progress");
  await chosen(tile("accuracy"));
  assert.equal(await dots.count(), italian);
  await button("Clear").click();
  assert.equal(await dots.count(), 30);

  // The week. Last week has games on most days whatever day today is.
  const rows = page.locator(".rows .entry"),
    row = (name) => rows.filter({ has: page.getByText(name, { exact: true }) }),
    days = page.locator("[data-day]"),
    today = days.filter({ hasText: "Today" }),
    week = async () => {
      await room("Progress");
      await option("Progress", "Week").click();
    };
  /** Every row of a week that has a picture. */
  const weekly = async () =>
    Object.fromEntries(
      (await all(page.locator(".rows .entry:enabled > b")))
        // Without a puzzle in the week this one leads to them.
        .filter((name) => name !== "Puzzles")
        .map((name) => [
          name.toLowerCase().replaceAll(" ", "-"),
          () => row(name).click(),
        ]),
    );
  await week();
  assert.equal(await days.count(), 7);
  assert.equal(await today.count(), 1);
  assert.equal(await today.getAttribute("data-day"), key(now.getDate()));
  assert.ok(await button("Week after").isDisabled());
  await pictures("week-now", await weekly());
  // A week without a puzzle asks for one.
  assert.equal(await line(row("Puzzles")), "Puzzles Solve puzzles");
  await row("Puzzles").click();
  await page.locator(".stage.puzzles").waitFor();
  await week();
  await rows.first().click();
  await button("Week before").click();
  await page.locator('[data-day="' + key(monday - 7) + '"]').waitFor();
  const last = games.filter(
      (g) => g.date >= day(monday - 7) && g.date < day(monday),
    ),
    count = (word) => last.filter((g) => went(g) === word).length;
  for (let i = 0; i < 7; i++)
    assert.deepEqual(
      (await titles(days.nth(i).locator(".game"))).map((name) =>
        name.replace(/, accuracy \d\d\.\d$/, ""),
      ),
      last
        .filter((g) => dayOf(g.date) === key(monday - 7 + i))
        .map((g) => went(g) + " against " + foe(g)),
      "Every game of the week has its mark",
    );
  assert.equal(
    await line(row("Games")),
    last.length +
      " Games " +
      [
        [count("Won"), "won"],
        [count("Drew"), "drawn"],
        [count("Lost"), "lost"],
      ]
        .filter(([n]) => n)
        .map((part) => part.join(" "))
        .join(", "),
  );
  assert.equal(
    await line(row("Days trained")),
    new Set([
      ...[monday - 7, monday - 5, monday - 2].map(key),
      ...last.map((g) => dayOf(g.date)),
    ]).size + " of 7 Days trained",
  );
  // A day says what was done on it.
  await days.first().getByRole("button").first().click();
  assert.match(await line(title), /^Monday, \w+ \d+$/);
  assert.match(
    await line(words),
    /(^|\. )Training: 12 puzzles, 5 own mistakes and 1 endgame\.$/,
  );
  await pictures("week-last", {
    ...(await weekly()),
    monday: async () => {
      await rows.first().click();
      await days.first().getByRole("button").first().click();
    },
  });
  await row("Puzzles solved").click();
  assert.equal(await line(row("Puzzles solved")), "30 Puzzles solved 1286 +46");
  assert.equal(await line(title), "30 solved, 10 failed");
  assert.equal(await line(words), "Your puzzle rating went from 1240 to 1286.");
  assert.deepEqual(await titles(columns("Puzzles by day").locator("[title]")), [
    "Mon: 8 solved, 4 failed",
    "Tue: 0 solved, 0 failed",
    "Wed: 12 solved, 2 failed",
    "Thu: 0 solved, 0 failed",
    "Fri: 0 solved, 0 failed",
    "Sat: 10 solved, 4 failed",
    "Sun: 0 solved, 0 failed",
  ]);
  // A week without a puzzle shows its days and draws no empty chart.
  await act("This week").click();
  await today.waitFor();
  assert.equal(await columns("Puzzles by day").count(), 0);
  await chosen(rows.first());
  await button("Week before").click();
  await row("Days trained").click();
  assert.deepEqual(await titles(columns("Training").locator("[title]")), [
    "Puzzles 40",
    "Mistakes 5",
    "Endgames 1",
    "Openings 3",
    "Reviews 1",
    "Exercises 0",
  ]);
  // The columns are as high as their numbers say, each against the tallest.
  await row("Accuracy").click();
  const bars = await columns("Accuracy by week").evaluateAll((list) =>
      list.map((e) => [
        parseInt(e.innerText),
        e.querySelector("i")?.getBoundingClientRect().height,
      ]),
    ),
    judged = bars.filter(([n]) => n),
    tall = judged.reduce((a, b) => (b[1] > a[1] ? b : a));
  assert.equal(bars.length, 6);
  assert.ok(tall[1] > 40, JSON.stringify(bars));
  for (const [n, height] of judged)
    assert.ok(
      Math.abs(height / tall[1] - n / tall[0]) < 0.05,
      JSON.stringify(bars),
    );
  // Enter does what the yellow field says, also after a click on a row: the
  // mistakes it counts and no others.
  await rows.first().click();
  const [, mistakes] = (await line(page.locator(".acts .go"))).match(
    /^Practice these (\d+)$/,
  );
  await press("Enter");
  assert.equal(
    await line(
      group("Ways to train").locator(".entry", { hasText: "Your mistakes" }),
    ),
    "Your mistakes " + mistakes + " left",
  );

  // The most expensive move opens on the board, the best game at its end.
  const arrows = () =>
    page
      .locator(".board .arrow")
      .evaluateAll((list) => list.map((e) => e.dataset.tone));
  /** The pieces on the board, from the top left. */
  const position = () =>
    page
      .locator(".board")
      .first()
      .evaluate((board) =>
        [...board.querySelectorAll("[data-square]")]
          .map(
            (s) =>
              s.dataset.square +
              (s.querySelector(".piece")?.getAttribute("src").slice(-60) || ""),
          )
          .join(),
      );
  await week();
  await row("Most expensive move").click();
  const [, , san, rival] = (await line(title)).match(
    /^\d+\.(\.\.)? (\S+) against (\w+)$/,
  );
  assert.deepEqual(await arrows(), ["best", "threat"]);
  assert.match(await line(words), /^\S+ is better\. Played on \w+day\.$/);
  const span = await line(page.locator(".head h2"));
  await act("Open game").click();
  await review.waitFor();
  const at = await line(page.locator('.scroller .move[aria-current="step"]'));
  assert.ok(at.startsWith(san), at + " and not " + san);
  const worst = await recent();
  assert.ok(last.some((g) => g.id === worst && foe(g) === rival));
  await shot("moment");
  await week();
  await chosen(row("Most expensive move"));
  assert.equal(await line(page.locator(".head h2")), span);
  await row("Best game").click();
  const end = await position();
  await act("Open game").click();
  await review.waitFor();
  assert.equal(await position(), end);
  const best = await recent();
  assert.ok(last.some((g) => g.id === best));

  // Weeks back there is the first game, and no way further.
  await week();
  await act("This week").click();
  let weeks = 0;
  while (day(monday - 7 * weeks) > games[0].date) weeks++;
  assert.ok(weeks > 9 && weeks < 13);
  for (let i = 0; i < weeks; i++) await button("Week before").click();
  assert.ok(await button("Week before").isDisabled());
  await pictures("week-first", { games: () => rows.first().click() });
  await act("This week").click();
  await today.waitFor();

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
  // Two reviewed games are too few for an average.
  await restart(games.slice(-2));
  await number("accuracy")();
  assert.equal(await dots.count(), 2);
  assert.equal(await line(tile("accuracy")), "— Accuracy");
  assert.equal(await plot.locator(".trend").count(), 0);
  await pictures("two", await tiles());

  // Long names, a bot game from a set-up position, a game from a clock that
  // ran ahead, and a review that lacks the better move.
  const odd = structuredClone(games.slice(-12));
  for (const g of odd)
    g.pgn = g.pgn.replace(
      /\[(White|Black) "(?!Arden)[^"]+"/,
      '[$1 "The_Slow_Brown_Bear_Of_25"',
    );
  const broken = odd[10].report.rows.find((r) => r.white && r.loss > 0.1);
  broken.loss = 0.95;
  broken.best.pv = [];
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
  await number("accuracy")();
  assert.equal(await dots.count(), 12);
  await pictures("odd", await tiles());
  await number("accuracy")();
  assert.equal(
    await plot.evaluate((plot) => {
      const { right } = plot.getBoundingClientRect();
      return [...plot.querySelectorAll(".dots > circle")].filter(
        (dot) => dot.getBoundingClientRect().right > right,
      ).length;
    }),
    0,
    "Every point is inside",
  );
  await plot.focus();
  for (const [w, h] of sizes) {
    await size(w, h);
    // The pointer would take the card with it.
    await page.mouse.move(w - 5, 5);
    for (const key of ["End", "ArrowLeft"]) {
      await press(key);
      await tip.waitFor();
      await whole(["card", key, w].join("-"));
    }
    if (w === 1044) await shot("card-" + w);
  }
  // Bots state no rating of a site, and nobody reviewed this game yet.
  await filter("Opponent").selectOption("bots");
  assert.equal(await line(title), "I haven’t looked at these games yet");
  await number("elo")();
  assert.equal(await line(title), "No rating in these games");
  assert.match(await line(tile("games")), /^1 Game$/);
  await pictures("bots", {
    elo: number("elo"),
    accuracy: number("accuracy"),
  });
  await button("Clear").click();
  await option("Progress", "Week").click();
  await pictures("odd-week", await weekly());
  await button("Week before").click();
  await pictures("odd-week-before", await weekly());
  // The costliest move cannot be drawn, so the next one is on the board.
  if (odd[10].date >= day(monday)) await act("This week").click();
  await row("Most expensive move").click();
  assert.deepEqual(await arrows(), ["best", "threat"]);
  assert.match(await line(words), /^\S+ is better\. Played on \w+day\.$/);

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
  for (const [name, list, says] of [
    [
      "part",
      [brief(last[0]), ...last.slice(1).map(bare)],
      "I haven’t seen all of these games yet",
    ],
    ["short", last.map(brief), "Only short games that week"],
  ]) {
    await restart(list);
    await option("Progress", "Week").click();
    await button("Week before").click();
    assert.equal(await line(title), says);
    if (name === "part") await button("Mate in 1").waitFor();
    await pictures(name + "-week", { games: () => rows.first().click() });
  }

  // Games without a review have their rating at the site, and a way on.
  await restart(games.map(bare));
  await plot.locator("svg").waitFor();
  assert.deepEqual(
    await page
      .locator("[data-metric]")
      .evaluateAll((list) => list.map((e) => e.dataset.metric)),
    ["elo"],
  );
  await pictures("unseen", await tiles());
  await option("Progress", "Week").click();
  await button("Week before").click();
  assert.equal(await line(title), "I haven’t seen these games yet");
  await pictures("unseen-week", await weekly());
  await rows.first().click();
  await act("Review a game").click();
  await review.waitFor();
  assert.equal(await recent(), last.at(-1).id);
  // Its review ends with the page, and saves nothing any more.
  await room("Progress");

  // Before the first game both pages still have something to offer.
  await page.evaluate(() => {
    for (const k of ["puzzles", "activity", "me"]) localStorage.removeItem(k);
  });
  await restart([]);
  await act("Play a bot").waitFor();
  assert.equal(await line(title), "No games yet");
  await pictures("empty", { overview: () => {} });
  await option("Progress", "Week").click();
  assert.ok(await button("Week before").isDisabled());
  // Each button offers something else.
  await act("Play a bot").waitFor();
  await button("Mate in 1").waitFor();
  assert.equal(await line(row("Puzzles")), "Puzzles Solve your first");
  await pictures("empty-week", await weekly());
}
