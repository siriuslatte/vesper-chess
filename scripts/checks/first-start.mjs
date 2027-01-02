// The first start: the coach asks three short questions, once and only to
// somebody who has nothing in the app yet.
import { misfits } from "../test-window.mjs";
export const start = { env: { VESPER_ASKS: "welcome" } };
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
export default async function check({ page, button, shot, size, assert }) {
  const box = page.getByRole("dialog", { name: "Welcome" }),
    home = page.locator(".stage.home"),
    title = (text) => box.locator(".say h1", { hasText: text }).waitFor(),
    press = (name) => box.getByRole("button", { name, exact: true }).click(),
    saved = (key) => page.evaluate((k) => localStorage.getItem(k), key);
  /** Everything is in sight, whatever the size of the window. */
  const fits = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(150);
      assert.deepEqual(await page.evaluate(misfits), [], what + " at " + w);
      // Nothing of Home looks out from behind it.
      assert.ok(
        await box.evaluate((b) => {
          const r = b.getBoundingClientRect(),
            behind = document
              .querySelector(".stage.home")
              .getBoundingClientRect();
          return r.left <= behind.left && r.right >= behind.right;
        }),
        what + " at " + w,
      );
      await shot(what + "-" + w);
    }
    await size(1440, 900);
  };
  await title("What should I call you?");
  // There is nothing to go on with yet.
  assert.equal(
    await box.getByRole("button", { name: "Next" }).isEnabled(),
    false,
  );
  await fits("name");
  // The other way to say it: an account. Its form is the one of Accounts.
  await press("My chess account");
  await box.getByLabel("User name").waitFor();
  await fits("account");
  await press("My name");
  await box.getByLabel("Your name").fill("  Arden ");
  await page.keyboard.press("Enter");
  await title("Nice to meet you, Arden.");
  await fits("level");
  await press("I play a lot");
  await title(/What do you want\s*to work on first\?/);
  await fits("goal");
  await press("Endgames");
  await box.waitFor({ state: "detached" });
  assert.deepEqual(JSON.parse(await saved("student")), {
    name: "Arden",
    level: "regular",
    goal: "endgames",
  });
  assert.equal(JSON.parse(await saved("puzzles")).rating, 1300);
  // What was wished for is the first thing of the day.
  assert.equal(
    await page.locator('[aria-label="Today"] [aria-current]').innerText(),
    "1\nEndgame\nQueen and king",
  );
  await shot("home");
  // Never again.
  await page.reload();
  await home.waitFor();
  assert.equal(await box.count(), 0);
  // Skip leaves at once, and that is an answer as well.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await press("Skip");
  await box.waitFor({ state: "detached" });
  assert.equal(await saved("student"), "{}");
  assert.equal(await saved("puzzles"), null);
  await page.reload();
  await home.waitFor();
  assert.equal(await box.count(), 0);
  // Somebody with anything saved is no stranger.
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("screen", "library");
  });
  await page.reload();
  await home.waitFor();
  assert.equal(await box.count(), 0);
  // The name can be changed in Settings.
  await button("Settings").click();
  await page
    .getByRole("dialog", { name: "Settings" })
    .getByLabel("Your name")
    .fill("Blake");
  assert.equal(JSON.parse(await saved("student")).name, "Blake");
}
