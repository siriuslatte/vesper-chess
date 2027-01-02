// The Mistakes and the Opponents page of the Progress room, with the season,
// with evenings of two games each, with six games and with two. What they show
// leads on to practice with the same positions, and to the games.
import { season } from "../../tests/season.ts";
import { misfits } from "../test-window.mjs";
export const start = { season: true };
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
export default async function check(t) {
  const { page, room, shot, size, requests, assert } = t;
  const flat = (text) => text.replace(/\s+/g, " ").trim(),
    line = async (at) => flat(await at.first().innerText()),
    all = async (at) => (await at.allInnerTexts()).map(flat),
    press = (key) => page.keyboard.press(key),
    group = (name) => page.getByRole("group", { name, exact: true }),
    /** One of a few that stand beside each other. */
    option = (label, name) =>
      group(label).getByRole("button", { name, exact: true }),
    act = (name) =>
      page.locator(".acts").getByRole("button", { name, exact: true }),
    /** The columns of a chart. */
    columns = (name) =>
      page.getByRole("list", { name, exact: true }).getByRole("listitem"),
    title = (text) => page.locator(".say h1", { hasText: text }).waitFor(),
    words = page.locator(".say p"),
    walk = page.locator(".walk"),
    review = page.locator(".stage.review"),
    now = page.locator('.scroller .move[aria-current="step"]');
  const is = async (at, on) =>
    assert.equal((await at.getAttribute("aria-current")) === "true", on);
  /** Everything on the board: the squares from the top left, and who is there. */
  const position = () =>
    page
      .locator(".board")
      .first()
      .evaluate((board) =>
        [...board.querySelectorAll("[data-square]")]
          .map(
            (s) =>
              s.dataset.square +
              (s.querySelector(".piece")?.getAttribute("src").slice(-60) || ""),
          )
          .join(),
      );
  /** The squares with the red of a mistake. */
  const red = () =>
    page
      .locator(".board [data-square]")
      .evaluateAll((list) =>
        list
          .filter((s) => s.style.backgroundImage.includes("213, 82, 76"))
          .map((s) => s.dataset.square),
      );
  /** Everything is in sight in every window, whatever is chosen. */
  const pictures = async (what, states) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      for (const [name, choose] of Object.entries(states)) {
        await choose();
        await page.waitForTimeout(150);
        const at = [what, name, w].join("-");
        assert.deepEqual(await page.evaluate(misfits), [], at);
        await shot(at);
      }
    }
    await size(1440, 900);
  };
  const open = async (name) => {
    await room("Progress");
    await option("Progress", name).click();
  };
  const everything = () => option("Range", "All").click();

  // Every kind of mistake with how often it came up. The page begins with the
  // last 30 days, since there are ten games in them.
  const list = group("Mistakes"),
    kind = (id) => list.locator('[data-kind="' + id + '"]'),
    kinds = list.locator("[data-kind]");
  await open("Mistakes");
  await kind("hung").waitFor();
  assert.equal(await line(kind("hung")), "5 Hanging pieces 0.3 a game");
  await everything();
  assert.equal(await line(kind("hung")), "10 Hanging pieces 0.3 a game");
  assert.equal(await line(kind("opening")), "25 Opening mistakes 0.8 a game");
  assert.equal(await line(kind("free")), "4 Missed free pieces 0.1 a game");
  const found = await all(list.locator(".entry:not(.soft)"));
  assert.equal(found.length, 11);
  assert.equal(found.at(-1), "73 Other mistakes 2.4 a game");
  const counts = found.map(parseFloat);
  assert.deepEqual(
    counts.slice(0, -1),
    counts.slice(0, -1).sort((a, b) => b - a),
  );
  // So are the seven kinds that never came up.
  const never = await all(list.locator(".soft"));
  assert.equal(never.length, 7);
  for (const name of never) assert.match(name, /^0 \S/);
  await pictures("mistakes", {
    positions: () => option("Picture", "Positions").click(),
    time: () => option("Picture", "Over time").click(),
  });
  // Each of them has its columns over time. Up and Down go through the kinds
  // and stop at both ends.
  await press("ArrowUp");
  for (let i = 0; i < 10; i++) {
    await is(kinds.nth(i), true);
    const [, n, name] = found[i].match(/^(\d+) (.+) \S+ a game$/);
    assert.equal(await columns(name + " per game").count(), 8);
    assert.match(
      await line(words),
      n === "1"
        ? /^Once in 30 games, from \w{3} \d+ to \w{3} \d+\.$/
        : RegExp(
            "^" +
              n +
              " times in \\d+ of 30 games, from \\w{3} \\d+ to \\w{3} \\d+\\.$",
          ),
    );
    await press("ArrowDown");
  }
  await is(kinds.nth(9), true);
  const other = list.locator(".entry", { hasText: "Other mistakes" });
  assert.equal(await other.locator(".spark").count(), 1);
  await option("Picture", "Positions").click();

  // One kind: how often, and every position with the square it is about.
  await kind("hung").click();
  await title("You left a piece hanging");
  await is(kind("hung"), true);
  assert.equal(
    await line(words),
    "10 times in 9 of 30 games. Here with 8. Nh7 against Gale.",
  );
  assert.deepEqual(await red(), ["h7"]);
  const before = page.getByTitle("Previous", { exact: true }),
    next = page.getByTitle("Next", { exact: true }),
    cases = [],
    boards = new Set();
  assert.ok(await before.isDisabled());
  for (let i = 1; i <= 10; i++) {
    assert.equal(await line(walk), i + " of 10");
    const name = await act("Open game").getAttribute("title");
    assert.equal(
      await line(words),
      "10 times in 9 of 30 games. Here with " + name + ".",
    );
    assert.ok((await red()).length);
    cases.push(name);
    boards.add(await position());
    // The button and the key do the same.
    if (i < 10) await (i % 2 ? next.click() : press("ArrowRight"));
  }
  assert.equal(new Set(cases).size, 10);
  assert.equal(boards.size, 10);
  assert.ok(await next.isDisabled());
  await press("ArrowRight");
  assert.equal(await line(walk), "10 of 10");
  await press("ArrowLeft");
  assert.equal(await line(walk), "9 of 10");

  // Another kind takes its place, with the keyboard and with the mouse, and
  // begins with its first position.
  await kind("free").focus();
  await press("Enter");
  await title("You could have taken a piece for free");
  assert.equal(await line(walk), "1 of 4");
  await act("Practice these 4").waitFor();
  await act("Puzzles").waitFor();
  await kind("opening").click();
  await title("You went wrong in the first ten moves");
  assert.equal(await line(walk), "1 of 25");
  await act("Practice these 25").waitFor();
  // What else trains it is a room of its own.
  await act("Openings").click();
  await page.locator(".stage.openings").waitFor();

  // Practice is these positions and no others, the latest first. Enter begins
  // it, also right after a click on a row.
  const task = page.locator("[data-task]"),
    told = page.locator(".told p"),
    mine = group("Ways to train").locator(".entry", {
      hasText: "Your mistakes",
    });
  await open("Mistakes");
  await kind("hung").click();
  await act("Practice these 10").waitFor();
  await press("Enter");
  const ids = [],
    played = [];
  for (let left = 10; left; left--) {
    await mine.and(page.locator('[aria-current="true"]')).waitFor();
    assert.equal(await line(mine), "Your mistakes " + left + " left");
    ids.push(await task.getAttribute("data-task"));
    const [, san, foe] = (await line(told)).match(
      /^You played (\S+) against (\w+)\./,
    );
    assert.equal(
      await page.locator(".standing b").innerText(),
      "Against " + foe,
    );
    played.push(san + " against " + foe);
    await act("Solution").click();
    await act("Next").click();
  }
  assert.equal(played[0], "Nh7 against Gale");
  assert.deepEqual(
    [...played].sort(),
    // Without the number of the move.
    cases.map((c) => c.slice(c.indexOf(" ") + 1)).sort(),
  );
  const order = ids.map((id) => id.match(/\d+/g).map(Number));
  assert.deepEqual(
    order,
    [...order].sort((a, b) => b[0] - a[0] || b[1] - a[1]),
  );
  await title("All done");
  assert.equal(await line(words), "0 of 10 right at the first try.");
  await act("Solve puzzles").waitFor();
  // And there is a way back to the puzzles before that.
  await open("Mistakes");
  await kind("free").click();
  await act("Practice these 4").click();
  await mine.waitFor();
  assert.equal(await line(mine), "Your mistakes 4 left");
  await act("Puzzles").click();
  await page.getByTitle("Your puzzle rating").waitFor();
  // The theme that trains it. No puzzles are served here, so the request for
  // them has to do.
  await open("Mistakes");
  await kind("hung").click();
  const asked = requests.length;
  await act("Puzzles").click();
  await title("No puzzles came through");
  assert.ok(
    requests.slice(asked).some((r) => r.url.href.includes("hangingPiece")),
  );

  // The game opens at the move on the board, with the same position, and the
  // way back finds the same kind and the same position again.
  await open("Mistakes");
  await kind("hung").click();
  await press("ArrowRight");
  assert.equal(
    await act("Open game").getAttribute("title"),
    "32… Kxd5 against Birch",
  );
  const wrong = await position();
  await act("Open game").click();
  await review.waitFor();
  assert.match(await line(now), /^Kxd5/);
  assert.equal(await position(), wrong);
  await open("Mistakes");
  await is(kind("hung"), true);
  assert.equal(await line(walk), "2 of 10");
  assert.equal(await position(), wrong);

  // The student next to the opponents. The late evening has a row only when
  // the games happen to fall there.
  const numbers = group("Numbers"),
    number = (id) => numbers.locator('[data-row="' + id + '"]'),
    strip = page.locator(".outcomes button");
  await open("Opponents");
  await everything();
  const rows = await all(numbers.locator("[data-row]:not([data-habit])"));
  assert.equal(rows.length, 6);
  for (const [i, like] of [
    /^\d\d\.\d Accuracy they \d\d\.\d$/,
    /^\d\.\d s Time per move they \d\.\d s$/,
    /^\d+% Clock left they \d+%$/,
    /^\d\.\d Mistakes per game they \d\.\d$/,
    /^18 Won positions of 21 won$/,
    /^3 Lost positions of 10 saved$/,
  ].entries())
    assert.match(rows[i], like);
  // Games days apart say nothing about the game after a loss.
  assert.equal(await page.locator('[data-habit="loss"]').count(), 0);
  // Three parts of the game, both clocks, and every label of a move.
  await number("accuracy").click();
  const phases = await all(columns("Accuracy by phase"));
  assert.equal(phases.length, 3);
  for (const [i, name] of ["Opening", "Middlegame", "Endgame"].entries())
    assert.match(
      phases[i],
      RegExp("^\\d\\d\\.\\d " + name + " they \\d\\d\\.\\d$"),
    );
  for (const [id, name] of [
    ["spent", "Time per move"],
    ["left", "Clock left"],
  ]) {
    await number(id).click();
    // The same two numbers as in the row.
    const [, me, foe] = (await line(number(id))).match(
      /^(.+?) [A-Z].* they (.+)$/,
    );
    assert.deepEqual(await all(columns(name)), [
      me + " You",
      foe + " Opponents",
    ]);
  }
  // All mistakes stand in one column beside the good moves, or have their own.
  await number("moves").click();
  await option("Moves per game", "All moves").click();
  const good = await all(columns("Moves per game"));
  assert.match(good.pop(), /^\d\.\d Mistakes they \d\.\d$/);
  await option("Moves per game", "Mistakes").click();
  const labels = [...good, ...(await all(columns("Moves per game")))].map(
    (bar) => bar.match(/^<?[\d.]+ (\w+) they <?[\d.]+$/)[1],
  );
  assert.equal(labels.length, 11);
  assert.equal(new Set(labels).size, 11, String(labels));
  const choose = (id) => () => number(id).click();
  await pictures("opponents", {
    accuracy: choose("accuracy"),
    spent: choose("spent"),
    left: choose("left"),
    mistakes: async () => {
      await number("moves").click();
      await option("Moves per game", "Mistakes").click();
    },
    moves: () => option("Moves per game", "All moves").click(),
    won: choose("won"),
    lost: choose("lost"),
  });
  // A mark for each game that turned around. What is worth a look comes first:
  // a loss that did not come, and a win that got away.
  for (const [id, good, count, name] of [
    ["lost", 3, 10, "Saved against Iris"],
    ["won", 18, 21, "Got away against Birch"],
  ]) {
    await number(id).click();
    await title(name);
    assert.equal(await strip.count(), count);
    assert.equal(await page.locator(".outcomes .good").count(), good);
  }
  const last = await position();
  await strip.first().click();
  await is(strip.first(), true);
  await title("Won against Birch");
  const first = await position();
  assert.notEqual(first, last);
  // Its game opens at that position, before the move it is called by.
  assert.equal(
    await act("Open game").getAttribute("title"),
    "13. Bxa5 against Birch",
  );
  await act("Open game").click();
  await review.waitFor();
  assert.equal(await position(), first);
  const moves = page.locator(".scroller .move"),
    at = await moves.evaluateAll((list) =>
      list.findIndex((m) => m.getAttribute("aria-current")),
    );
  assert.match(await line(moves.nth(at + 1)), /^Bxa5/);
  await open("Opponents");
  await is(number("won"), true);
  await is(strip.first(), true);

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
    await open("Opponents");
  };
  // Twenty evenings of two games, half of them late. Every other one begins
  // with a loss.
  const games = season(),
    lost = (g) =>
      g.pgn.includes('[Result "' + (g.own === "White" ? "0-1" : "1-0") + '"]'),
    losses = games.filter(lost),
    others = games.filter((g) => !lost(g)),
    today = new Date();
  await restart(
    Array.from({ length: 20 }, (_, i) => {
      const at = (minute) =>
          new Date(
            today.getFullYear(),
            today.getMonth(),
            today.getDate() - 1 - i,
            i < 10 ? 18 : 23,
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
  const habit = (id) => numbers.locator('[data-habit="' + id + '"]');
  for (const [id, row, chart, here, there] of [
    [
      "loss",
      /^(\d\d\.\d) After a loss (\d\d\.\d) otherwise$/,
      "The next game",
      "After a loss 10 games",
      "Otherwise 10 games",
    ],
    [
      "late",
      /^(\d\d\.\d) Late in the evening (\d\d\.\d) earlier$/,
      "Late in the evening",
      "After ten 20 games",
      "Earlier 20 games",
    ],
  ]) {
    await habit(id).click();
    const [, mine, other] = (await line(habit(id))).match(row);
    assert.deepEqual(await all(columns(chart)), [
      mine + " " + here,
      other + " " + there,
    ]);
  }
  await pictures("evenings", {
    loss: () => habit("loss").click(),
    late: () => habit("late").click(),
  });
  // Six games are enough for the kinds and their positions, and for two
  // columns. What happened once has nothing to go through.
  await restart(games.slice(-6));
  await option("Progress", "Mistakes").click();
  await title("You went wrong in the first ten moves");
  assert.equal(
    await line(words),
    "6 times in 3 of 6 games. Here with 10. Nxc7+ against Flint.",
  );
  assert.equal(await line(walk), "1 of 6");
  await act("Practice these 6").waitFor();
  await option("Picture", "Over time").click();
  assert.deepEqual(
    (await all(columns("Opening mistakes per game"))).map(parseFloat),
    [1, 1],
  );
  await option("Picture", "Positions").click();
  await kind("trade").click();
  assert.equal(
    await line(words),
    "Once in 6 games. Here with 14. Nxc7+ against Gale.",
  );
  assert.equal(await walk.count(), 0);
  await page.locator(".acts .go", { hasText: "Practice" }).waitFor();
  await pictures("six", {
    once: () => kind("trade").click(),
    positions: () => kind("opening").click(),
  });
  // Two games are too few for either page.
  await restart(games.slice(-2));
  const few = async () => {
    await title("Too few games");
    await act("Play a bot").waitFor();
  };
  await pictures("two", {
    opponents: async () => {
      await option("Progress", "Opponents").click();
      await few();
    },
    mistakes: async () => {
      await option("Progress", "Mistakes").click();
      await few();
    },
  });
  await act("Play a bot").click();
  await page.locator(".stage.rivals").waitFor();
}
