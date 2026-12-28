// The Mistakes and the Opponents page of the Progress room, with the season,
// with evenings of two games each, and with next to no games.
import { season } from "../../tests/season.ts";
export const start = { season: true };
const sizes = [
  [1044, 681, "small"],
  [1366, 700, "laptop"],
  [1394, 900, "usual"],
  [1920, 1080, "large"],
];
export default async function check(t) {
  const { page, room, shot, size, assert, button } = t;
  const text = (at) => page.locator(at).first().innerText(),
    tab = (id) => page.locator('.insights [data-tab="' + id + '"]').click();
  /** Nothing is cut off or wider than the window. */
  const pictures = async (what) => {
    for (const [w, h, name] of sizes) {
      await size(w, h);
      await page.waitForTimeout(300);
      await shot(what + "-" + name);
      const cut = await page.evaluate(() => {
        const scroll = document.querySelector(".train-scroll"),
          out = scroll.scrollWidth > scroll.clientWidth ? ["page"] : [];
        if (document.documentElement.scrollHeight > innerHeight)
          out.push("window");
        for (const e of scroll.querySelectorAll(
          "b, h2, h3, p, .card, .mistakes-list span:first-child, .duel-row span",
        ))
          if (e.clientWidth && e.scrollWidth > e.clientWidth + 1)
            out.push(e.className + ": " + e.textContent.slice(0, 40));
        return out;
      });
      assert.deepEqual(cut, [], what + " " + name);
    }
    await size(1394, 900);
  };
  await room("Progress");
  await tab("mistakes");
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.locator('[data-kind="hung"]').waitFor();
  assert.match(await text(".mistakes-span"), /^30 games/);
  assert.equal(
    await page.locator(".mistakes-list .mistakes-slices").count(),
    11,
  );
  await pictures("mistakes");
  await page.locator('[data-kind="hung"]').click();
  assert.equal(await text(".mistakes-one h3"), "Hanging pieces");
  assert.equal(await page.locator(".mistakes-boards .diagram").count(), 3);
  // A board opens the game at that move, and the way back finds the same kind.
  await page.locator(".mistakes-boards button").first().click();
  await page.locator(".insights").waitFor({ state: "detached" });
  await room("Progress");
  await tab("mistakes");
  assert.equal(await text(".mistakes-one h3"), "Hanging pieces");

  await tab("duel");
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.locator(".duel-row").first().waitFor();
  assert.equal(await page.locator(".duel-row").count(), 6);
  assert.equal(await page.locator(".duel-labels > div").count(), 11);
  assert.ok((await page.locator(".duel-strip button").count()) > 5);
  // Games days apart say nothing about the game after a loss.
  assert.equal(await page.locator('[data-habit="loss"]').count(), 0);
  await pictures("opponents");
  await page.locator('[data-turns="won"] .duel-strip button').first().click();
  await page.locator(".insights").waitFor({ state: "detached" });

  /** Starts again with only these games in the library. */
  const restart = async (list) => {
    await page.evaluate(async (list) => {
      const db = await new Promise((ok) => {
        const r = indexedDB.open("vesper", 1);
        r.onsuccess = () => ok(r.result);
      });
      await new Promise((ok) => {
        const tx = db.transaction("studies", "readwrite"),
          all = tx.objectStore("studies");
        all.clear();
        for (const s of list) all.put(s);
        tx.oncomplete = ok;
      });
      db.close();
    }, list);
    await page.reload();
    await room("Progress");
    await tab("duel");
  };
  // Twenty evenings of two games. Every other one begins with a loss.
  const games = season(),
    lost = (g) =>
      g.pgn.includes('[Result "' + (g.own === "White" ? "0-1" : "1-0") + '"]'),
    losses = games.filter(lost),
    others = games.filter((g) => !lost(g)),
    now = new Date();
  await restart(
    Array.from({ length: 20 }, (_, i) => {
      const at = (minute) =>
          new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() - 1 - i,
            18,
            minute,
          ).getTime(),
        copy = (g, n, date) => ({
          ...g,
          id: "evening-" + i + "-" + n,
          pgn: g.pgn.replace(/\[TimeControl "[^"]+"\]/, '[TimeControl "180"]'),
          date,
        }),
        first = i % 2 ? losses : others;
      return [
        copy(first[i % first.length], 0, at(0)),
        copy(games[(i * 7) % games.length], 1, at(30)),
      ];
    }).flat(),
  );
  await page.locator('[data-habit="loss"]').waitFor();
  assert.match(await text('[data-habit="loss"]'), /After a loss 10 games/);
  await pictures("evenings");
  // Two games are too few for either page.
  await restart(games.slice(-2));
  await button("Play a bot").waitFor();
  await shot("duel-two");
  await tab("mistakes");
  await button("Play a bot").waitFor();
  await shot("mistakes-two");
}
