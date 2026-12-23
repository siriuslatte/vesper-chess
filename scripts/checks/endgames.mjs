// The list of endgames by kind and level, and a study whose other side has a
// line of its own.
import { readFileSync } from "node:fs";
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
  const cards = page.locator(".endgame-grid button"),
    kind = (name) =>
      page.locator(".endgame-kind").filter({ has: page.getByText(name) });
  /** Nothing sticks out of the window, of a card or of a button. */
  const fits = async (at) =>
    assert.deepEqual(
      await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            ".train-scroll, .openings-head, .endgame-top > button, .endgame-grid button, .endgame-grid b, .endgame-kind b, .endgame-next b, .endgame-facts, .sides button",
          ),
        ]
          .filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth)
          .map((e) => e.className + ": " + e.textContent.slice(0, 60)),
      ),
      [],
      at,
    );
  /** A picture once the list has faded in and the pieces stand. */
  const picture = async (what) => {
    await page.waitForFunction(() =>
      // The robot never stops blinking.
      document
        .getAnimations()
        .every(
          (a) =>
            a.playState !== "running" ||
            a.effect.getTiming().iterations === Infinity,
        ),
    );
    await shot(what);
  };
  await room("Endgames");
  await cards.first().waitFor();
  const total = await cards.count();
  assert.ok(total >= 45);
  assert.match(
    await page.locator(".level").innerText(),
    new RegExp("8 / " + total),
  );
  assert.match(await kind("Checkmates").innerText(), /4 \/ 6/);
  for (const [name, w, h] of [
    ["small", 1060, 720],
    ["usual", 1394, 900],
    ["large", 1920, 1080],
  ]) {
    await size(w, h);
    // The smallest window gives the page a few pixels more than asked for.
    await page.waitForFunction((x) => Math.abs(innerWidth - x) < 40, w);
    await fits(name);
    await picture("list-" + name);
    await page.locator(".train-scroll").evaluate((e) => {
      e.scrollTop = e.scrollHeight;
    });
    await picture("list-" + name + "-end");
    await page.locator(".train-scroll").evaluate((e) => {
      e.scrollTop = 0;
    });
  }
  await size(1394, 900);
  // A card keeps its color under the pointer, the one on top too.
  for (const css of [
    ".endgame-next",
    ".endgame-kind",
    ".endgame-grid button",
  ]) {
    const card = page.locator(css).first(),
      color = () =>
        card.evaluate((e) => {
          const s = getComputedStyle(e);
          return s.backgroundColor + s.backgroundImage;
        });
    const calm = await color();
    await card.hover();
    await page.waitForFunction(
      (css) =>
        getComputedStyle(document.querySelector(css)).transform !== "none",
      css,
    );
    await page.waitForTimeout(250);
    assert.equal(await color(), calm, css);
  }
  // A level stands together instead of one card in each row.
  for (const level of ["Club", "Advanced", "Master", "First steps"]) {
    await button(level).click();
    assert.deepEqual(await page.locator(".endgame-group h2").allInnerTexts(), [
      level,
    ]);
    await fits(level);
    await picture(level.toLowerCase().replace(" ", "-"));
  }
  // Then one kind of it. A kind without such lessons is off.
  assert.ok(await kind("Rook endings").isDisabled());
  assert.equal(
    await page.locator('.endgame-grid [title="First steps"]').count(),
    await cards.count(),
  );
  await kind("Pawn endings").click();
  assert.deepEqual(await page.locator(".endgame-group h2").allInnerTexts(), [
    "Pawn endings",
  ]);
  assert.equal(
    await page.locator(".endgame-next b").innerText(),
    "The rook pawn",
    "the first of these that is not learned",
  );
  await picture("filter");
  await button("Club").click();
  assert.equal(await page.locator(".endgame-group").count(), 1);
  assert.equal(
    await page.locator(".endgame-next b").innerText(),
    "The opposition",
  );
  await picture("club-pawns");
  await button("All").click();
  await kind("Pawn endings").click();
  assert.equal(await cards.count(), total);
  // The rook gives itself room, and the other side takes the pawn at once.
  const card = page.locator("[data-lesson=skewer]");
  await card.click();
  await page.locator(".say h3").getByText("White to win").waitFor();
  await picture("lesson");
  const asked = requests.length;
  for (const m of tables.skewer.filter((_, i) => i % 2 === 0)) await move(m);
  await page.locator(".say h3").getByText("That’s won").waitFor();
  assert.match(await page.locator(".strip").innerText(), /Rxa7\s+2\. Rh7\+/);
  assert.ok(requests.length > asked, "the tablebase judged the moves");
  await picture("done");
  // Back in the list, the same card is in sight and says so.
  await button("All endgames").click();
  await card.getByText("Learned").waitFor();
  assert.ok(
    await card.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return (
        document.activeElement === e && r.top > 0 && r.bottom <= innerHeight
      );
    }),
  );
  await picture("back");
  // The first card on the page is the next one along the way.
  await page.locator(".train-scroll").evaluate((e) => {
    e.scrollTop = 0;
  });
  const next = page.locator(".endgame-next");
  const title = await next.locator("b").innerText();
  await next.focus();
  await page.keyboard.press("Enter");
  await page.locator(".lesson-title h2").getByText(title).waitFor();
  // From there the list opens at the top, not at the card before it.
  await button("All endgames").click();
  await next.waitFor();
  assert.deepEqual(
    await page.evaluate(() => [
      document.querySelector(".train-scroll").scrollTop,
      document.activeElement.className,
    ]),
    [0, "endgame-next"],
  );
  // Nothing is recorded for this study, so Stockfish judges it. It sees only
  // half of the win here, which has to be enough to tell the moves apart.
  await page.locator("[data-lesson=saavedra]").click();
  await page.locator(".lesson-title h2").getByText("Saavedra").waitFor();
  await move("c6c7");
  await move("b6c5");
  await page.locator(".verdict.wrong").getByText("Kc5 lets the win").waitFor();
  for (const m of ["b6b5", "b5b4", "b4b3"]) await move(m);
  await page.locator(".strip").getByText("Rd3+").waitFor();
  assert.equal(await page.locator(".verdict.wrong").count(), 0);
  await size(1060, 720);
  await picture("study");
  assert.deepEqual(
    await page.evaluate(() =>
      [...document.querySelectorAll(".lesson-title h2, .lesson-panel")]
        .filter((e) => e.scrollWidth > e.clientWidth + 1)
        .map((e) => e.className),
    ),
    [],
  );
  // With every lesson learned, the first one to come back leads the way.
  await button("All endgames").click();
  await size(1394, 900);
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
  await room("Endgames");
  await page
    .locator(".level")
    .getByText(total + " / " + total)
    .waitFor();
  assert.match(await next.innerText(), /The Lucena position[^]*Repeat/);
  await picture("all");
}
