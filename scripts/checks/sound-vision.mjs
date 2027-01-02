// Sounds: one for each event, none when they are off. Board vision: all four
// exercises, the clock, the bests and the map of slow squares.
import { parseSquare } from "chessops/util";
import { knightAttacks } from "chessops/attacks";
import { readFileSync } from "node:fs";
import { walk } from "../line.mjs";
import { misfits } from "../test-window.mjs";
// A puzzle of the Lichess set, with the moves that solve it.
const puzzle = {
  PuzzleId: "eQzK4",
  FEN: "7k/6bp/4K3/4P3/8/p4r2/8/B1R5 b - - 1 56",
  Moves: "f3b3 c1c8 g7f8 c8f8",
  Rating: 1190,
  Themes: ["crushing", "endgame", "short"],
};
// An opening line the way masters go on with it.
const line =
    "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4 Nxd4 Ne7 Nd2 Nbc6".split(" "),
  ucis = walk(line);
const tables = JSON.parse(
  readFileSync("tests/fixtures/tablebase.json", "utf8"),
);
export const start = {
  season: true,
  serve(url, res) {
    const answer = {
      "/puzzles": () => ({ num_rows_total: 1, rows: [{ row: puzzle }] }),
      "/tablebase": () =>
        tables.positions[url.searchParams.get("fen").replaceAll("_", " ")],
      "/masters": () => {
        const n = url.searchParams.get("play").split(",").length,
          sum = { white: 800, draws: 100, black: 100 };
        return {
          ...sum,
          moves: line[n] ? [{ uci: ucis[n], san: line[n], ...sum }] : [],
        };
      },
    }[url.pathname]?.();
    if (answer) res.end(JSON.stringify(answer));
    return !!answer;
  },
};
// The smallest window, the usual one and two big ones.
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
export default async function check(t) {
  const { page, room, button, square, move, game, shot, size, assert } = t;
  // Time can be moved forward, so a round of a minute takes a moment.
  await page.clock.install();
  await page.reload();
  await page.locator(".stage.home").waitFor();
  await page.evaluate(() => {
    window.noises = [];
    window.starts = 0;
    addEventListener("sound", (e) =>
      window.noises.push(e.detail.kind + (e.detail.soft ? " softly" : "")),
    );
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...a) {
      window.starts++;
      return start.apply(this, a);
    };
  });
  /** The sounds since the last question. */
  const heard = () => page.evaluate(() => window.noises.splice(0));
  const hears = async (list, why) => {
    await page.waitForFunction(
      (n) => window.noises.length >= n,
      Math.max(1, list.length),
    );
    // A second one for the same event would come at once.
    await page.waitForTimeout(250);
    assert.deepEqual(await heard(), list, why);
  };
  // A round stands still while the test looks at it, however slow the PC is.
  // The clock cannot go back, so it stops well ahead of now.
  const freeze = async () =>
      page.clock.pauseAt((await page.evaluate(() => Date.now())) + 20000),
    pass = (ms) => page.clock.runFor(ms);
  const spills = [];
  /** Everything is in sight, whatever the size of the window. */
  const fits = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(150);
      const cut = await page.evaluate(misfits);
      await shot(what + "-" + w);
      if (cut.length) spills.push(what + " at " + w + ": " + cut.join(" | "));
    }
    await size(...sizes[1]);
  };
  const group = (name) => page.getByRole("group", { name, exact: true }),
    title = page.locator(".say h1"),
    says = (text) => title.filter({ hasText: text }).waitFor(),
    words = page.locator(".say .words"),
    go = page.locator(".acts .go"),
    wrong = page.locator(".verdict.wrong");
  await size(...sizes[1]);

  // Home shows a board for each task. Another picture is no move.
  for (const task of ["Opening", "Endgame"]) {
    // By its name, because the note can be a theme such as "Rook endgames".
    const row = group("Today").locator(".entry", {
      has: page.locator("b", { hasText: task }),
    });
    await row.click();
    await row.and(page.locator("[aria-current]")).waitFor();
  }
  assert.deepEqual(await heard(), [], "Another task on Home is silent");

  // The volume, with something to hear when it changes.
  await button("Settings").click();
  const toggle = page.getByRole("switch", { name: "Sounds" });
  assert.equal(await toggle.getAttribute("aria-checked"), "true");
  await page.getByLabel("Volume").fill("40");
  await hears(["move"], "A new volume can be heard");
  assert.equal(await page.evaluate(() => localStorage.sound), "40");
  await shot("settings");
  await toggle.click();
  assert.equal(await page.evaluate(() => localStorage.sound), "off 40");
  await page.waitForTimeout(300);
  await shot("settings-off");
  await button("Close").click();

  // A reviewed game: silent when off, then one sound for each step.
  await room("Games");
  await game();
  await page.locator(".stage.review .board").waitFor();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(300);
  assert.deepEqual(await heard(), [], "Nothing plays when sounds are off");
  await button("Settings").click();
  await toggle.click();
  await hears(["move"], "Switched on again");
  await button("Close").click();
  await page.keyboard.press("ArrowLeft");
  await hears(["move softly"], "One step back");
  await page.keyboard.press("ArrowRight");
  await hears(["move"], "One step forward");
  // Nobody wants to hear a window that is out of sight.
  const hide = (hidden) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { value, configurable: true });
    }, hidden);
  await hide(true);
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(300);
  assert.deepEqual(await heard(), [], "A hidden window is silent");
  await hide(false);
  await page.keyboard.press("ArrowRight");
  await hears(["move"], "Back in sight");
  await page.keyboard.press("End");
  await hears(["move softly"], "A jump is one soft sound");
  const played = await page.evaluate(() => window.starts);
  console.log("  sounds that reached the audio device: " + played);

  // A puzzle: the reply, the wrong move, the right one and the end of it.
  await room("Puzzles");
  await page.locator("[data-task=" + puzzle.PuzzleId + "]").waitFor();
  await hears(["move"], "The other side moves first");
  await move("e6f7");
  await wrong.waitFor();
  await hears(["wrong"], "A wrong move");
  await move("c1c8");
  await hears(["check", "move"], "The right move and the answer to it");
  await move("c8f8");
  await hears(["right", "check"], "Solved, with a rook that takes and mates");
  await room("Learn");
  await page.locator(".stage.openings").waitFor();
  assert.deepEqual(await heard(), [], "Another room opens in silence");

  // An opening line: a poor move, and the end of the line.
  await button("Black").click();
  await page.locator(".courses > [data-tile=all]").click();
  await page
    .locator(".families > button", { hasText: /^Caro-Kann Defense/ })
    .click();
  await page.getByLabel("Find a variation").fill("advance");
  await page
    .locator(".variations .variation", { hasText: "Main line" })
    .first()
    .click();
  await page
    .locator(".strip .later")
    .nth(line.length - 6)
    .waitFor();
  await heard();
  assert.equal(await go.innerText(), "Learn");
  await go.click();
  await hears(["move"], "White opens");
  await move("g7g5");
  await wrong.waitFor();
  await hears(["wrong"], "A poor opening move");
  for (let i = 1; i < line.length; i += 2) {
    await move(ucis[i]);
    if (i + 2 < line.length)
      await page.waitForFunction(
        (n) =>
          Number(
            document
              .querySelector(".lesson-progress")
              ?.getAttribute("aria-valuenow"),
          ) >
          n + 1,
        i,
      );
  }
  await page.locator(".stage.finished").waitFor();
  await page.waitForTimeout(300);
  assert.deepEqual(
    (await heard()).filter((n) => n === "right"),
    ["right"],
    "The end of the line sounds once",
  );

  // An endgame: a slip, then the whole win.
  await room("Learn");
  await button("Endgames").click();
  await group("Kind")
    .getByRole("button", { name: "Pawns", exact: true })
    .click();
  // The first one of a kind stands on the board already.
  await says("The square");
  await go.click();
  await page.getByText("The square, First steps", { exact: true }).waitFor();
  assert.deepEqual(await heard(), [], "A new lesson starts in silence");
  await move("b1c2");
  await wrong.waitFor();
  await hears(["wrong"], "A slip in an endgame");
  for (const m of tables.line.filter((_, i) => i % 2 === 0)) {
    await move(m);
    if (m.length > 4) await page.locator(".promotion button").first().click();
  }
  await says("That’s won");
  await hears(
    [...tables.line.slice(0, -1).map(() => "move"), "right", "promote"],
    "Every move, and the win once",
  );

  // A bullet game that runs out of time: the clock warns once, then it ends.
  await page.evaluate(() =>
    localStorage.setItem(
      "bot.live",
      JSON.stringify({
        id: "low-clock",
        bot: "otter",
        side: "White",
        clock: 5,
        date: "2026.01.02",
        moves: [],
        times: [],
        remaining: 58000,
      }),
    ),
  );
  const mine = page.getByRole("status").filter({ hasText: /^Your move$/ });
  await room("Play");
  await mine.waitFor();
  assert.deepEqual(await heard(), [], "A game goes on in silence");
  await move("a2a3");
  await hears(["move", "move"], "Your move and the reply");
  await freeze();
  /** Lets the student's clock run down to so many seconds. */
  const until = async (seconds) => {
    const [, m, s] = (
      await page.getByRole("timer", { name: "Your clock" }).innerText()
    ).match(/(\d+):(\d+)/);
    await pass((m * 60 + +s - seconds) * 1000);
  };
  await until(8);
  assert.deepEqual(await heard(), [], "Ten seconds are plenty in bullet");
  await until(5);
  await hears(["low"], "The clock runs low");
  await room("Home");
  await room("Play");
  await mine.waitFor();
  await until(3);
  assert.deepEqual(await heard(), [], "It says so once, also after a break");
  await until(-1);
  await hears(["end"], "Out of time");
  await page.clock.resume();
  await shot("bot-end");

  // Board vision before the first round.
  const ways = group("Ways to train"),
    vision = async () => {
      await room("Puzzles");
      await ways.locator(".entry", { hasText: "Board vision" }).click();
      await page.locator(".vision-start").waitFor();
    },
    drill = (id) => page.locator(".entry[data-drill=" + id + "]"),
    best = (id) => drill(id).locator(".lead").innerText(),
    /** From a round to all exercises. */
    back = () => page.getByTitle("All exercises").click(),
    stage = (s) =>
      page.locator('.vision-round[data-phase="' + s + '"]').waitFor(),
    call = page.locator(".vision-call b"),
    scored = (n) => page.locator('.gauge [data-score="' + n + '"]').waitFor(),
    bad = page.locator('.vision-round .square[data-mark="bad"]');
  /** The rounds that count. On the page's clock midnight may have passed. */
  const drills = () =>
    page.evaluate(() =>
      Object.values(JSON.parse(localStorage.activity || "{}")).reduce(
        (sum, day) => sum + day.drills,
        0,
      ),
    );
  await vision();
  await fits("start-new");
  assert.equal(await page.locator(".vision-map > span").count(), 64);
  assert.equal(await go.innerText(), "Learn them");
  assert.equal(
    await page.locator("[data-score]").count(),
    0,
    "Nothing is counted before the start",
  );
  await freeze();
  await page.keyboard.press("Enter");
  await stage("run");
  const labels = page.locator(".vision-round .square small");
  assert.equal(await labels.count(), 16);
  assert.equal(
    await labels.filter({ visible: true }).count(),
    0,
    "The names on the board are hidden",
  );
  // A click at once is the rest of a double click, not an answer.
  await pass(300);
  // One miss, then squares by mouse and one with the arrow keys.
  const asked = await call.innerText();
  await square(asked === "a1" ? "b1" : "a1").click();
  await bad.waitFor();
  await pass(500);
  await hears(["wrong"], "A wrong square");
  let longest;
  for (let i = 1; i <= 14; i++) {
    longest = await call.innerText();
    await pass(400 + 160 * i);
    await square(longest).click();
    await scored(i);
    // So is a second one on the same square.
    if (i === 1) await square(longest).click();
  }
  await heard();
  await pass(500);
  // The arrow keys work without a click on the board first.
  const goal = parseSquare(await call.innerText());
  // The frame starts at e4 with the first key.
  await page.keyboard.press("ArrowUp");
  let [f, r] = [4, 4];
  for (; f < goal % 8; f++) await page.keyboard.press("ArrowRight");
  for (; f > goal % 8; f--) await page.keyboard.press("ArrowLeft");
  for (; r < goal >> 3; r++) await page.keyboard.press("ArrowUp");
  for (; r > goal >> 3; r--) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await scored(15);
  await hears(["move"], "A square that was found");
  // Every answer has its square, and the miss is one of them.
  const climb = page.locator(".climb");
  assert.equal(await climb.getAttribute("aria-label"), "15 of 16 right");
  assert.equal(await climb.locator("[data-mark=wrong]").count(), 1);
  await fits("squares");
  await pass(60000);
  await stage("done");
  await page.clock.resume();
  await hears(["end"], "The minute is over");
  await fits("squares-done");
  assert.match(await title.innerText(), /^15\s+squares$/);
  assert.match(
    await words.innerText(),
    RegExp("Your best yet! You looked for " + longest + " the longest\\.$"),
  );
  assert.match(await page.locator(".sum").innerText(), /^1\s+missed\b/);
  assert.equal(await drills(), 1, "A finished round counts");
  await back();
  assert.equal(await best("squares"), "15");

  // Colors, by click and by key. A wrong one takes a point back.
  await drill("colors").click();
  await freeze();
  await go.click();
  await pass(300);
  const light = (k) => (parseSquare(k) + (parseSquare(k) >> 3)) % 2 === 1;
  for (let i = 1; i <= 6; i++) {
    const k = await call.innerText();
    if (i % 2) await button(light(k) ? "Light" : "Dark").click();
    else await page.keyboard.press(light(k) ? "ArrowLeft" : "ArrowRight");
    await scored(i);
    await pass(700);
  }
  const k = await call.innerText();
  await button(light(k) ? "Dark" : "Light").click();
  await scored(5);
  await fits("colors");
  await pass(60000);
  await stage("done");
  await page.clock.resume();
  await fits("colors-done");
  assert.match(await title.innerText(), /^5\s+points$/);
  await back();
  await heard();

  // The knight: a jump that is none, then the shortest ways, past pawns.
  await drill("knight").click();
  await freeze();
  await go.click();
  await pass(300);
  const place = async (what) => {
    const at = await page
      .locator(what)
      .evaluate((e) => [
        Math.round(parseFloat(e.style.left) / 12.5),
        Math.round(parseFloat(e.style.top) / 12.5),
      ]);
    return at[0] + 8 * (7 - at[1]);
  };
  const pawns = () =>
    page
      .locator(".vision-field .square:has(.piece)")
      .evaluateAll((all) => all.map((e) => e.dataset.square));
  const name = (n) => "abcdefgh"[n % 8] + ((n >> 3) + 1);
  for (let i = 1; i <= 8; i++) {
    const to = await place(".vision-layer .goal"),
      shut = new Set();
    // The student plays White, so the pawns are black and hit downward.
    for (const s of await pawns()) {
      const n = parseSquare(s);
      shut.add(n);
      if (n % 8) shut.add(n - 9);
      if (n % 8 < 7) shut.add(n - 7);
    }
    const far = new Map([[to, 0]]);
    for (const n of far.keys())
      for (const m of knightAttacks(n))
        if (!far.has(m) && !shut.has(m)) far.set(m, far.get(n) + 1);
    let at = await place(".walker");
    if (i === 2) {
      await heard();
      await square(name(at ^ 1)).click();
      await words.getByText("A knight does not jump like that.").waitFor();
      await pass(500);
      await hears(["wrong"], "No such jump");
    }
    if (i === 8) await fits("knight");
    while (at !== to) {
      at = [...knightAttacks(at)].find((m) => far.get(m) === far.get(at) - 1);
      await square(name(at)).click();
      await page.waitForFunction(
        ([x, y]) => {
          const e = document.querySelector(".walker");
          return (
            Math.round(parseFloat(e.style.left) / 12.5) === x &&
            Math.round(parseFloat(e.style.top) / 12.5) === y
          );
        },
        [at % 8, 7 - (at >> 3)],
      );
    }
    // The jump that was none took a point back.
    await scored(i > 1 ? i - 1 : i);
    // The next one is laid out after a breath.
    await pass(400);
  }
  await pass(60000);
  await stage("done");
  await page.clock.resume();
  await fits("knight-done");
  for (const what of [".goal", ".route"])
    assert.equal(
      await page.locator(".vision-layer " + what).count(),
      1,
      "The way that was left leads to the flag",
    );
  await back();
  await heard();

  // A game without the pieces. The answer is worked out from what is on screen.
  await drill("follow").click();
  await go.click();
  await stage("look");
  assert.deepEqual(await heard(), [], "An exercise is chosen in silence");
  await fits("follow-look");
  for (let i = 1; i <= 6; i++) {
    const count = parseInt(await page.locator(".gauge b").first().innerText());
    if (i === 1) await freeze();
    await button("Hide the pieces").click();
    await stage("moves");
    if (i === 1) {
      await pass(900);
      await call.waitFor();
      // Not one piece is left to look at.
      await page.waitForFunction(() =>
        [...document.querySelectorAll(".vision-round .piece")].every(
          (e) => getComputedStyle(e).opacity === "0",
        ),
      );
      await fits("follow-moves");
    }
    for (let n = 0; n <= count + 1; n++) await pass(1800);
    await stage("ask");
    if (i === 1) await page.clock.resume();
    assert.equal((await heard()).length, count, "One sound for each move");
    const listed = await page
      .locator(".vision-moves .turn > span")
      .allTextContents();
    assert.equal(
      // A line that begins with Black has "…" in the place of White's move.
      listed.filter((san) => san && san !== "…").length,
      /^Where is the/.test(await title.innerText()) ? 0 : count,
      "The list of moves does not give the answer away",
    );
    if (i === 1) await fits("follow-ask");
    const answer = await page.evaluate(
      () => document.querySelector(".vision-round").dataset.answer,
    );
    // The second game is given up, and in the fourth the answer is wrong.
    const other = (answer.startsWith("a1") ? "h8b8" : "a1c1").slice(
      0,
      answer.length,
    );
    if (i === 2) await button("Show me").click();
    else
      for (const s of (i === 4 ? other : answer).match(/../g))
        await square(s).click();
    await stage("told");
    assert.equal(
      await title.innerText(),
      { 2: "Here it is", 4: "Not quite" }[i] || "Exactly!",
    );
    assert.equal(await bad.count(), i === 4 ? other.length / 2 : 0);
    await hears([i === 2 || i === 4 ? "wrong" : "right"], "The verdict");
    await page.waitForTimeout(600);
    if (i < 3) await fits("follow-told-" + i);
    if (i === 3) {
      // Reached with the keyboard, Enter presses the button and does not go on.
      await button("Replay").focus();
      await page.keyboard.press("Enter");
      for (let n = 0; n <= count + 1; n++) await pass(900);
      await page
        .locator(".acts button:enabled", { hasText: "Replay" })
        .waitFor();
      assert.equal((await heard()).length, count + 1);
    }
    await button(i === 6 ? "Finish" : "Next").click();
    if (i < 6) await stage("look");
  }
  await stage("done");
  // Right ones had three, three, three and four moves.
  assert.match(
    await words.innerText(),
    /^4\s+moves in your head\s+Your best yet! 4 of 6 right\.$/,
  );
  await fits("follow-done");
  await back();
  assert.equal(await best("follow"), "4");
  assert.equal(await drills(), 4);
  await page.getByTitle("Back to the puzzles").click();
  await ways.waitFor();
  assert.deepEqual(await heard(), [], "The way back is silent");

  // The start screen knows all of it, also after a restart.
  await page.reload();
  await vision();
  assert.equal(
    await page.locator('.entry[data-drill][title^="Best "]').count(),
    4,
  );
  const first = page.locator(".vision-map > span").first();
  await button("Black").click();
  assert.match(await first.innerText(), /^h1/);
  await button("White").click();
  assert.match(await first.innerText(), /^a8/);
  // Weeks of rounds: every square was looked for.
  const slowest = await page.evaluate(() => {
    const s = JSON.parse(localStorage.vision);
    for (let n = 0; n < 64; n++)
      s.squares["abcdefgh"[n % 8] + ((n >> 3) + 1)] = [
        6,
        Math.round(
          900 +
            260 * Math.abs((n % 8) - 3.5) * (1 + Math.sin(n * 7) / 2) +
            90 * (n >> 3),
        ),
      ];
    s.recent.squares = [12, 14, 13, 17, 19, 18, 22, 24];
    s.best.squares = 24;
    localStorage.vision = JSON.stringify(s);
    return Object.entries(s.squares).sort((a, b) => b[1][1] - a[1][1])[0][0];
  });
  await page.reload();
  await vision();
  await words.getByText("You look longest for " + slowest + ".").waitFor();
  assert.equal(await page.locator(".vision-map b").count(), 7);
  for (const id of ["squares", "colors", "knight", "follow"]) {
    await drill(id).click();
    await page.locator(".vision-start[data-sample=" + id + "]").waitFor();
    await fits("start-" + id);
  }
  // With earlier rounds to compare with, seen from the black side.
  await button("Black").click();
  await drill("squares").click();
  await fits("again-ready");
  await freeze();
  // The picture on the left starts a round as well.
  await page.locator(".vision-start").click();
  await stage("run");
  assert.equal(
    await page.locator(".square").first().getAttribute("data-square"),
    "h1",
  );
  await pass(300);
  for (let i = 1; i <= 12; i++) {
    const name = await call.innerText();
    await pass(1500);
    await square(name).click();
    await scored(i);
  }
  await pass(60000);
  await stage("done");
  await page.clock.resume();
  await fits("again-done");
  await back();
  // The longest games, with all the pieces on the board.
  await page.evaluate(() => {
    localStorage.vision = JSON.stringify({
      ...JSON.parse(localStorage.vision),
      recent: { follow: [6, 9, 12, 18] },
      level: 24,
    });
  });
  await page.reload();
  await vision();
  await drill("follow").click();
  await go.click();
  await stage("look");
  await fits("long-look");
  await freeze();
  await button("Hide the pieces").click();
  await stage("moves");
  for (let n = 0; n < 20; n++) await pass(1100);
  await fits("long-moves");
  for (let n = 0; n < 8; n++) await pass(1100);
  await stage("ask");
  await page.clock.resume();
  await fits("long-ask");
  await button("Show me").click();
  await fits("long-told");
  // Giving up on the rest as well: the end of a round without a right answer.
  for (let i = 2; i <= 6; i++) {
    await button("Next").click();
    await stage("look");
    await button("Hide the pieces").click();
    for (let n = 0; n < 28; n++) await pass(1100);
    await stage("ask");
    await button("Show me").click();
  }
  await button("Finish").click();
  await stage("done");
  assert.match(
    await words.innerText(),
    /^Not your round\s+The next games will be shorter\. 0 of 6 right\.$/,
  );
  assert.equal(await page.locator(".vision-rounds > div").count(), 5);
  await fits("long-done");
  assert.deepEqual(spills, []);
}
