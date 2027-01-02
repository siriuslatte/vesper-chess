// The Openings page of the Progress room: the list, the board where the known
// moves end, the weak spots and the ways out of it to practice.
import { misfits } from "../test-window.mjs";
export const start = { season: true };
/** A few games without a review: most end as soon as the opponent leaves. */
const few = [
  ["1. e4 e5 2. Nf3 a5", "1-0"],
  ["1. e4 e5 2. Nf3 h5", "*"],
  ["1. e4 e5 2. Nf3 Nc6 3. Na3 a5 4. Bc4", "0-1"],
  ["1. d4 d5 2. c4", "1/2-1/2"],
  // One from a position of its own, which belongs to no opening.
  [
    "1. Kd2 Kd7",
    "*",
    '[Opening "Endgame"]\n[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n',
  ],
].map(([moves, result, head = ""], n) => {
  const pgn =
    '[White "Arden"]\n[Black "Birch"]\n[Result "' +
    result +
    '"]\n' +
    head +
    "\n" +
    moves +
    " " +
    result;
  return {
    id: "few-" + n,
    pgn,
    original: pgn,
    saved: [],
    attempts: [],
    date: Date.now() - n * 1e6,
    own: "White",
  };
});
/** Changes the saved games and starts the window again. */
async function rewrite(page, change, more = []) {
  await page.evaluate(
    async ([change, more]) => {
      const db = await new Promise((ok, fail) => {
        const r = indexedDB.open("vesper", 1);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error);
      });
      await new Promise((ok, fail) => {
        const tx = db.transaction("studies", "readwrite"),
          store = tx.objectStore("studies"),
          all = store.getAll();
        all.onsuccess = () => {
          for (const g of all.result) {
            if (change === "repeat" && g.report)
              // The same opening moves again and again, as in a real library.
              for (let n = 1; n <= g.id.length % 3; n++)
                store.put({ ...g, id: g.id + "-" + n, date: g.date - n * 1e7 });
            if (change === "unreviewed") store.put({ ...g, report: undefined });
            if (change === "none") store.delete(g.id);
          }
          for (const g of more) store.put(g);
        };
        tx.oncomplete = ok;
        tx.onabort = () => fail(tx.error);
      });
      db.close();
    },
    [change, more],
  );
  await page.reload();
  await page.locator(".stage").waitFor();
}
// The first one is what the smallest window leaves for the page.
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
export default async function check(t) {
  const { page, room, button, shot, size, assert } = t;
  const flat = (text) => text.replace(/\s+/g, " ").trim(),
    line = async (at) => flat(await at.first().innerText()),
    all = async (at) => (await at.allInnerTexts()).map(flat),
    group = (name) => page.getByRole("group", { name, exact: true }),
    title = page.locator(".say h1"),
    words = page.locator(".say p"),
    acts = page.locator(".acts"),
    list = group("Openings"),
    rows = list.getByRole("button"),
    first = rows.first(),
    parts = list.locator("button:not([aria-expanded])"),
    side = (name) => group("Color").getByRole("button", { name }),
    left = (who) => page.getByTitle(who + " left book", { exact: true }),
    turns = (who) => page.locator('[title="' + who + ' left book"] ~ button'),
    spots = group("Weak spots").getByRole("button", { name: /, better / }),
    columns = page
      .getByRole("list", { name: "Moves on which the book ended" })
      .getByRole("listitem"),
    now = page.locator('.scroller .move[aria-current="step"]');
  const show = async () => {
    await room("Progress");
    await group("Progress").getByRole("button", { name: "Openings" }).click();
  };
  const log = async (what, at) => console.log(what, JSON.stringify(await at));
  const titles = (at) => at.evaluateAll((l) => l.map((e) => e.title));
  await size(1044, 681);
  await show();
  await first.waitFor();
  await log("rows", all(rows));
  await log("expanded", first.getAttribute("aria-expanded"));
  await log("lead", first.locator(".lead").getAttribute("title"));
  await log("sides", all(group("Color").getByRole("button")));
  await log("title", line(title));
  await log("words", all(words));
  await log("you", titles(turns("You")));
  await log("they", titles(turns("They")));
  await log("fit", page.evaluate(misfits));
  await shot("x1");
  await first.click();
  await log("rows", all(rows));
  await log("parts", parts.count());
  await log("fit", page.evaluate(misfits));
  await shot("x2");
  await turns("You").nth(1).click();
  await log("words", all(words));
  await log("pressed", all(page.locator('.exits [aria-pressed="true"]')));
  await log(
    "arrows",
    page
      .locator(".board .arrow")
      .evaluateAll((l) => l.map((e) => e.dataset.tone)),
  );
  await left("They").click();
  await log("words", all(words));
  await log(
    "cols",
    columns.evaluateAll((l) =>
      l.map((e) => [
        e.querySelector("[title]").title,
        e.innerText,
        e.querySelector("i")?.getBoundingClientRect().height,
      ]),
    ),
  );
  await turns("They").first().click();
  await log("words", all(words));
  await log("strip", page.locator(".strip b").count());
  await log(
    "arrows",
    page
      .locator(".board .arrow")
      .evaluateAll((l) => l.map((e) => e.dataset.tone)),
  );
  await parts.first().click();
  await log("title", line(title));
  await log("words", all(words));
  await button("Weak spots").click();
  await log(
    "spots",
    spots.evaluateAll((l) =>
      l.map((e) => [e.getAttribute("aria-label"), e.innerText]),
    ),
  );
  await log("switch", all(page.getByRole("switch")));
  await page.getByRole("switch").click();
  await log(
    "spots",
    spots.evaluateAll((l) =>
      l.map((e) => [e.getAttribute("aria-label"), e.innerText]),
    ),
  );
  await log("title", line(title));
  await log("words", all(words));
  await shot("x3");
  await log("acts", all(acts));
  await acts.getByRole("button", { name: "Openings" }).click();
  await side("Black").click();
  await log("rows", all(rows));
  await first.click();
  await log("rows", all(rows));
  await log(
    "cut",
    page
      .locator(".entry > b")
      .evaluateAll((l) =>
        l
          .filter((b) => b.scrollWidth > b.clientWidth)
          .map((b) => b.textContent),
      ),
  );
  await shot("x4");
  await button("Weak spots").click();
  await log(
    "spots",
    spots.evaluateAll((l) =>
      l.map((e) => [e.getAttribute("aria-label"), e.innerText]),
    ),
  );
  await spots.nth(1).click();
  await log("steps", all(page.locator(".steps button")));
  await shot("x5");
}
