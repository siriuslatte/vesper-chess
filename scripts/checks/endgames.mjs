// The list of endgames by kind and level, and a study whose other side has a
// line of its own.
import { readFileSync } from "node:fs";
import { misfits } from "../test-window.mjs";
const tables = JSON.parse(
  readFileSync(
    new URL("../../tests/fixtures/tablebase.json", import.meta.url),
    "utf8",
  ),
);
const DAY = 86400000,
  known = (due) => ({ box: 2, due: Date.now() + due, runs: 2, clean: 1 });
export const start = {
  season: true,
  storage: {
    endgames: JSON.stringify({
      queen: known(9 * DAY),
      rooks: known(5 * DAY),
      rook: known(3 * DAY),
      "not-queen": known(4 * DAY),
      square: known(2 * DAY),
      catch: known(6 * DAY),
      sixth: { box: 1, due: Date.now(), runs: 1, clean: 0 },
      front: known(DAY),
      "fifth-rank": known(DAY),
    }),
  },
  serve(url, res) {
    if (url.pathname !== "/tablebase") return false;
    const found =
      tables.positions[url.searchParams.get("fen").replaceAll("_", " ")];
    if (!found) res.statusCode = 404;
    res.end(JSON.stringify(found || {}));
    return true;
  },
};
// The first one is what the smallest window leaves for the page.
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
export default async function check({
  page,
  room,
  button,
  move,
  shot,
  size,
  requests,
  assert,
}) {
  const rows = page.locator("[data-lesson]"),
    row = (id) => page.locator("[data-lesson=" + id + "]"),
    list = page.locator(".endgames .scroller"),
    headings = list.locator("h3"),
    kinds = page.getByRole("group", { name: "Kind", exact: true }),
    kind = (name) => kinds.getByRole("button", { name, exact: true }),
    level = page.getByLabel("Level", { exact: true }),
    learned = page.getByTitle("Lessons played without a mistake"),
    title = page.locator(".say h1"),
    says = (text) => page.locator(".say h1", { hasText: text }).waitFor(),
    go = page.locator(".acts .go"),
    // Beside a lesson: its name, the moves, and how far its kind is.
    lesson = (name) => page.getByText(name, { exact: true }).waitFor(),
    moves = page.getByRole("group", { name: "Moves", exact: true }),
    score = page.locator(".say .score"),
    standing = page.locator(".endgames .entry", { hasText: "Rook endings" }),
    others = page
      .getByRole("group", { name: /^Rook endings, / })
      .getByRole("button");
  /**
   * Everything is in sight, whatever the size of the window. `part` is how far
   * down the list is, from 0 to 1.
   */
  const fits = async (what, part) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      if (part !== undefined)
        await list.evaluate((e, part) => {
          e.scrollTop = part * e.scrollHeight;
        }, part);
      await page.waitForTimeout(150);
      assert.deepEqual(await page.evaluate(misfits), [], what + " at " + w);
      await shot(what + "-" + w);
    }
    await size(1440, 900);
  };
  /** One group without a heading: what is chosen above names it. */
  const alone = async (name, of) => {
    assert.equal(await headings.count(), 0);
    assert.equal(await level.locator("option:checked").textContent(), name);
    assert.deepEqual(
      await kinds.locator('[aria-pressed="true"]').allInnerTexts(),
      of ? [of] : [],
    );
    const found = await rows.evaluateAll((all) =>
      all.map((e) => e.getAttribute("aria-label").split(", ")[1]),
    );
    assert.ok(found.length, name);
    assert.deepEqual([...new Set(found)], [name]);
  };
  /** The lesson whose row has the focus, and whether all of it is in sight. */
  const focused = () =>
    page.evaluate(() => {
      const e = document.activeElement,
        r = e.getBoundingClientRect(),
        // The row with the level covers what scrolls below it.
        [top, all] = [e.parentElement.firstElementChild, e.parentElement].map(
          (x) => x.getBoundingClientRect(),
        );
      return [
        e.dataset.lesson,
        r.top > top.bottom - 2 && r.bottom < all.bottom + 2,
      ];
    });
  await room("Learn");
  await button("Endgames").click();
  // The next one along the way is on the board, and its kind is listed.
  await says("The rook pawn");
  assert.equal(await kind("Pawns").getAttribute("aria-pressed"), "true");
  await fits("open");
  // What is chosen keeps its ink under the pointer. The rest answers it.
  for (const [what, keeps] of [
    [kind("Pawns"), true],
    [row("rook-pawn"), true],
    [kind("Rooks"), false],
    [row("square"), false],
    [go, false],
  ]) {
    const color = () =>
      what.evaluate((e) => getComputedStyle(e).backgroundColor);
    await page.mouse.move(5, 5);
    const calm = await color();
    await what.hover();
    assert.equal((await color()) === calm, keeps, String(what));
  }
  // A second click on the kind lists all of them.
  await kind("Pawns").click();
  await headings.first().waitFor();
  const total = await rows.count();
  assert.ok(total >= 45);
  assert.equal(await learned.innerText(), "8 of " + total + " learned");
  assert.equal(
    await kind("Checkmates").getAttribute("title"),
    "Checkmates, 4 of 6 learned",
  );
  await fits("list", 0);
  await fits("list-end", 1);
  // A level stands together instead of under the heading of each kind.
  for (const name of ["Club", "Advanced", "Master", "First steps"]) {
    await level.selectOption({ label: name });
    await alone(name);
    assert.match(
      await learned.innerText(),
      new RegExp("^\\d+ of " + (await rows.count()) + " learned$"),
    );
    await fits(name.toLowerCase().replace(" ", "-"));
  }
  // Then one kind of it. A kind without such lessons is off.
  assert.ok(await kind("Rooks").isDisabled());
  await kind("Pawns").click();
  await alone("First steps", "Pawns");
  assert.equal(
    await title.innerText(),
    "The rook pawn",
    "the first of these that is not learned",
  );
  await fits("filter");
  await level.selectOption({ label: "Club" });
  await alone("Club", "Pawns");
  assert.equal(await title.innerText(), "The opposition");
  await fits("club-pawns");
  await level.selectOption({ label: "All levels" });
  await kind("Pawns").click();
  await headings.first().waitFor();
  assert.equal(await rows.count(), total);
  assert.deepEqual(
    (await headings.allInnerTexts()).map((x) =>
      x.replace(/\s*\d+ of \d+$/, ""),
    ),
    [
      "Checkmates",
      "Pawn endings",
      "Rook endings",
      "Queen endings",
      "Minor pieces",
      "Your games",
    ],
  );
  // The first click puts a lesson on the board, the second one opens it.
  await row("skewer").click();
  await says("Rook in front of the pawn");
  assert.deepEqual(
    await page
      .locator(".board [data-square]:has(.piece)")
      .evaluateAll((all) => all.map((e) => e.dataset.square).sort()),
    ["a2", "a7", "a8", "f7", "h1"],
  );
  await row("skewer").click();
  await lesson("Rook in front of the pawn, Club");
  await says("White to win");
  assert.match(await standing.innerText(), /^1 of 12\s+Rook endings$/);
  // Slips are only counted from the first one on.
  assert.equal(await score.count(), 0);
  // A square for each of its kind. The one for this lesson leads nowhere.
  assert.equal(await others.count(), 12);
  assert.deepEqual(
    await others.evaluateAll((all) =>
      all.filter((e) => e.disabled).map((e) => e.title),
    ),
    ["Rook in front of the pawn"],
  );
  await fits("lesson");
  // The rook gives itself room, and the other side takes the pawn at once.
  const asked = () =>
    requests.filter((r) => r.url.pathname === "/tablebase").length;
  const earlier = asked();
  for (const m of tables.skewer.filter((_, i) => i % 2 === 0)) await move(m);
  await says("That’s won");
  assert.match(await moves.innerText(), /Rxa7\s+2\.\s+Rh7\+/);
  assert.ok(asked() > earlier, "the tablebase judged the moves");
  assert.equal(
    await page.locator(".say p").innerText(),
    "Without a single slip. It comes back tomorrow.",
  );
  assert.match(await standing.innerText(), /^2 of 12\s+Rook endings$/);
  await fits("done");
  // Back in the list, the same row is in sight and says so.
  await page.getByTitle("All endgames").click();
  await row("skewer").locator("svg").waitFor();
  assert.match(await row("skewer").getAttribute("aria-label"), /, Learned$/);
  assert.deepEqual(await focused(), ["skewer", true]);
  await shot("back");
  // Arrows walk through the list, and the focus goes along.
  await page.keyboard.press("ArrowDown");
  await says("Trade the rooks");
  assert.deepEqual(await focused(), ["trade", true]);
  await page.keyboard.press("ArrowUp");
  await says("Rook in front of the pawn");
  // A move on the board begins the lesson that stands there.
  await move("a8h8");
  await moves.getByText("Rxa7").waitFor();
  await page.keyboard.press("Escape");
  // Another kind begins with the next one along the way.
  await kind("Pawns").click();
  await button("Start The rook pawn, First steps, Draw").focus();
  await page.keyboard.press("Enter");
  await lesson("The rook pawn, First steps");
  // From there the list opens at the top and with this one, not with the one
  // before it.
  await page.getByTitle("All endgames").click();
  await row("rook-pawn").waitFor();
  assert.deepEqual(await focused(), ["rook-pawn", true]);
  assert.equal(await list.evaluate((e) => e.scrollTop), 0);
  // Nothing is recorded for this study, so Stockfish judges it. It sees only
  // half of the win here, which has to be enough to tell the moves apart.
  await kind("Rooks").click();
  await row("saavedra").click();
  await go.click();
  await lesson("Saavedra’s study, Master");
  await page.getByText("No connection. Stockfish judges the moves.").waitFor();
  const places = () =>
    Promise.all(
      [moves, standing].map((x) =>
        x.evaluate((e) => e.getBoundingClientRect().top),
      ),
    );
  const before = await places();
  await move("c6c7");
  await moves.getByText("Rd6+").waitFor();
  assert.deepEqual(await places(), before, "The first moves push nothing down");
  await move("b6c5");
  await page.locator(".verdict.wrong").getByText("Kc5 lets the win").waitFor();
  assert.equal(await score.innerText(), "1 slip");
  for (const m of ["b6b5", "b5b4", "b4b3"]) await move(m);
  await moves.getByText("Rd3+").waitFor();
  assert.equal(await page.locator(".verdict.wrong").count(), 0);
  await fits("study");
  // With every lesson learned, the first one to come back leads the way.
  await page.keyboard.press("Escape");
  await kind("Rooks").click();
  await headings.first().waitFor();
  assert.equal(await rows.count(), total);
  await page.evaluate((day) => {
    const ids = [...document.querySelectorAll("[data-lesson]")].map(
      (e) => e.dataset.lesson,
    );
    localStorage.setItem(
      "endgames",
      JSON.stringify(
        Object.fromEntries(
          ids.map((id, i) => [
            id,
            {
              box: 3,
              due: Date.now() + (id === "lucena" ? 1 : 2 + i) * day,
              runs: 3,
              clean: 3,
            },
          ]),
        ),
      ),
    );
  }, DAY);
  await room("Learn");
  await page
    .getByText(total + " of " + total + " learned", { exact: true })
    .waitFor();
  assert.equal(await title.innerText(), "The Lucena position");
  assert.equal(await go.innerText(), "Repeat");
  await fits("all");
}
