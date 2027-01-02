// The list of moves in a review: the time beside each move, the student's own
// lines below it, and moves typed on the keyboard.
import { misfits } from "../test-window.mjs";
export const start = { season: true };
export default async function check(t) {
  const { page, review, button, move, shot, size, errors, assert } = t;
  await review("season-14");
  await page.locator(".acts .go").click();
  const moves = page.locator(".scroller .move"),
    lines = page.locator(".scroller .beside"),
    typed = page.locator(".board .typed"),
    on = page.locator('.scroller [aria-current="step"]');
  await moves.first().waitFor();
  // The clock starts to tell with the second move of each side.
  const times = await moves.evaluateAll((all) =>
    all.map((x) => x.querySelector("time")?.textContent),
  );
  assert.deepEqual(times.slice(0, 2), [undefined, undefined]);
  assert.ok(times.filter(Boolean).length > times.length * 0.8, String(times));
  assert.ok(
    times.every((x) => !x || /^(\d+s|\d+:\d\d|\d+h\d\d)$/.test(x)),
    String(times),
  );
  assert.ok(await page.locator('.move > [data-pace="long"]').count());
  /** The list keeps to its place, however narrow that is. */
  const fits = async (what) => {
    for (const [w, h] of [
      [1044, 681],
      [1366, 700],
      [1394, 900],
      [1920, 1080],
    ]) {
      await size(w, h);
      assert.deepEqual(await page.evaluate(misfits), [], what + " at " + w);
      await shot(what + "-" + w);
    }
  };
  await fits("times");
  // Typing from the start of the game. F alone still turns the board.
  await button("Analysis").click();
  await button("Start").click();
  const corner = () =>
    page.locator(".board .square").first().getAttribute("data-square");
  const side = await corner();
  await page.keyboard.press("f");
  await page.waitForFunction(
    (was) => document.querySelector(".board .square").dataset.square !== was,
    side,
  );
  await page.keyboard.press("f");
  await page.waitForFunction(
    (was) => document.querySelector(".board .square").dataset.square === was,
    side,
  );
  // Half a move is shown, Escape forgets it, and Backspace takes a letter.
  await page.keyboard.type("N");
  await typed.waitFor();
  assert.equal(await typed.innerText(), "N");
  await page.keyboard.press("Escape");
  await typed.waitFor({ state: "detached" });
  // The f-pawn moves, and the board does not turn.
  await page.keyboard.type("f4");
  await page.locator("[data-square=f4] .piece").waitFor();
  assert.equal(await corner(), side);
  assert.equal(await typed.count(), 0);
  await page.keyboard.type("Nf6");
  await page.locator("[data-square=f6] .piece").waitFor();
  // The line stands below the first row, with its last move marked.
  await lines.first().waitFor();
  assert.equal(await lines.count(), 1);
  assert.match(
    (await lines.first().innerText()).replace(/\s+/g, " "),
    /^1\. f4 Nf6$/,
  );
  assert.deepEqual(await on.allInnerTexts(), ["Nf6"]);
  await lines.locator("button").first().click();
  assert.deepEqual(await on.allInnerTexts(), ["f4"]);
  assert.equal(await page.locator("[data-square=f6] .piece").count(), 0);
  // Another answer is a line of its own, one step further in.
  await move("d7d5");
  await page.waitForFunction(
    () => document.querySelectorAll(".scroller .beside").length === 2,
  );
  const [first, second] = await lines.evaluateAll((all) =>
    all.map((x) =>
      Math.min(
        ...[...x.querySelectorAll("button")].map(
          (b) => b.getBoundingClientRect().x,
        ),
      ),
    ),
  );
  assert.ok(second > first);
  await fits("lines");
  // Nothing is typed into what is open over the page, and the lines stay.
  await button("Back to the game").click();
  await button("Game details").click();
  await page.getByRole("dialog", { name: "Game details" }).waitFor();
  await page.keyboard.type("e4");
  assert.equal(await typed.count(), 0);
  await button("Close").click();
  assert.equal(await lines.count(), 2);
  // They are gone while a move is practiced.
  await button("Summary").click();
  await page.locator(".acts .go").click();
  await moves.nth(24).click();
  await button("Retry").click();
  await lines.first().waitFor({ state: "detached" });
  await button("Back").click();
  await lines.nth(1).waitFor();
  assert.deepEqual(errors, []);
}
