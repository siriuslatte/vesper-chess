// The Progress room opens from the header and shows all of its pages.
export const start = { season: true };
export default async function check({ page, room, shot, assert }) {
  await room("Progress");
  await page.locator(".insights h1").waitFor();
  assert.deepEqual(
    await page.locator(".insights .sides button").allInnerTexts(),
    ["Overview", "Mistakes", "Opponents", "Openings", "Time", "Week"],
  );
  for (const tab of [
    "mistakes",
    "duel",
    "openings",
    "time",
    "week",
    "trends",
  ]) {
    await page.locator('.insights [data-tab="' + tab + '"]').click();
    await page.locator(".insights .card").first().waitFor();
    await shot(tab);
  }
}
