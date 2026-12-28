// The review screen at several window sizes: a reviewed game in all three tabs,
// lines, practice, a game nobody has reviewed, a running, an interrupted and a
// finished review, a game without key moments and an empty board.
import { patience } from "../test-window.mjs";
export const start = { season: true };
// The first one is what the smallest window, 1060 x 720, leaves for the page.
const sizes = [
  [1044, 681],
  [1366, 700],
  [1394, 900],
  [1920, 1080],
];
export default async function check(t) {
  const { page, room, button, move, shot, size, errors, assert } = t;
  const tab = (name) =>
    page.locator(".report .tabs button").filter({ hasText: name }).click();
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
  /** Nothing is cut off, nothing scrolls sideways and nothing overlaps. */
  const sound = async (what) => {
    const got = await page.evaluate(() => {
      const box = (s) => document.querySelector(s)?.getBoundingClientRect();
      const wide = (s) =>
        [...document.querySelectorAll(s)]
          .filter((x) => x.scrollWidth > x.clientWidth + 1)
          .map((x) => x.className + ": " + x.textContent.slice(0, 40));
      const title = document.querySelector(".workspace-heading h1");
      const board = box(".board") || box(".surface"),
        strip = box(".review-strip"),
        report = box(".review-workspace .report"),
        cards = [...document.querySelectorAll(".review-rail > section")].map(
          (x) => x.getBoundingClientRect(),
        );
      return {
        page: [
          document.documentElement.scrollWidth - innerWidth,
          document.documentElement.scrollHeight - innerHeight,
        ],
        title: [title.scrollHeight, title.clientHeight],
        line: parseFloat(getComputedStyle(title).lineHeight),
        font: parseFloat(getComputedStyle(title).fontSize),
        wide: wide(
          ".report .content, .talk, .review-ways, .review-ideas, .review-idea, .move-card .moves, .moments-card, .strip-eval, .review-strip",
        ),
        apart:
          board.right <= report.left && (!strip || report.bottom <= strip.top),
        rail: cards.every((c, i) => !i || cards[i - 1].bottom <= c.top),
        nan: /NaN|undefined|null/.test(document.body.innerText),
      };
    });
    assert.ok(got.page[0] <= 0 && got.page[1] <= 0, what + " scrolls");
    assert.ok(got.title[0] <= got.title[1], what + " cuts the title off");
    assert.ok(got.line >= got.font * 1.4, what + " has no room for tails");
    assert.deepEqual(got.wide, [], what);
    assert.ok(got.apart && got.rail, what + " overlaps");
    assert.ok(!got.nan, what + " shows a missing number");
  };
  /** The report is seen whole, without scrolling. */
  const whole = async (what) => {
    const [all, seen] = await page
      .locator(".report .content")
      .evaluate((x) => [x.scrollHeight, x.clientHeight]);
    assert.ok(all <= seen + 1, `${what} needs ${all} and has ${seen}`);
  };
  const open = async (id) => {
    await page.evaluate((id) => localStorage.setItem("recent", id), id);
    await page.reload();
    await page.locator(".home").waitFor();
    await room("Review");
    await page.waitForFunction(
      () =>
        document.querySelector(".review-workspace") || !document.body.innerText,
    );
    assert.deepEqual(errors, []);
  };
  // A game with many key moves.
  await open("season-14");
  const pins = page.locator(".review-line-pin");
  await pins.first().waitFor();
  assert.equal(await page.locator(".strip-accuracy").count(), 0);
  assert.equal(
    await page
      .locator(".sheet .row-line")
      .first()
      .innerText()
      .then((x) => /^Accuracy\s+\d/.test(x)),
    true,
  );
  await page.getByLabel("Side", { exact: true }).selectOption("Both");
  for (const [w, h] of sizes) {
    await fit(w, h);
    // The icons keep a distance, however many moves the game has.
    const spots = await pins.evaluateAll((list) =>
      list.map((x) => x.getBoundingClientRect().x),
    );
    assert.ok(spots.length >= 6, "Icons on the line: " + spots.length);
    assert.ok(
      spots.every((x, i) => !i || x - spots[i - 1] >= 17),
      String(spots),
    );
    for (const name of ["Overview", "Coach", "Analysis"]) {
      await tab(name);
      if (name === "Coach") await pins.nth(2).click();
      if (name === "Analysis") {
        await page.locator(".variation").first().waitFor();
        assert.ok(await pins.count(), "The line stays under Analysis");
      }
      await still();
      await sound(name + " at " + w);
      if (name !== "Analysis") await whole(name + " at " + w);
      if (name === "Coach") {
        // Every step of a key moment is seen whole as well.
        const steps = page.locator(".coach-steps button");
        assert.ok((await steps.count()) > 1, "A key moment has steps");
        for (let i = 1; i < (await steps.count()); i++) {
          await steps.nth(i).click();
          await still();
          await sound("Step " + i + " at " + w);
          await whole("Step " + i + " at " + w);
          await shot(w + "-step-" + i);
        }
        await steps.first().click();
      }
      await shot(w + "-" + name.toLowerCase());
    }
  }
  await fit(1394, 900);
  await tab("Coach");
  // The moves stand in two columns, with an icon or without one.
  const columns = await page.locator(".move-card .move").evaluateAll((list) =>
    list.map((x) => {
      const san = document.createRange();
      san.selectNode([...x.childNodes].find((n) => n.nodeType === 3));
      return Math.round(san.getBoundingClientRect().x);
    }),
  );
  assert.equal(new Set(columns).size, 2, String(columns));
  // An icon leads to its move, by mouse and by keyboard.
  const pin = pins.nth(3);
  const third = await pin.getAttribute("aria-label");
  await pin.focus();
  await page.keyboard.press("Enter");
  assert.equal(await pin.getAttribute("aria-current"), "step");
  const label = third.split(", ").at(-1);
  assert.equal(
    await page.locator(".square .badge").getAttribute("aria-label"),
    label,
  );
  const line = page.getByRole("slider", { name: "Evaluation timeline" });
  const now = Number(await line.getAttribute("aria-valuenow"));
  await line.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(Number(await line.getAttribute("aria-valuenow")), now + 1);
  await line.hover({ position: { x: 300, y: 20 } });
  await page.locator(".review-line-tip").waitFor();
  await shot("tip");
  await page.mouse.move(5, 5);
  // "Next" goes through the steps and then to the next move.
  const step = page.locator(".coach-steps [aria-selected=true]"),
    names = await page.locator(".coach-steps button").allInnerTexts(),
    from = Number(await line.getAttribute("aria-valuenow"));
  for (const name of names.slice(1)) {
    await page.locator(".coach-actions .primary").click();
    assert.equal(await step.innerText(), name);
    await page.locator(".board .arrows path").first().waitFor();
  }
  await page.locator(".coach-actions .primary").click();
  assert.equal(Number(await line.getAttribute("aria-valuenow")), from + 1);
  // The two boards: the move as played and the better one.
  await pin.click();
  // The label is gone as soon as its move is on the board.
  await page.locator(".review-line-tip").waitFor({ state: "detached" });
  assert.equal(await page.locator(".review-ways button").count(), 2);
  await page.locator(".review-ways button").nth(1).click();
  await button("Return to position").waitFor();
  assert.match(await page.locator(".strip-eval strong").innerText(), /\d/);
  // Both stay while a line plays, and one click changes to the other.
  const ways = page.locator(".review-ways button");
  const playing = (list) =>
    list.evaluateAll((all) =>
      all.map((x) => x.getAttribute("aria-current") === "true"),
    );
  assert.deepEqual(await playing(ways), [false, true]);
  await still();
  await sound("A line");
  await shot("line");
  await ways.nth(0).click();
  assert.deepEqual(await playing(ways), [true, false]);
  await button("Return to position").click();
  // The reply has the evaluation of the move it answers.
  const score = await page.locator(".strip-eval strong").innerText();
  // The bar rounds the same number and leaves out its sign.
  assert.match(score, /^[+−]\d+\.\d\d$/);
  assert.equal(
    await page.locator(".bar span").innerText(),
    (Math.round(+score.slice(1) * 10) / 10).toFixed(1),
  );
  await page.getByRole("button", { name: /^(Threat|Reply)$/ }).click();
  await button("Return to position").waitFor();
  assert.match(await page.locator(".strip-eval strong").innerText(), /\d/);
  await button("Return to position").click();
  assert.equal(await page.locator(".strip-eval strong").innerText(), score);
  // The suggestions stay as well.
  await tab("Analysis");
  const ideas = page.locator(".variation");
  await ideas.nth(1).waitFor();
  await ideas.nth(1).click();
  await button("Return to position").waitFor();
  assert.equal((await playing(ideas)).indexOf(true), 1);
  await ideas.nth(0).click();
  assert.equal((await playing(ideas)).indexOf(true), 0);
  await still();
  await sound("An engine line");
  await shot("engine-line");
  await button("Return to position").click();
  await ideas.first().waitFor();
  await tab("Coach");
  // Practice shows the material so far and nothing of the review.
  await button("Retry").click();
  await button("Return to review").waitFor();
  assert.equal(await pins.count(), 0);
  assert.equal(
    await page.getByRole("slider", { name: "Evaluation timeline" }).count(),
    0,
  );
  // The controls stay below the board. Only those that lead away rest.
  assert.ok(await button("Next move").isDisabled());
  assert.ok(await button("Play from here").isDisabled());
  assert.ok(await button("Flip board (F)").isEnabled());
  await still();
  await sound("Practice");
  await shot("retry");
  // A move that is no better is noted, with what the coach makes of it.
  await move("e5e7");
  // The answer is played on the board with its arrow, then the position is
  // back for another try. Nothing says what the better move takes.
  const answer = page.locator('.board .arrow[data-tone="threat"]');
  await answer.waitFor();
  await page.locator("[data-square=e7] .piece").waitFor();
  await shot("answer");
  assert.equal(await page.locator(".square.own").count(), 0);
  await answer.waitFor({ state: "detached" });
  await page.locator("[data-square=e5].own").waitFor();
  assert.equal(await page.locator(".board .arrows path").count(), 0);
  await page.locator(".review-tries span").first().waitFor();
  assert.match(
    await page.locator(".review-tries span").first().innerText(),
    /Qxe7/,
  );
  const words = await page.locator(".review-focus .bubble").innerText();
  assert.match(words, /Try again\. \S+/);
  assert.doesNotMatch(words, /g5/);
  await still();
  await shot("tried");
  await button("Solution").click();
  assert.match(
    await page.locator(".review-focus .bubble").innerText(),
    /The best move is/,
  );
  await button("Return to review").click();
  // The start of the game, the information and a branch.
  await page.getByTitle("Start", { exact: true }).click();
  await button("First move").waitFor();
  await still();
  await shot("start");
  // Every row holds a number, White's move and Black's answer.
  assert.equal(await page.locator(".move-card .tabs").count(), 0);
  assert.match(
    (await page.locator(".score-row").first().innerText()).replace(/\s+/g, " "),
    /^1\. \S+ \S+$/,
  );
  await button("Game details").click();
  await button("Train this opening").waitFor();
  await shot("details");
  await button("Close").click();
  // Looking for one kind of move keeps the sheet whole. The others step back.
  const moves = page.locator(".move-card .move"),
    dim = page.locator(".move-card .move[data-dim]");
  assert.equal(await dim.count(), 0);
  await page.getByLabel("Moves to look at").selectOption("Blunder");
  const found = await page.locator(".moment-track button").count();
  assert.ok(found && found + (await dim.count()) === (await moves.count()));
  await page.getByLabel("Moves to look at").selectOption("All moves");
  // The words on the last known move are the longest. They fit in smaller
  // letters, or the panel scrolls from the top with both boards whole.
  for (const id of ["season-24", "season-0"]) {
    await open(id);
    await fit(...sizes[0]);
    await page.locator(".move-card .move").nth(4).click();
    await still();
    const what = "The lesson of " + id;
    await sound(what);
    if (id === "season-24") await whole(what);
    const seen = await page.evaluate(() => {
      const room = document.querySelector(".report .content"),
        board = document.querySelector(".review-ways .diagram");
      return {
        top: room.scrollTop,
        long: room.scrollHeight > room.clientHeight + 1,
        board: board.getBoundingClientRect().height,
      };
    });
    assert.equal(seen.top, 0);
    if (seen.long) assert.ok(seen.board > 60, what + ": " + seen.board);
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
  // No key moves: nothing to step through and no icons. The two lists stay, so
  // another label or side can still be chosen, and the coach offers places to go.
  await open("quiet");
  await page.locator(".strip-eval strong").waitFor();
  assert.equal(await page.locator(".moment-nav").count(), 0);
  assert.equal(await pins.count(), 0);
  await tab("Coach");
  await page.getByTitle("Start", { exact: true }).click();
  await page.locator(".review-stations button").first().waitFor();
  await still();
  await sound("A quiet game");
  await shot("quiet");
  // A move the interrupted review has not reached.
  await open("partial");
  await page.locator(".move-card .move").nth(39).click();
  await page.getByText("I have not seen this move yet").waitFor();
  await page.locator(".review-stations button").first().waitFor();
  await still();
  await sound("An interrupted review");
  await shot("partial");
  await button("Resume review").click();
  await page.locator(".progress").waitFor();
  await page.locator(".progress button").click();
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
  const half = () =>
    page
      .locator(".progress")
      .filter({ hasText: /· [1-9]/ })
      .waitFor({ timeout: patience });
  const old = await kept("older");
  assert.equal(old.complete, true);
  const again = async () => {
    await open("older");
    await button("Review again").click();
    await button("Max").click();
    await button("Start review").click();
    await half();
  };
  await open("older");
  await button("Review again").waitFor();
  await still();
  assert.equal(await page.locator(".progress").count(), 0);
  assert.deepEqual(await kept("older"), old);
  await again();
  await page.locator(".progress button").click();
  await button("Review again").waitFor();
  assert.deepEqual(await kept("older"), old);
  await again();
  await room("Home");
  await page.locator(".home").waitFor();
  assert.deepEqual(await kept("older"), old);
  // A move after the end of a finished game is a line of its own.
  await open("resigned");
  await page.getByTitle("End", { exact: true }).click();
  await move("f1b5");
  await still();
  const { pgn } = await kept("resigned");
  assert.match(pgn, /\[Result "1-0"\]/);
  assert.match(pgn, /2\. Nf3 Nc6 \( 2\.\.\. Nc6 3\. Bb5 \) 1-0/);
  await open("plain");
  await page.locator(".review-stations button").first().waitFor();
  assert.equal(
    await page
      .locator("h1")
      .innerText()
      .then((x) => /Hungarian/.test(x)),
    true,
  );
  assert.equal(await page.locator(".moments-card").count(), 0);
  for (const [w, h] of sizes) {
    await fit(w, h);
    for (const name of ["Overview", "Coach", "Analysis"]) {
      await tab(name);
      if (name === "Analysis")
        await page.locator(".variation").first().waitFor();
      await still();
      await sound("No review, " + name + " at " + w);
      if (name !== "Coach") await shot("plain-" + w + "-" + name.toLowerCase());
    }
  }
  await fit(1394, 900);
  await tab("Overview");
  await button("Run review").click();
  await page.locator(".progress").waitFor();
  await still();
  await shot("running");
  await button("Review again").waitFor({ timeout: patience });
  await still();
  await sound("A finished review");
  assert.equal(
    await page.locator(".moments-card").count(),
    (await pins.count()) ? 1 : 0,
  );
  await shot("finished");
  // A sacrifice: the coach names the piece that is offered, and its square is
  // marked on the board.
  await open("trap");
  await button("Run review").click();
  await button("Review again").waitFor({ timeout: patience });
  await page.locator(".sheet button").filter({ hasText: "Brilliant" }).click();
  await page.getByText(/You leave your queen on d1 to be taken/).waitFor();
  assert.match(
    await page
      .locator("[data-square=d1]")
      .evaluate((x) => x.style.backgroundImage),
    /225, 116, 87/,
  );
  // No arrow over the move that was played, when nothing was better.
  assert.equal(await page.locator(".board .arrows path").count(), 0);
  await still();
  await shot("brilliant");
  // The end of the game under Analysis.
  await tab("Analysis");
  await page.getByTitle("End", { exact: true }).click();
  await page.locator(".review-finish").waitFor();
  assert.match(
    await page.locator(".review-finish").innerText(),
    /1–0\s+Checkmate/,
  );
  assert.equal(await page.locator(".strip-eval strong").innerText(), "1–0");
  assert.equal(await page.locator(".review-stations button").count(), 3);
  await still();
  await sound("Checkmate");
  await shot("mate");
  // An empty board.
  await open("empty");
  for (const [w, h] of [sizes[0], sizes[3]]) {
    await fit(w, h);
    assert.equal(await page.locator(".review-strip").count(), 0);
    await tab("Analysis");
    await page.locator(".variation").first().waitFor();
    await still();
    await sound("Empty board, " + w);
    await shot("empty-" + w);
  }
  // The usual first moves are one click away, in a low window too.
  await tab("Overview");
  await button("Import a game").waitFor();
  const first = page.getByRole("button", { name: "1. e4", exact: true });
  for (const [w, h] of [sizes[0], sizes[3]]) {
    await fit(w, h);
    assert.ok(await first.isVisible());
    await sound("The first moves, " + w);
    await whole("The first moves, " + w);
    await shot("empty-overview-" + w);
  }
  await first.click();
  await page.locator(".move").first().waitFor();
  await page.locator(".review-strip").waitFor();
}
