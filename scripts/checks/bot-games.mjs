// Premoves, draw offers, and a game that goes on from a position of a review.
import { readFileSync } from "node:fs";
import { moment } from "../test-window.mjs";
export const start = { season: true };
// What the opponents can say, read from where it is written.
const words = readFileSync("src/lines.ts", "utf8");
const lines = (kind) =>
  [
    ...words.matchAll(RegExp("\\n\\s+" + kind + ": \\[([^\\]]*)\\]", "g")),
  ].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]));
/** The text begins with this line. A name or a number may be filled in, and a
 * finished game is talked over after it. */
const begins = (text) => (line) =>
  RegExp(
    "^" +
      line.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\w+\}/g, ".+") +
      "( |$)",
  ).test(text);
// The smallest window is 1060 x 720 with its frame, which leaves less inside.
const sizes = [
  [1044, 681],
  [1920, 1080],
  [1394, 900],
];
export default async function check(t) {
  const { app, page, room, button, shot, square, size, assert } = t;
  const text = (s) => page.getByText(s, { exact: true }).first();
  // It says so above the moves, unless the student is in check.
  const myMove = () =>
    page
      .locator('.bot-player[data-active="true"]')
      .filter({ hasText: "You" })
      .waitFor();
  const log = () =>
    page
      .locator(".bot-log b")
      .allInnerTexts()
      .then((all) => all.filter(Boolean));
  const says = async (...kinds) => {
    const line = await page.locator(".bot-speech blockquote").innerText();
    assert.ok(
      kinds.flatMap(lines).some(begins(line)),
      line + " is not " + kinds,
    );
  };
  const fits = async (what) =>
    assert.deepEqual(
      await page.evaluate(() =>
        [
          document.documentElement,
          document.body,
          ...document.querySelectorAll(
            ".modal, .here-side, .here-bots button, .bot-desk, .bot-banner small, .bot-actions button, header, .transport, .transport button",
          ),
        ]
          .filter(
            (e) =>
              e.scrollWidth > e.clientWidth + 1 ||
              e.scrollHeight > e.clientHeight + 1,
          )
          .map((e) => e.className || e.tagName),
      ),
      [],
      what,
    );
  const views = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(250);
      await shot(what + "-" + w);
      await fits(what + " at " + w);
      // The move just played stays in sight in the list of a bot game.
      assert.ok(
        await page.evaluate(() => {
          const e = document.querySelector(".bot-log");
          return !e || e.scrollTop + e.clientHeight >= e.scrollHeight - 1;
        }),
        what + " ends at the last move at " + w,
      );
    }
  };

  // Any legal move will do: the first one the board offers.
  const legal = async () => {
    for (const own of await page.locator(".square.own").all()) {
      await own.click();
      const target = page.locator(".square:has(.dot), .square:has(.capture)");
      if (await target.count()) return target.first().click();
      await own.click();
    }
  };

  // From a position in the middle of a review, against a real opponent.
  await room("Library");
  await page.locator(".game").filter({ hasText: "Arden" }).first().click();
  await page.locator(".review-workspace").waitFor();
  await page.locator(".moves .move").nth(8).click();
  await views("review");
  await button("Play from here").click();
  const sheet = page.locator(".here");
  await sheet.waitFor();
  assert.equal(await sheet.locator(".here-bots button").count(), 10);
  // The side to move is chosen: Black, after White's fifth move.
  assert.equal(
    await sheet.locator(".here-colors [aria-pressed=true]").innerText(),
    "Black",
  );
  await sheet.locator(".here-bots button").filter({ hasText: "Miso" }).click();
  await views("sheet");
  // Escape closes the sheet, and the arrow keys do not reach the review.
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  await legal();
  await button("Return to main line").waitFor();
  await button("Undo my move").waitFor();
  await views("line");
  // One move later in a line of its own it is White's turn.
  await button("Play from here").click();
  assert.equal(
    await sheet.locator(".here-colors [aria-pressed=true]").innerText(),
    "White",
  );
  await sheet.locator(".here-bots button").filter({ hasText: "Miso" }).click();
  await sheet.getByRole("button", { name: "Black", exact: true }).click();
  await button("Play Miso").click();
  await myMove();
  await says("here");
  assert.equal((await log()).length, 11);
  assert.equal(await page.locator(".bot-log [data-given]").count(), 10);
  // Nothing of the student's to take back yet.
  assert.ok(await button("Take back").isDisabled());
  await shot("taken-up");
  await legal();
  await page.locator(".bot-actions").getByText("Draw").waitFor();
  await myMove();
  assert.equal((await log()).length, 13);
  await button("Save & leave").click();
  // The review is at its end again: checkmate, and nothing to play from there.
  assert.ok(await button("Play from here").isDisabled());
  await page.locator(".moves .move").nth(8).click();
  // One game at a time.
  await button("Play from here").click();
  await text("Finish your game first").waitFor();
  await text("Miso · 1700").waitFor();
  await views("busy");
  await button("Resume game").click();
  await myMove();
  await says("resume");
  await button("Take back").click();
  assert.equal((await log()).length, 11);
  await legal();
  await myMove();
  await button("Resign").click();
  await button("Confirm resignation").click();
  await text("Miso won by resignation").waitFor();
  await button("Review game").waitFor();
  const stored = await page.evaluate(async () => {
    const db = await new Promise((ok) => {
      const r = indexedDB.open("vesper", 1);
      r.onsuccess = () => ok(r.result);
    });
    const all = await new Promise((ok) => {
      const r = db.transaction("studies").objectStore("studies").getAll();
      r.onsuccess = () => ok(r.result);
    });
    db.close();
    return all.find((s) => s.match);
  });
  assert.deepEqual(stored.match, {
    bot: "panda",
    side: "Black",
    result: "1-0",
    from: 10,
    backs: 1,
  });
  // The same position again.
  await button("Rematch").click();
  await myMove();
  assert.equal(await page.locator(".bot-log [data-given]").count(), 10);
  await button("Change opponent").click();
  // A game that was taken up does not count on the ladder.
  assert.equal(await page.locator(".tallies").count(), 0);

  // From a board that was set up, with Black to move and no moves before.
  await button("Import PGN").click();
  await page
    .locator("textarea")
    .fill('[FEN "8/5k2/3r4/8/8/4R3/5PK1/8 b - - 3 41"]\n\n*');
  await button("Import game").click();
  await button("Play from here").click();
  await sheet.getByRole("button", { name: "White", exact: true }).click();
  await shot("sheet-endgame");
  await button("Play Miso").click();
  await myMove();
  assert.equal((await log())[0], "…");
  assert.match(await page.locator(".bot-log").innerText(), /^41\./);
  await shot("endgame");
  // Home counts the moves as the board did.
  await room("Home");
  assert.match(await page.locator(".resume").innerText(), /Miso\s+Move 41 /);
  await room("Play bots");
  await myMove();
  await button("Change opponent").click();

  // From here on the opponent moves when it is told to.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("botMove");
    ipcMain.handle(
      "botMove",
      (_, id, moves, time, fen) =>
        new Promise((ok) => {
          globalThis.asked = { moves, fen, ok };
        }),
    );
  });
  /** The opponent makes this move, or fails to when there is none. */
  const bot = async (move, view) => {
    const late = performance.now() + moment;
    for (;;) {
      // A game that Black begins has an empty place in front.
      const played = (await log()).filter((x) => x !== "…").length;
      const done = await app.evaluate(
        (_, [move, view, played]) => {
          const { asked } = globalThis;
          if (asked?.moves.length !== played) return false;
          globalThis.asked = undefined;
          asked.ok(
            move
              ? {
                  move,
                  mood:
                    view === undefined
                      ? undefined
                      : { top: view, picked: view },
                }
              : Promise.reject(Error("No answer")),
          );
          return true;
        },
        [move, view, played],
      );
      if (done) return;
      assert.ok(performance.now() < late, "Nobody asked for " + move);
      await page.waitForTimeout(50);
    }
  };
  const thinks = () => page.getByText(/ is thinking…$/).waitFor();
  const click = async (...squares) => {
    for (const s of squares) await square(s).click();
  };
  const drag = async (a, b) => {
    const [x, y] = await Promise.all(
      [a, b].map((s) => square(s).boundingBox()),
    );
    const mid = (r) => [r.x + r.width / 2, r.y + r.height / 2];
    await page.mouse.move(...mid(x));
    await page.mouse.down();
    await page.mouse.move(...mid(y), { steps: 6 });
    await page.mouse.up();
  };
  const red = () =>
    page.locator(".bot-board .square").evaluateAll((all) =>
      all
        .filter((e) => e.style.backgroundImage.includes("184, 67, 63"))
        .map((e) => e.dataset.square)
        .sort(),
    );
  const holds = (s) => square(s).locator(".piece").count();
  const mine = () => page.locator(".bot-player strong").last().innerText();
  await page.locator(".rival-grid button").filter({ hasText: "Ember" }).click();
  await button("White").click();
  await button("Time control").click();
  await button("5 min").click();
  await button("Play Ember").click();
  await click("e2", "e4");
  await thinks();
  // Two moves by click, one by drag, and a recapture on an own pawn.
  await click("g1", "f3");
  await click("f3");
  await page.waitForTimeout(200);
  await shot("premove-choice");
  await click("f3");
  await drag("f1", "c4");
  await click("e1", "g1");
  await click("d2", "d3");
  assert.deepEqual(
    await red(),
    ["c4", "d2", "d3", "e1", "f1", "f3", "g1"].sort(),
  );
  // The board shows where they would stand, the rook next to the king.
  assert.equal(await holds("f1"), 1);
  assert.equal(await holds("h1"), 0);
  await views("premoves");
  const before = await mine();
  await bot("e7e5", 20);
  await page.locator(".bot-log b").filter({ hasText: "Nf3" }).waitFor();
  await thinks();
  assert.deepEqual(await log(), ["e4", "e5", "Nf3"]);
  // It cost no more than a tenth of a second.
  const secs = (s) => s.split(":").reduce((n, x) => n * 60 + +x, 0);
  assert.ok(secs(before) - secs(await mine()) <= 1, before);
  await bot("b8c6", 20);
  await page.locator(".bot-log b").filter({ hasText: "Bc4" }).waitFor();
  await bot("f8c5", 20);
  await page.locator(".bot-log b").filter({ hasText: "O-O" }).waitFor();
  assert.deepEqual(await red(), ["d2", "d3"]);
  // A right click takes them back, and so does a click on an empty square.
  await square("h5").click({ button: "right" });
  assert.deepEqual(await red(), []);
  assert.equal(await holds("d2"), 1);
  await click("d2", "d3");
  assert.deepEqual(await red(), ["d2", "d3"]);
  await click("h5");
  assert.deepEqual(await red(), []);
  // Taking the last move back leaves none of them either.
  await click("d2", "d3");
  await button("Take back").click();
  await myMove();
  assert.deepEqual(await red(), []);
  await click("e1", "g1");
  await thinks();
  // A premove that turns out to be impossible is dropped with all the others.
  await click("d2", "d4");
  await click("d4", "e5");
  await bot("c5d4", 20);
  await myMove();
  assert.deepEqual(await red(), []);
  assert.equal(await holds("d2"), 1);
  assert.equal((await log()).length, 8);
  // A piece that is in the hand when the opponent moves can be put down.
  await click("f3", "d4");
  await thinks();
  await click("d1");
  await bot("e5d4", -20);
  await myMove();
  await click("g4");
  await thinks();
  assert.equal((await log()).at(-1), "Qg4");

  // A draw offered right after a move is answered with the next one.
  await button("Draw").click();
  await text("Offer a draw?").waitFor();
  await button("Offer draw").click();
  await text("Draw offered").waitFor();
  await shot("offered");
  await bot("d7d6", 350);
  await myMove();
  await says("refuse");
  assert.ok(await button("Draw").isDisabled());
  await views("refused");
  // Five moves later it can be asked again, now on the student's own turn.
  for (const [a, b, reply] of [
    ["g4", "g3", "g8f6"],
    ["d2", "d3", "e8g8"],
    ["a2", "a3", "a7a6"],
    ["h2", "h3", "h7h6"],
    ["b2", "b3", "b7b6"],
  ]) {
    assert.ok(await button("Draw").isDisabled());
    await click(a, b);
    await thinks();
    await bot(reply, -700);
    await myMove();
  }
  await button("Draw").click();
  await button("Offer draw").click();
  await text("Draw by agreement").waitFor();
  await says("agree");
  await shot("agreed");
  assert.equal(await button("Review game").count(), 1);

  // With the chat off the answer is still there to see.
  await button("Rematch").click();
  await click("e2", "e4");
  await thinks();
  await button("Chat on").click();
  await button("Draw").click();
  await button("Offer draw").click();
  await bot("e7e5", 0);
  await text("Draw declined").waitFor();
  await button("Resign").click();
  await button("Confirm resignation").click();

  // The same from the other side of the board, with a clock of one minute.
  await button("Change opponent").click();
  await button("Black").click();
  await button("Time control").click();
  await button("1 min").click();
  await button("Play Ember").click();
  await bot("e2e4", 0);
  await myMove();
  await click("e7", "e5");
  await thinks();
  await drag("g8", "f6");
  await click("f8", "c5");
  await click("e8", "g8");
  assert.deepEqual(await red(), ["c5", "e8", "f6", "f8", "g8"]);
  await shot("premoves-black");
  for (const m of ["g1f3", "f1c4", "d2d3"]) await bot(m, 0);
  await page.locator(".bot-log b").filter({ hasText: "O-O" }).waitFor();
  assert.equal((await log()).length, 8);
  // When the opponent does not answer, nothing stays lined up.
  await click("d7", "d6");
  await bot("", 0);
  await text("Game paused").waitFor();
  assert.deepEqual(await red(), []);
  await button("Retry bot move").click();
  await bot("c2c3", 0);
  await myMove();
  await button("Resign").click();
  await button("Confirm resignation").click();

  // A pawn that is lined up for the last rank is a queen from then on.
  await button("Import PGN").click();
  await page
    .locator("textarea")
    .fill('[FEN "1r6/P4k2/8/8/8/8/5K2/8 b - - 0 40"]\n\n*');
  await button("Import game").click();
  await button("Play from here").click();
  await sheet.getByRole("button", { name: "White", exact: true }).click();
  await button("Play Ember").click();
  await click("a7", "b8");
  await click("b8", "b3");
  assert.deepEqual(await red(), ["a7", "b3", "b8"]);
  await bot("f7g7", -900);
  await bot("g7g6", -900);
  await page.locator(".bot-log b").filter({ hasText: "Qb3" }).waitFor();
  assert.deepEqual(await log(), ["…", "Kg7", "axb8=Q", "Kg6", "Qb3"]);
  await button("Resign").click();
  await button("Confirm resignation").click();

  // The review of a game that was taken up speaks of the moves played in it.
  const later = await page.evaluate(async () => {
    const db = await new Promise((ok) => {
      const r = indexedDB.open("vesper", 1);
      r.onsuccess = () => ok(r.result);
    });
    const store = db.transaction("studies", "readwrite").objectStore("studies");
    const s = await new Promise((ok) => {
      const r = store.get("season-29");
      r.onsuccess = () => ok(r.result);
    });
    const { own, source, ...rest } = s;
    const done = store.put({
      ...rest,
      id: "taken",
      date: Date.now() + 1000,
      match: { bot: "fox", side: own, result: "1-0", from: 24 },
    });
    await new Promise((ok) => (done.onsuccess = ok));
    db.close();
    return s.report.rows.length - 24;
  });
  await page.reload();
  await room("Library");
  await page.locator(".game").first().click();
  await page.locator(".sheet").waitFor();
  const counted = await page
    .locator(".sheet > button strong")
    .allInnerTexts()
    .then((all) => all.reduce((n, x) => n + +x, 0));
  assert.equal(counted, later);
  // The moves from before it are in the list, without a verdict.
  const given = page.locator(".moves .move[data-given]");
  assert.equal(await given.count(), 24);
  assert.equal(await given.locator(".badge").count(), 0);
  await page.locator(".moves .move").nth(23).click();
  await shot("taken-moves");
  await shot("taken-review");
}
