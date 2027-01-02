import { misfits, moment, painting, patience } from "./test-window.mjs";
import { _electron } from "playwright-core";
import { resolve } from "node:path";
import { mkdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
// VESPER_EXE tests another packaged copy, such as the one that is given away.
const other = process.env.VESPER_EXE;
const packed = process.argv.includes("--packed") || !!other;
const env = {
  ...process.env,
  LOCALAPPDATA: resolve(".tmp/bots-" + Date.now()),
};
mkdirSync(env.LOCALAPPDATA, { recursive: true });
const app = await _electron.launch({
  executablePath: resolve(
    other ||
      (packed
        ? "release/Vesper-Bots/Vesper.exe"
        : "node_modules/electron/dist/electron.exe"),
  ),
  args: [...(packed ? [] : ["."]), "--vesper-test", ...painting],
  env,
});
const page = await app.firstWindow();
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e);
  console.error(e);
});
page.setDefaultTimeout(moment);
const button = (name) =>
    page.getByRole("button", { name, exact: true }).first(),
  click = async (name) => button(name).click();
// The review on screen is finished.
const reviewed = () =>
  page
    .locator(".tally")
    .getByText("Accuracy", { exact: true })
    .waitFor({ timeout: patience });
/** It is the student's turn, and nothing else is to be said. */
const myMove = () =>
  page
    .getByRole("status")
    .filter({ hasText: /^Your move$/ })
    .waitFor();
const opponent = (name) =>
  page.locator(".wall button").filter({ hasText: name }).click();
/** Opens a game from the list. The first click puts it on the board. */
const game = async (text) => {
  const row = page.locator(".game").filter({ hasText: text }).first(),
    name = row.locator(".name");
  if ((await row.getAttribute("aria-current")) === null) await name.click();
  await name.click();
};
/** Every clock there is, in groups by speed. */
const times = page.getByRole("group", { name: /^(Bullet|Blitz|Rapid|Long)$/ });
const resign = async () => {
  await click("Resign");
  await page.locator(".acts .sure").click();
};
const rows = page.locator(".scroller .turn");
const square = (s) => page.locator("[data-square=" + s + "]");
// What the opponents can say, read from where it is written.
const words = readFileSync("src/lines.ts", "utf8"),
  quoted = (text) => [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const lines = (kind) =>
  [
    ...words.matchAll(RegExp("\\n\\s+" + kind + ": \\[([^\\]]*)\\]", "g")),
  ].flatMap((m) => quoted(m[1]));
const intros = [
  ...readFileSync("src/rivals.ts", "utf8").matchAll(/intro:\s+"([^"]+)"/g),
].map((m) => m[1]);
/** The text begins with this line. A name or a number may be filled in, and a
 * finished game is talked over after it. */
const begins = (text) => (line) =>
  RegExp(
    "^" +
      line.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\w+\}/g, ".+") +
      "( |$)",
  ).test(text);
/** The opponent says a line for one of these occasions. */
const says = async (...kinds) => {
  const text = await page.locator(".bot-speech").innerText(),
    all = kinds.flatMap((k) =>
      k === "hello" ? [...lines(k), ...intros] : lines(k),
    );
  assert.ok(
    all.length > 2 && all.some(begins(text)),
    text + " is not " + kinds,
  );
};
const move = async (a, b) => {
  await square(a).click();
  await square(b).click();
};
const shot = async (name) => {
  await page.waitForTimeout(220);
  await page.screenshot({ path: ".tmp/bot-" + name + ".png" });
};
const size = async (w, h) => {
  await app.evaluate(
    ({ BrowserWindow }, sz) => BrowserWindow.getAllWindows()[0].setSize(...sz),
    [w, h],
  );
  await page.waitForTimeout(240);
};
const fits = async () => assert.deepEqual(await page.evaluate(misfits), []);
try {
  // The example game is reviewed on its first visit.
  await click("Games");
  await game("");
  await reviewed();
  await click("Play");
  assert.equal(await page.locator(".wall button").count(), 11);
  assert.equal(await page.locator(".echo-pick").count(), 1);
  await opponent("Ember");
  await shot("roster");
  await fits();
  await size(1060, 720);
  await shot("compact");
  await fits();
  await click("Black");
  assert.equal(await times.getByRole("button").count(), 13);
  await click("3 + 2");
  assert.deepEqual(await times.locator("[aria-pressed=true]").allInnerTexts(), [
    "3 + 2",
  ]);
  await click("Play Ember");
  await myMove();
  // It has more than one way to begin.
  const begun = await page.locator(".move").first().innerText();
  assert.ok(["e4", "f4", "b4"].includes(begun), begun);
  await says("hello");
  await move("e7", "e5");
  await myMove();
  if (begun === "e4")
    assert.equal(await rows.last().locator(".move").first().innerText(), "f4");
  await shot("game-small");
  await fits();
  await click("Take back");
  assert.equal(await rows.count(), 1);
  await says("takeback");
  await move("c7", "c6");
  await myMove();
  await size(1410, 940);
  await shot("game");
  await fits();
  // Another room, or a restart: the game waits.
  await click("Games");
  await page.locator(".game").first().waitFor();
  await click("Play");
  await myMove();
  await page.reload();
  await click("Play");
  await myMove();
  assert.equal(await rows.count(), 2);
  await says("resume");
  await click("Flip board");
  await click("Turn chat off");
  assert.equal(await page.locator(".bot-speech").count(), 0);
  await click("Turn chat on");
  await click("Resign");
  await click("Keep playing");
  await resign();
  await button("Review").waitFor();
  await says("wonResign");
  await shot("result");
  await click("Rematch");
  await myMove();
  // It remembers the game that just ended.
  await says("rematch", "again", "hello", "youResigned");
  await click("Opponents");
  await opponent("Pip");
  await click("White");
  await click("No timer");
  await click("Play Pip");
  await move("e2", "e4");
  await click("Take back");
  await page.waitForTimeout(1100);
  assert.equal(await rows.count(), 0);
  await says("takeback");
  await move("e2", "e4");
  await myMove();
  await resign();
  // A one-minute game against the opponent that thinks longest: it answers
  // within its share of the clock.
  await click("Opponents");
  await opponent("Onyx");
  await click("1 min");
  await click("Play Onyx");
  const seconds = async () => {
    const [m, sec] = (
      await page.locator(".bot-player strong").first().innerText()
    )
      .split(":")
      .map(Number);
    return m * 60 + sec;
  };
  // Moves that no reply can meet with a check, whatever the opponent plays.
  for (const [n, [a, b]] of [
    ["g2", "g3"],
    ["f1", "g2"],
    ["g1", "f3"],
    ["e1", "g1"],
  ].entries()) {
    await move(a, b);
    await rows.nth(n).locator(".move").nth(1).waitFor();
  }
  const spent = 60 - (await seconds());
  assert.ok(
    spent >= 0 && spent <= 7,
    "Onyx spent " + spent + " s on four moves",
  );
  await resign();
  await click("Review");
  await reviewed();
  await shot("review");
  // The game of the other color opens from its side.
  await click("Games");
  await game("Ember");
  await reviewed();
  assert.equal(await page.locator(".tally .me").innerText(), "You");
  assert.equal(
    await page.locator("[data-square]").first().getAttribute("data-square"),
    "h1",
  );
  console.log(
    "Roster, clocks, black gambit, engine reply, chat, bullet, resume, cancel, rematch, review and side passed",
  );
  await click("Games");
  await click("Add games");
  await page
    .getByLabel("PGN")
    .fill(
      '[FEN "2kr3r/pp1n1ppp/2p5/5q2/2B2B2/5Q2/8/6K1 w - - 0 1"]\n\n1. Qxc6+ bxc6 2. Ba6# 1-0',
    );
  await click("Add");
  await reviewed();
  await page
    .locator(".tally")
    .getByRole("button", { name: "Brilliant", exact: true })
    .click();
  assert.equal(
    await page.locator(".square .badge").getAttribute("aria-label"),
    "Brilliant",
  );
  assert.match(await page.locator(".title h1").innerText(), /is brilliant!/);
  await shot("brilliant");
  console.log("Brilliant queen offer and !! badge passed");
  assert.deepEqual(errors, []);
} finally {
  console.log((await page.locator("body").innerText()).slice(-600));
  await shot("end");
  await app.close();
}
