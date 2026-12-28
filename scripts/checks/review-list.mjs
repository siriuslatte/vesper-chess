// The list of moves in a review: the time beside each move, the student's own
// lines below it, and moves typed on the keyboard.
export const start = { season: true };
export default async function check(t) {
  const { page, room, button, move, shot, size, errors, assert } = t;
  await page.evaluate(() => localStorage.setItem("recent", "season-14"));
  await page.reload();
  await page.locator(".home").waitFor();
  await room("Review");
  const moves = page.locator(".move-card .move"),
    lines = page.locator(".move-card .own-line"),
    typed = page.locator(".board .typed"),
    on = page.locator(".move-card .on");
  await moves.first().waitFor();
  // The clock starts to tell with the second move of each side.
  const times = await moves.evaluateAll((all) =>
    all.map((x) => x.dataset.time),
  );
  assert.deepEqual(times.slice(0, 2), [undefined, undefined]);
  assert.ok(times.filter(Boolean).length > times.length * 0.8, String(times));
  assert.ok(
    times.every((x) => !x || /^(\d+s|\d+:\d\d|\d+h\d\d)$/.test(x)),
    String(times),
  );
  assert.ok(await page.locator('.move[data-pace="long"]').count());
  /** The list keeps to its card, however narrow that is. */
  const fits = async (what) => {
    for (const [w, h] of [
      [1044, 681],
      [1366, 700],
      [1394, 900],
      [1920, 1080],
    ]) {
      await size(w, h);
      const [all, seen] = await page
        .locator(".move-card .moves")
        .evaluate((x) => [x.scrollWidth, x.clientWidth]);
      assert.ok(all <= seen, `${what} at ${w}: ${all} in ${seen}`);
      await shot(what + "-" + w);
    }
  };
  await fits("times");
  // Typing from the start of the game. F alone still turns the board.
  await page.locator(".report .tabs button").nth(2).click();
  await page.getByTitle("Start", { exact: true }).click();
  await page.locator(".report .tabs button").nth(2).click();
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
    () => document.querySelectorAll(".own-line").length === 2,
  );
  const [first, second] = await lines.evaluateAll((all) =>
    all.map((x) => x.getBoundingClientRect().x),
  );
  assert.ok(second > first);
  await fits("lines");
  // They are gone while a move is practiced, and nothing is typed into a
  // window above the board.
  await button("Return to main line").click();
  await button("New game").click();
  await page.locator(".modal").waitFor();
  await page.keyboard.type("e4");
  assert.equal(await typed.count(), 0);
  await button("Close").click();
  assert.equal(await lines.count(), 2);
  assert.deepEqual(errors, []);
}
