import { moment, painting, patience } from "./test-window.mjs";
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
const reviewed = () => button("Review again").waitFor({ timeout: patience });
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
/** The opponent's bubble shows a line for one of these occasions. */
const says = async (...kinds) => {
  const text = await page.locator(".bot-speech blockquote").innerText(),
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
const fits = async () =>
  assert.deepEqual(
    await page.evaluate(() => [
      document.body.scrollWidth <= window.innerWidth,
      document.body.scrollHeight <= window.innerHeight,
      [
        ...document.querySelectorAll(
          ".profile-body,.bot-profile,.bot-desk,header,.rival-grid button",
        ),
      ].every(
        (e) =>
          e.scrollHeight <= e.clientHeight + 1 &&
          e.scrollWidth <= e.clientWidth + 1,
      ),
    ]),
    [true, true, true],
  );
try {
  // The app opens on Home. The example game is reviewed on its first visit.
  await click("Review");
  await reviewed();
  await click("Play bots");
  assert.equal(await page.locator(".rival-grid button").count(), 10);
  assert.equal(await page.locator(".echo-pick").count(), 1);
  await page.locator(".rival-grid button").filter({ hasText: "Ember" }).click();
  await shot("roster");
  await fits();
  await size(1060, 720);
  await shot("compact");
  await fits();
  await click("Black");
  // Every clock by speed, as one sheet.
  await click("Time control");
  assert.deepEqual(await page.locator(".clock-menu h3").allInnerTexts(), [
    "Bullet",
    "Blitz",
    "Rapid",
  ]);
  assert.equal(await page.locator(".clock-menu button").count(), 13);
  await shot("clocks");
  await fits();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".clock-menu").count(), 0);
  await click("Time control");
  await click("3 + 2");
  assert.match(await button("Time control").innerText(), /3 \+ 2\s*Blitz/);
  await click("Play Ember");
  await page.getByText("Your move", { exact: true }).waitFor();
  // It has more than one way to begin.
  const begun = await page.locator(".bot-log b").first().textContent();
  assert.ok(["e4", "f4", "b4"].includes(begun), begun);
  await says("hello");
  await move("e7", "e5");
  await page.getByText("Your move", { exact: true }).waitFor();
  const second = await page
    .locator(".bot-log>div:last-child b")
    .first()
    .textContent();
  if (begun === "e4") assert.equal(second, "f4");
  await shot("game-small");
  await fits();
  await click("Take back");
  assert.equal(await page.locator(".bot-log>div").count(), 1);
  await says("takeback");
  await move("c7", "c6");
  await page.getByText("Your move", { exact: true }).waitFor();
  await size(1410, 940);
  await shot("game");
  await fits();
  await click("Save & leave");
  await reviewed();
  await click("Play bots");
  await page.getByText("Your move", { exact: true }).waitFor();
  await page.reload();
  await click("Play bots");
  await page.getByText("Your move", { exact: true }).waitFor();
  assert.equal(await page.locator(".bot-log>div").count(), 2);
  await says("resume");
  await click("Flip board");
  await click("Chat on");
  assert.equal(await page.locator(".bot-speech").count(), 0);
  await click("Chat off");
  await click("Resign");
  await click("Keep playing");
  await click("Resign");
  await click("Confirm resignation");
  await button("Review game").waitFor();
  await says("wonResign");
  await shot("result");
  await click("Rematch");
  await page.getByText("Your move", { exact: true }).waitFor();
  // It remembers the game that just ended.
  await says("rematch", "again", "hello", "youResigned");
  await click("Change opponent");
  await page.locator(".rival-grid button").filter({ hasText: "Pip" }).click();
  await click("White");
  await click("Time control");
  await click("No timer");
  await click("Play Pip");
  await move("e2", "e4");
  await click("Take back");
  await page.waitForTimeout(1100);
  assert.equal(await page.locator(".bot-log>div").count(), 0);
  await says("takeback");
  await move("e2", "e4");
  await page.getByText("Your move", { exact: true }).waitFor();
  await click("Resign");
  await click("Confirm resignation");
  // A one-minute game against the opponent that thinks longest: it answers
  // within its share of the clock.
  await click("Change opponent");
  await page.locator(".rival-grid button").filter({ hasText: "Onyx" }).click();
  await click("Time control");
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
    await page
      .locator(".bot-log>div")
      .nth(n)
      .locator("b")
      .nth(1)
      .filter({ hasText: /\S/ })
      .waitFor();
  }
  const spent = 60 - (await seconds());
  assert.ok(
    spent >= 0 && spent <= 7,
    "Onyx spent " + spent + " s on four moves",
  );
  await click("Resign");
  await click("Confirm resignation");
  await click("Review game");
  await reviewed();
  await shot("review");
  await click("Library");
  await page.locator(".game").filter({ hasText: "Ember" }).first().click();
  await reviewed();
  await click("Coach");
  assert.equal(
    await page.getByLabel("Side", { exact: true }).inputValue(),
    "Black",
  );
  console.log(
    "Roster, clocks, black gambit, engine reply, chat, bullet, save, resume, cancel, rematch, review and side passed",
  );
  await click("Import PGN");
  await page
    .locator("textarea")
    .fill(
      '[FEN "2kr3r/pp1n1ppp/2p5/5q2/2B2B2/5Q2/8/6K1 w - - 0 1"]\n\n1. Qxc6+ bxc6 2. Ba6# 1-0',
    );
  await click("Import game");
  await reviewed();
  await page.locator(".sheet button").filter({ hasText: "Brilliant" }).click();
  assert.equal(
    await page.locator(".square .badge").getAttribute("aria-label"),
    "Brilliant",
  );
  assert.match(await page.locator(".bubble h2").innerText(), /is brilliant!/);
  await shot("brilliant");
  console.log("Brilliant queen offer and !! badge passed");
  assert.deepEqual(errors, []);
} finally {
  console.log((await page.locator("body").innerText()).slice(-600));
  await shot("end");
  await app.close();
}
