// The Progress room opens from the header and shows all of its pages, and the
// last one, the road to candidate master, leads on to the four rooms.
import { readFileSync } from "node:fs";
import { misfits } from "../test-window.mjs";
/** The names of all endgame lessons. */
const lessons = [
  ...readFileSync(
    new URL("../../src/endings.ts", import.meta.url),
    "utf8",
  ).matchAll(/^ {4}id: "([^"]+)"/gm),
].map((m) => m[1]);
/** What is saved about a line or an endgame that was trained once. */
const trained = (clean = 1) => ({
  box: 1,
  due: Date.now() + 86400000,
  runs: 1,
  clean,
});
/** As the app names a day, in local time. */
const yesterday = new Date(Date.now() - 86400000).toLocaleDateString("sv");
const lines = [
  ["white", "Italian Game", "e4 e5 Nf3 Nc6 Bc4"],
  ["white", "Ruy Lopez", "e4 e5 Nf3 Nc6 Bb5"],
  ["white", "Queen's Gambit", "d4 d5 c4"],
  ["black", "French Defense", "e4 e6"],
  ["black", "Sicilian Defense", "e4 c5"],
].map(([side, name, moves]) => ({
  id: side + ":" + moves,
  family: name,
  name,
  side,
  sans: moves.split(" "),
}));
export const start = {
  season: true,
  storage: {
    puzzles: JSON.stringify({
      rating: 1480,
      played: 60,
      days: { [yesterday]: [1480, 12, 4] },
    }),
    // Seven lessons are learned. Two were only tried, and an endgame of an own
    // game is no lesson.
    endgames: JSON.stringify({
      ...Object.fromEntries(
        lessons.slice(0, 9).map((id, i) => [id, trained(i < 7 ? 1 : 0)]),
      ),
      "own:season-14:60": trained(),
    }),
    openings: JSON.stringify({
      progress: Object.fromEntries(lines.map((l) => [l.id, trained()])),
      extra: Object.fromEntries(lines.map((l) => [l.id, l])),
    }),
  },
};
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
/** The pages, and something that only this one has. */
const pages = {
  Overview: '[data-tile="accuracy"]',
  Mistakes: "[data-kind]",
  Opponents: '[data-row="accuracy"]',
  Openings: '.scroller[aria-label="Openings"] .entry',
  Time: '[aria-label="Your clock"] .entry',
  Week: '[title="Week before"]',
  Goal: '[aria-label="Goal"] .entry',
};
export default async function check(t) {
  const { page, room, shot, size, assert } = t;
  const group = (name) => page.getByRole("group", { name, exact: true }),
    tabs = group("Progress").getByRole("button"),
    parts = group("Goal").getByRole("button"),
    road = group("Road to candidate master").getByRole("button"),
    title = page.locator(".say h1"),
    words = page.locator(".say p"),
    go = page.locator(".acts .go"),
    flat = (text) => text.replace(/\s+/g, " ").trim(),
    line = async (at) => flat(await at.innerText()),
    all = async (at) => (await at.allInnerTexts()).map(flat);
  const open = async (name) => {
    await tabs.filter({ hasText: name }).click();
    await page.locator(pages[name]).first().waitFor();
    assert.deepEqual(
      await all(group("Progress").locator('[aria-pressed="true"]')),
      [name],
    );
  };
  /** Everything is in sight. */
  const whole = async (what) => {
    await page.waitForTimeout(150);
    assert.deepEqual(await page.evaluate(misfits), [], what);
    await shot(what);
  };
  /** And that whatever the size of the window. */
  const fits = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await whole(what + "-" + w);
    }
    await size(1440, 900);
  };
  await room("Progress");
  assert.deepEqual(await all(tabs), Object.keys(pages));
  for (const [w, h] of sizes) {
    await size(w, h);
    for (const name of Object.keys(pages)) {
      await open(name);
      await whole(name.toLowerCase() + "-" + w);
    }
  }
  await size(1440, 900);

  // The four parts of the road: what is saved, the next stop, what the coach
  // says and where it is trained. The newest game states a rating of 1237.
  const legs = [
    {
      row: "1240 Rating Next 1300",
      says: "60 more points to the next stop. The goal is 2200.",
      cta: "Play a bot",
      to: ".stage.rivals",
    },
    {
      row: "1480 Puzzles Next 1500",
      says: "20 more points to the next stop. The goal is 2600.",
      cta: "Solve puzzles",
      to: ".stage.puzzles",
    },
    {
      row: "7 Endgames Next 10",
      says: "Your endgames have the longest way left. 3 more endgames to the next stop. The goal is 49.",
      cta: "Train endgames",
      to: ".stage.endgames",
    },
    {
      row: "5 Openings Next 6",
      says: "1 more opening line to the next stop. The goal is 24.",
      cta: "Train openings",
      to: ".stage.openings",
    },
  ];
  assert.equal(lessons.length, 49);
  assert.deepEqual(
    await all(parts),
    legs.map((l) => l.row),
  );
  assert.deepEqual(await all(road), [
    "2200 1240 Rating",
    "2600 1480 Puzzles",
    "49 7 Endgames",
    "24 5 Openings",
  ]);
  /** The pawns go from the second rank, which is 0, to the eighth, which is 1. */
  const stand = async (...parts) => {
    const now = await road.evaluateAll((list) =>
      list.map((b) => {
        const box = b.getBoundingClientRect(),
          pawn = b.querySelector(".piece").getBoundingClientRect(),
          rank = (8 * (box.bottom - (pawn.top + pawn.bottom) / 2)) / box.height;
        return (rank - 1.5) / 6;
      }),
    );
    assert.equal(now.length, parts.length);
    assert.ok(
      now.every((x, i) => Math.abs(x - parts[i]) < 0.01),
      now + " and not " + parts,
    );
  };
  await stand(840 / 1800, 680 / 1800, 7 / 49, 5 / 24);
  /** One part is chosen, and everything else is about it. */
  const chosen = async (i) => {
    await parts.nth(i).and(page.locator("[aria-current]")).waitFor();
    assert.equal(await group("Goal").locator("[aria-current]").count(), 1);
    assert.equal(await line(title), "960 points to candidate master");
    assert.equal(await line(words), legs[i].says);
    assert.equal(await line(go), legs[i].cta);
  };
  // It begins with the longest way left. The arrow keys stop at both ends.
  await chosen(2);
  for (const [key, i] of [
    ["ArrowDown", 3],
    ["ArrowDown", 3],
    ["ArrowUp", 2],
    ["ArrowUp", 1],
    ["ArrowUp", 0],
    ["ArrowUp", 0],
    ["ArrowDown", 1],
  ]) {
    await page.keyboard.press(key);
    await chosen(i);
  }
  // The yellow field leads to the room of each part, with the mouse and with
  // Enter, also right after a click on a row or a pawn.
  const enter = () => page.keyboard.press("Enter");
  for (const [i, choose, leave] of [
    [0, () => parts.nth(0).click(), enter],
    [1, () => road.nth(1).click(), enter],
    [2, () => road.nth(2).click(), () => go.click()],
    [3, () => page.keyboard.press("ArrowDown"), () => go.click()],
  ]) {
    await room("Progress");
    await open("Goal");
    await chosen(2);
    await choose();
    await chosen(i);
    await leave();
    await page.locator(legs[i].to).waitFor();
    // The puzzles are the ones that count for the rating.
    if (i === 1)
      assert.match(
        await line(page.getByTitle("Your puzzle rating")),
        /^1480 Rating/,
      );
  }

  // Three parts are where a candidate master has them.
  await page.evaluate(
    ([ids, one]) => {
      const save = (key, value) =>
        localStorage.setItem(key, JSON.stringify(value));
      save("puzzles", { rating: 2650, played: 900 });
      save("endgames", Object.fromEntries(ids.map((id) => [id, one])));
      save("openings", {
        progress: Object.fromEntries(
          Array.from({ length: 24 }, (_, i) => ["white:" + i, one]),
        ),
        extra: {},
      });
    },
    [lessons, trained()],
  );
  await page.reload();
  await room("Progress");
  await open("Goal");
  assert.deepEqual(await all(parts), [
    "1240 Rating Next 1300",
    "2650 Puzzles 2600 reached",
    "49 Endgames 49 reached",
    "24 Openings 24 reached",
  ]);
  await stand(840 / 1800, 1, 1, 1);
  assert.equal(
    await line(words),
    "Your rating has the longest way left. 60 more points to the next stop. The goal is 2200.",
  );
  await page.keyboard.press("ArrowDown");
  assert.equal(
    await line(words),
    "Your puzzles are where a candidate master has them.",
  );
  await fits("goal-far");

  // A new student: no number is made up, and the coach says where they come
  // from.
  await page.evaluate(async () => {
    localStorage.clear();
    localStorage.setItem("pc.stock", "off");
    const db = await new Promise((ok) => {
      const r = indexedDB.open("vesper", 1);
      r.onsuccess = () => ok(r.result);
    });
    await new Promise((ok) => {
      const tx = db.transaction("studies", "readwrite");
      tx.objectStore("studies").clear();
      tx.oncomplete = ok;
    });
    db.close();
  });
  await page.reload();
  await room("Progress");
  await open("Goal");
  assert.deepEqual(await all(parts), [
    "— Rating",
    "— Puzzles",
    "0 Endgames Next 5",
    "0 Openings Next 3",
  ]);
  await stand(0, 0, 0, 0);
  assert.equal(await line(title), "The road to candidate master");
  assert.equal(
    await line(words),
    "Play and review a few games, and I can tell you where you stand.",
  );
  await fits("goal-new");
  await page.keyboard.press("ArrowDown");
  assert.equal(
    await line(words),
    "Solve your first puzzles, and I can tell you where you stand.",
  );
}
