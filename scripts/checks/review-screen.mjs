// The review screen at several window sizes: a reviewed game in all three tabs,
// lines, practice, a game nobody has reviewed, a running, an interrupted and a
// finished review, a game without key moments and an empty board.
import { misfits, patience } from "../test-window.mjs";
export const start = { season: true };
// The first one is what the smallest window, 1060 x 720, leaves for the page.
const sizes = [
  [1044, 681],
  [1366, 700],
  [1394, 900],
  [1920, 1080],
];
export default async function check(t) {
  const { page, room, review, button, move, shot, size, errors, assert } = t;
  const still = () =>
    page.evaluate(
      () =>
        new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 350))),
    );
  /** Gives the page exactly this size. */
  const fit = async (w, h) => {
    await size(w, h);
    await still();
  };
  /** Everything has its place and is seen whole, and no number is missing. */
  const sound = async (what) => {
    assert.deepEqual(await page.evaluate(misfits), [], what);
    assert.doesNotMatch(
      await page.locator("body").innerText(),
      /NaN|undefined|null/,
      what + " shows a missing number",
    );
  };
  const open = async (id) => {
    await page.reload();
    await page.locator(".stage").waitFor();
    await review(id);
    assert.deepEqual(errors, []);
  };
  const pins = page.locator(".graph .pin"),
    moves = page.locator(".scroller .move"),
    steps = page.locator(".steps button"),
    go = page.locator(".acts .go"),
    score = page.locator(".title .score"),
    title = page.locator(".title h1"),
    words = page.locator(".panel .words").first(),
    ways = page.getByRole("group", { name: "Lines" }).getByRole("button"),
    ideas = page
      .getByRole("group", { name: "Engine lines" })
      .getByRole("button"),
    line = page.getByRole("slider", { name: "Evaluation timeline" }),
    arrows = page.locator(".board .arrows path");
  /** From anywhere to what the coach says about a move. */
  const coach = async (ply) => {
    await button("Summary").click();
    await go.click();
    await moves.nth(ply - 1).click();
  };
  // A game with many key moves.
  await open("season-14");
  const tally = page.locator(".tally");
  assert.match(await tally.innerText(), /Accuracy\s+\d/);
  assert.equal(await tally.locator(".me").innerText(), "You");
  for (const [w, h] of sizes) {
    await fit(w, h);
    await button("Summary").click();
    await still();
    await sound("Summary at " + w);
    await shot(w + "-summary");
    await go.click();
    await pins.first().waitFor();
    // The icons keep a distance, however many moves the game has.
    const spots = await pins.evaluateAll((list) =>
      list.map((x) => x.getBoundingClientRect().x),
    );
    assert.ok(spots.length >= 6, "Icons on the line: " + spots.length);
    assert.ok(
      spots.every((x, i) => !i || x - spots[i - 1] >= 17),
      String(spots),
    );
    // Every step of a key moment.
    await pins.nth(2).click();
    assert.ok((await steps.count()) > 1, "A key moment has steps");
    for (let i = 0; i < (await steps.count()); i++) {
      await steps.nth(i).click();
      await still();
      await sound("Step " + i + " at " + w);
      await shot(w + "-step-" + i);
    }
    await button("Analysis").click();
    await ideas.first().waitFor();
    assert.ok(await pins.count(), "The line stays under Analysis");
    await still();
    await sound("Analysis at " + w);
    await shot(w + "-analysis");
  }
  await fit(1394, 900);
  // The moves stand in two columns, with an icon or without one.
  const columns = await moves.evaluateAll((list) =>
    list.map((x) => {
      const san = document.createRange();
      san.selectNode([...x.childNodes].find((n) => n.nodeType === 3));
      return Math.round(san.getBoundingClientRect().x);
    }),
  );
  assert.equal(new Set(columns).size, 2, String(columns));
  // An icon leads to its move, by mouse and by keyboard.
  await coach(1);
  await pins.nth(2).click();
  const pin = pins.nth(3),
    label = (await pin.getAttribute("aria-label")).split(", ").at(-1);
  await pin.focus();
  await page.keyboard.press("Enter");
  assert.equal(await pin.getAttribute("aria-current"), "step");
  assert.equal(
    await page.locator(".square .badge").getAttribute("aria-label"),
    label,
  );
  const at = async () => Number(await line.getAttribute("aria-valuenow"));
  const now = await at();
  await line.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await at(), now + 1);
  await line.hover({ position: { x: 20, y: 20 } });
  await page.locator(".graph .tip").waitFor();
  await shot("tip");
  await page.mouse.move(5, 5);
  await page.keyboard.press("ArrowLeft");
  assert.equal(await at(), now);
  // "Next" goes through the steps and then on to the next moment.
  const step = page.locator(".steps [aria-selected=true]"),
    names = await steps.allInnerTexts();
  await steps.first().click();
  for (const name of names.slice(1)) {
    await go.click();
    assert.equal(await step.innerText(), name);
    await arrows.first().waitFor();
  }
  await go.click();
  assert.ok((await at()) > now);
  // The move as it was played and the better one.
  await pin.click();
  // The label is gone as soon as its move is on the board.
  await page.locator(".graph .tip").waitFor({ state: "detached" });
  const worth = await score.innerText();
  assert.match(worth, /^[+−]\d+\.\d\d$/);
  assert.equal(
    await page.locator(".meter").getAttribute("aria-label"),
    "Evaluation " + worth,
  );
  await button("Best line").click();
  const playing = (list) =>
    list.evaluateAll((all) =>
      all.map(
        (x) =>
          x.getAttribute("aria-pressed") === "true" ||
          x.getAttribute("aria-current") === "true",
      ),
    );
  // Both stay while a line plays, and one click changes to the other.
  assert.ok((await ways.count()) >= 2);
  assert.deepEqual((await playing(ways)).slice(0, 2), [false, true]);
  assert.match(await score.innerText(), /\d/);
  await still();
  await sound("A line");
  await shot("line");
  await ways.nth(0).click();
  assert.deepEqual((await playing(ways)).slice(0, 2), [true, false]);
  await button("Back").click();
  assert.equal(await score.innerText(), worth);
  // The suggestions stay as well.
  await button("Analysis").click();
  await ideas.nth(1).waitFor();
  await ideas.nth(1).click();
  await button("Back").waitFor();
  assert.equal((await playing(ideas)).indexOf(true), 1);
  await ideas.nth(0).click();
  assert.equal((await playing(ideas)).indexOf(true), 0);
  await still();
  await sound("An engine line");
  await shot("engine-line");
  await button("Back").click();
  await ideas.first().waitFor();
  // Practice shows the material so far and nothing of the review: 13. Qxe7+,
  // where Bg5 was better.
  await coach(25);
  await button("Retry").click();
  await title.getByText("Find a stronger move").waitFor();
  assert.equal(await pins.count(), 0);
  assert.equal(await line.count(), 0);
  assert.equal(await score.count(), 0);
  await still();
  await sound("Practice");
  await shot("retry");
  // A move that is no better is noted, with what the coach makes of it.
  await move("e5e7");
  // The answer is played on the board with its arrow, then the position is
  // back for another try. Nothing says what the better move takes.
  const answer = page.locator('.board .arrow[data-tone="threat"]'),
    tries = page.locator(".tries span");
  await answer.waitFor();
  await page.locator("[data-square=e7] .piece").waitFor();
  await shot("answer");
  assert.equal(await page.locator(".square.own").count(), 0);
  await answer.waitFor({ state: "detached" });
  await page.locator("[data-square=e5].own").waitFor();
  assert.equal(await arrows.count(), 0);
  await tries.first().waitFor();
  assert.match(await tries.first().innerText(), /Qxe7/);
  assert.match(await words.innerText(), /Try again\. \S+/);
  assert.doesNotMatch(await words.innerText(), /g5/);
  await still();
  await sound("After a try");
  await shot("tried");
  await button("Solution").click();
  assert.match(await words.innerText(), /The best move is/);
  await button("Back").click();
  // The start of the game. Every row holds a number and two moves.
  await button("Start").click();
  await title.getByText("Ready when you are").waitFor();
  const row = page.locator(".scroller .turn").first();
  assert.equal(await row.locator("small").innerText(), "1.");
  assert.equal(await row.locator(".move").count(), 2);
  await still();
  await sound("The start");
  await shot("start");
  await button("Game details").click();
  await page
    .getByRole("dialog", { name: "Game details" })
    .getByRole("button", { name: "Train this opening" })
    .waitFor();
  await sound("Details");
  await shot("details");
  await button("Close").click();
  // Looking for one kind of move keeps the list whole. The others step back.
  await button("Summary").click();
  const blunders = await tally
    .getByRole("button", { name: /^\d+ Blunder, / })
    .allInnerTexts()
    .then((all) => all.reduce((n, x) => n + +x, 0));
  assert.ok(blunders);
  await tally.getByRole("button", { name: "Blunder", exact: true }).click();
  assert.equal(
    await page.locator(".scroller .move:not([data-dim])").count(),
    blunders,
  );
  await button("Summary").click();
  await go.click();
  assert.equal(await page.locator(".scroller .move[data-dim]").count(), 0);
  // The words on the last known move are the longest.
  for (const id of ["season-24", "season-0"]) {
    await open(id);
    await fit(...sizes[0]);
    await go.click();
    await moves.nth(4).click();
    await still();
    await sound("The lesson of " + id);
    await shot(id + "-lesson");
  }
  await fit(1394, 900);
  // Games of our own: one nobody has reviewed, and one with a long name.
  await page.evaluate(async () => {
    const db = await new Promise((ok, fail) => {
      const r = indexedDB.open("vesper", 1);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => fail(r.error);
    });
    const study = (id, pgn, own) => ({
      id,
      pgn,
      original: "",
      saved: [],
      attempts: [],
      date: Date.now(),
      own,
    });
    // A reviewed game without a key move, and a review that was interrupted.
    const saved = (id) =>
      new Promise((ok, fail) => {
        const r = db.transaction("studies").objectStore("studies").get(id);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error);
      });
    const quiet = await saved("season-14"),
      partial = await saved("season-5");
    quiet.id = "quiet";
    partial.id = "partial";
    delete quiet.source;
    delete partial.source;
    // A finished review by an earlier version of the app.
    const older = await saved("season-7");
    older.id = "older";
    delete older.source;
    older.report.model = "vesper-6";
    for (const r of quiet.report.rows)
      if (r) Object.assign(r, { label: "Good", loss: 0.01, tags: [] });
    partial.report.complete = false;
    partial.report.rows = partial.report.rows.slice(0, 20);
    await new Promise((ok, fail) => {
      const tx = db.transaction("studies", "readwrite"),
        put = (x) => tx.objectStore("studies").put(x);
      put(quiet);
      put(partial);
      put(older);
      put(
        study(
          "resigned",
          '[White "Arden"]\n[Black "Blake"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0',
          "White",
        ),
      );
      put(
        study(
          "plain",
          '[White "Arden"]\n[Black "Blake"]\n\n1. g3 d6 2. Bg2 Nf6 3. d3 g6 4. Nf3 Bg7 5. O-O O-O 6. Nc3 Nc6 7. e4 e5 8. h3 h6 9. Be3 Be6 10. Qd2 Kh7 11. Nh4 Qd7 12. Kh2 a6 *',
          "White",
        ),
      );
      // Légal's mate: the queen stays where the bishop can take it.
      put(
        study(
          "trap",
          '[White "Arden"]\n[Black "Blake"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. Bc4 Bg4 4. Nc3 g6 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0',
          "White",
        ),
      );
      put(
        study(
          "empty",
          '[White "Arden"]\n[Black "Blake"]\n[SetUp "1"]\n[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"]\n\n*',
          "White",
        ),
      );
      tx.oncomplete = ok;
      tx.onabort = () => fail(tx.error);
    });
    db.close();
  });
  // Without key moves there is nothing to step through and no icon. The game
  // can still be walked through.
  await open("quiet");
  await tally.waitFor();
  assert.deepEqual(await page.locator(".moments button").allInnerTexts(), [
    "Summary",
    "Analysis",
  ]);
  await still();
  await sound("A quiet game");
  await shot("quiet");
  await go.click();
  await moves.first().waitFor();
  assert.equal(await pins.count(), 0);
  // A move the interrupted review has not reached.
  const running = page.getByRole("progressbar", { name: "Review" });
  await open("partial");
  assert.match(await tally.innerText(), /Accuracy so far/);
  await page.locator(".moments button").nth(1).click();
  await moves.nth(39).click();
  await title.getByText("I have not seen this move yet").waitFor();
  await still();
  await sound("An interrupted review");
  await shot("partial");
  await button("Resume review").click();
  await running.waitFor();
  await button("Pause").click();
  // A finished review opens as it is, also one by an older version: no engine
  // starts. It stays until a new one is finished as well, whether that one is
  // paused or the student just leaves.
  const kept = (id) =>
    page.evaluate(async (id) => {
      const db = await new Promise((ok, fail) => {
        const r = indexedDB.open("vesper", 1);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error);
      });
      const s = await new Promise((ok, fail) => {
        const r = db.transaction("studies").objectStore("studies").get(id);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error);
      });
      db.close();
      const { complete, model, rows } = s.report || {};
      return { complete, model, rows: rows?.length, pgn: s.pgn };
    }, id);
  const finished = () =>
    tally.getByText("Accuracy", { exact: true }).waitFor({ timeout: patience });
  const old = await kept("older");
  assert.equal(old.complete, true);
  const again = async () => {
    await open("older");
    await go.click();
    await button("Game details").click();
    await page
      .getByRole("dialog", { name: "Game details" })
      .locator(".entry")
      .filter({ hasText: "Review again" })
      .click();
    await button("Max").click();
    await sound("Another review");
    await shot("again");
    await button("Start review").click();
    await page.waitForFunction(
      () =>
        +document
          .querySelector("[role=progressbar]")
          ?.getAttribute("aria-valuenow") > 0,
      undefined,
      { timeout: patience },
    );
  };
  await open("older");
  await finished();
  await still();
  assert.equal(await running.count(), 0);
  assert.deepEqual(await kept("older"), old);
  await again();
  await sound("A running review");
  await shot("running");
  await button("Pause").click();
  await finished();
  assert.deepEqual(await kept("older"), old);
  await again();
  await room("Home");
  await page.locator(".stage.review").waitFor({ state: "detached" });
  assert.deepEqual(await kept("older"), old);
  // A move after the end of a finished game is a line of its own.
  await open("resigned");
  await button("Analysis").click();
  await button("End").click();
  await move("f1b5");
  await still();
  const { pgn } = await kept("resigned");
  assert.match(pgn, /\[Result "1-0"\]/);
  assert.match(pgn, /2\. Nf3 Nc6 \( 2\.\.\. Nc6 3\. Bb5 \) 1-0/);
  await sound("A line of one's own");
  await shot("own-line");
  await button("Back to the game").click();
  // A game nobody has reviewed says what it is.
  await open("plain");
  await page.getByText(/^Hungarian Opening, 12 moves\./).waitFor();
  for (const [w, h] of sizes) {
    await fit(w, h);
    await button("Game").click();
    await sound("No review at " + w);
    await shot("plain-" + w);
    await button("Analysis").click();
    await ideas.first().waitFor();
    await still();
    await sound("No review, analysis at " + w);
  }
  await fit(1394, 900);
  await button("Game").click();
  await button("Start review").click();
  await running.waitFor();
  await finished();
  await still();
  await sound("A finished review");
  await shot("finished");
  // A sacrifice: the coach names the piece that is offered, and its square is
  // marked on the board.
  await open("trap");
  await button("Start review").click();
  await finished();
  await tally.getByRole("button", { name: "Brilliant", exact: true }).click();
  await page.getByText(/You leave your queen on d1 to be taken/).waitFor();
  assert.match(
    await page
      .locator("[data-square=d1]")
      .evaluate((x) => x.style.backgroundImage),
    /225, 116, 87/,
  );
  // No arrow over the move that was played, when nothing was better.
  assert.equal(await arrows.count(), 0);
  await still();
  await shot("brilliant");
  // The end of the game under Analysis.
  await button("Analysis").click();
  await button("End").click();
  await title.getByText("Checkmate").waitFor();
  assert.equal(await score.innerText(), "1–0");
  assert.equal(await ideas.count(), 0);
  await still();
  await sound("Checkmate");
  await shot("mate");
  // An empty board, where one plays both sides.
  await open("empty");
  for (const [w, h] of [sizes[0], sizes[3]]) {
    await fit(w, h);
    assert.equal(await page.locator(".graph").count(), 0);
    await ideas.first().waitFor();
    await still();
    await sound("Empty board at " + w);
    await shot("empty-" + w);
  }
  await move("e2e4");
  await moves.first().waitFor();
  await page.getByRole("slider", { name: "Material timeline" }).waitFor();
}
