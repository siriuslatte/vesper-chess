// The first start: the coach asks three short questions, once and only to
// somebody who has nothing in the app yet.
export const start = { env: { VESPER_ASKS: "welcome" } };
const sizes = [
  [1044, 681],
  [1366, 700],
  [1920, 1080],
];
export default async function check({ page, button, shot, size, assert }) {
  const box = page.locator(".welcome"),
    saved = (key) => page.evaluate((k) => localStorage.getItem(k), key);
  /** Everything is on the screen, whatever its size. */
  const whole = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      assert.ok(
        await box.evaluate(
          (b) =>
            b.scrollHeight <= b.clientHeight &&
            b.scrollWidth <= b.clientWidth &&
            [...b.querySelectorAll("button, h1")].every((x) => {
              const r = x.getBoundingClientRect();
              return r.top >= 0 && r.bottom <= innerHeight;
            }),
        ),
        what + " at " + w,
      );
      await shot(what + "-" + w);
    }
  };
  await box.getByText("What should I call you?").waitFor();
  await whole("name");
  // The other way to say it: an account. Its form is the one of Home.
  await box.getByRole("button", { name: "My chess account" }).click();
  await box.getByLabel("User name").waitFor();
  await whole("account");
  await box.getByRole("button", { name: "My name" }).click();
  await box.getByLabel("Your name").fill("  Arden ");
  await page.keyboard.press("Enter");
  await box.getByText("Nice to meet you, Arden.").waitFor();
  await whole("level");
  await box.getByRole("button", { name: "I play a lot" }).click();
  await box.getByText("What do you want to work on first?").waitFor();
  await whole("goal");
  await box.getByRole("button", { name: "Endgames" }).click();
  await box.waitFor({ state: "detached" });
  assert.deepEqual(JSON.parse(await saved("student")), {
    name: "Arden",
    level: "regular",
    goal: "endgames",
  });
  assert.equal(JSON.parse(await saved("puzzles")).rating, 1300);
  assert.match(await page.locator(".hello h1").innerText(), /, Arden\??$/);
  assert.equal(
    await page.locator(".focus h3").innerText(),
    "You wanted endgames",
  );
  await shot("home");
  // Never again.
  await page.reload();
  await page.locator(".home").waitFor();
  assert.equal(await box.count(), 0);
  // Skip leaves at once, and that is an answer as well.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await box.waitFor();
  await box.getByRole("button", { name: "Skip" }).click();
  await box.waitFor({ state: "detached" });
  assert.equal(await saved("student"), "{}");
  assert.equal(await saved("puzzles"), null);
  await page.reload();
  await page.locator(".home").waitFor();
  assert.equal(await box.count(), 0);
  // Somebody with anything saved is no stranger.
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("screen", "library");
  });
  await page.reload();
  await page.locator(".home").waitFor();
  assert.equal(await box.count(), 0);
  // The name can be changed in Settings.
  await button("Settings").click();
  await page.locator(".modal").getByLabel("Your name").fill("Blake");
  assert.equal(JSON.parse(await saved("student")).name, "Blake");
}
