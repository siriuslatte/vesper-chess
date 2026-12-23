// Guess the move: the shelf, a new game with a hit, a miss and a shown move,
// leaving and resuming, the result of a finished game, hasty clicks, keys
// typed elsewhere, and an engine that does not answer.
import { readFileSync } from "node:fs";
import { Chess } from "chessops/chess";
import { makeSan, parseSan } from "chessops/san";
import { makeUci } from "chessops/util";
const games = JSON.parse(readFileSync("assets/classics.json", "utf8"));
/** The student's moves of a game: the real one, and another legal one. */
function moves(c) {
  const p = Chess.default(),
    out = [];
  for (const [i, san] of c.moves.split(" ").entries()) {
    const m = parseSan(p, san);
    if (i >= c.from && (i - c.from) % 2 === 0) {
      let other = "";
      for (const [from, dests] of p.allDests())
        for (const to of dests)
          // Castling and promotions are written differently.
          if (
            !["king", "pawn"].includes(p.board.getRole(from)) &&
            (from !== m.from || to !== m.to)
          )
            other = makeUci({ from, to });
      out.push({
        real: /^O/.test(san) ? "" : makeUci(m),
        san: makeSan(p, m),
        other,
      });
    }
    p.play(m);
  }
  return out;
}
const turn = (move, points, label, loss) => ({ move, points, label, loss });
const byId = (id) => games.find((g) => g.id === id);
const first = byId("levitsky-marshall"),
  nearly = byId("rbyrne-fischer"),
  open = byId("kasparov-topalov");
const score = (points, found, n) => ({ points, of: n * 10, found, moves: n });
const played = (c, upTo) =>
  moves(c)
    .slice(0, upTo)
    .map((m, i) =>
      m.real && i % 5 < 3
        ? turn(m.real, 10, i % 5 ? "Best" : "Great", 0)
        : i % 5 === 3
          ? turn(m.other, 0, "Mistake", 0.11 + i / 200)
          : turn(m.other, i % 2 ? 8 : 5, i % 2 ? "Excellent" : "Good", 0.02),
    );
const saved = {
  [nearly.id]: { turns: played(nearly, -1), plays: 0 },
  "byrne-fischer": { turns: [], plays: 1, best: score(236, 17, 36) },
  "tal-smyslov": { turns: [], plays: 1, best: score(96, 5, 23) },
  "shirov-polgar": { turns: [], plays: 2, best: score(171, 11, 24) },
};
export const start = {
  season: true,
  storage: { classics: JSON.stringify(saved) },
};
export default async function check(t) {
  const { app, page, room, button, move, square, shot, size, requests } = t,
    { assert } = t;
  const sizes = [
    [1044, 681],
    [1394, 900],
    [1920, 1080],
  ];
  /** A picture in every size, and nothing may be cut off. */
  async function everywhere(what, area) {
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(250);
      const cut = await page.evaluate((area) => {
        const wide = [document.documentElement, document.querySelector(area)]
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.className || e.tagName);
        const text = [
          ...document.querySelectorAll(
            ["h2", "h3", ".guess-verdict", ".guess-names b > span"]
              .map((x) => area + " " + x)
              .join(),
          ),
        ]
          .filter((e) => e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.textContent);
        return [...wide, ...text];
      }, area);
      assert.deepEqual(cut, [], what + " at " + w + " x " + h);
      await shot(what + "-" + w);
    }
    await size(1394, 900);
  }
  const shelf = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("classics")));
  // A click right after another one is taken for a double click.
  const slowly = async (name) => {
    await page.waitForTimeout(600);
    await button(name).click();
  };
  const enter = async (id) => {
    await page.locator('.guess-card[data-game="' + id + '"]').click();
    await page.locator('.lesson[data-game="' + id + '"]').waitFor();
  };
  const verdict = page.locator(".guess-verdict[data-label]"),
    points = async () =>
      Number(await page.locator("[data-points]").innerText());
  const asked = requests.length;
  await room("Puzzles");
  await button("Guess the move").click();
  await page.locator(".guess-lead").first().waitFor();
  assert.equal(await page.locator(".guess-card").count(), games.length);
  // The game that is open comes first.
  assert.match(
    await page.locator(".guess-lead").first().innerText(),
    /Continue/,
  );
  assert.equal(await page.locator(".guess-card em").count(), 3);
  // The score stands below the diagram, not on a piece.
  const card = page.locator(".guess-card", { has: page.locator("em") }).first(),
    [picture, mark] = [
      await card.locator(".diagram").boundingBox(),
      await card.locator("em").boundingBox(),
    ];
  assert.ok(mark.y >= picture.y + picture.height);
  await everywhere("shelf", ".guess-shelf");
  await page
    .locator('[data-game="petrosian-spassky"]')
    .scrollIntoViewIfNeeded();
  await shot("shelf-middle");
  // A new game: the opening runs, then the student finds the master's move.
  const list = moves(first);
  await enter(first.id);
  await page.getByText("You are Marshall").waitFor();
  await shot("start");
  await move(list[0].real);
  await verdict.waitFor();
  assert.equal(await points(), 10);
  // A move of the master is praised and not blamed at the same time.
  const blame = /Inaccuracy|Mistake|Miss|Blunder/;
  assert.doesNotMatch(await verdict.innerText(), blame);
  await shot("hit");
  // It goes on by itself, with the reply on the board.
  await page.getByText("You are Marshall").waitFor();
  assert.equal(await page.locator(".guess-sheet em").count(), 1);
  // Another move: the real one is shown at once, the points follow.
  await move(list[1].other);
  await page.getByText("Marshall played " + list[1].san).waitFor();
  await verdict.waitFor();
  const after = await points();
  assert.ok(after >= 10 && after <= 18, "points " + after);
  await everywhere("miss", ".guess-panel");
  // A double click goes on by one move and does not give the next one away.
  const spot = await button("Next move").boundingBox();
  await page.mouse.dblclick(spot.x + spot.width / 2, spot.y + spot.height / 2);
  await page.getByText("You are Marshall").waitFor();
  await page.waitForTimeout(600);
  assert.equal((await shelf())[first.id].turns.length, 2);
  // Keys typed into a window above the game stay there.
  await button("Import PGN").click();
  const field = page.locator(".modal textarea");
  await field.fill("e4");
  await field.press("ArrowLeft");
  await field.press("Enter");
  assert.equal(await field.inputValue(), "e\n4");
  await page.locator(".modal [title=Close]").click();
  assert.equal(await button("Back to the game").count(), 0);
  // Asking for the move earns nothing.
  await slowly("Show the move");
  await page.getByText("Marshall played " + list[2].san).waitFor();
  await page.locator(".lesson-actions .primary:enabled").waitFor();
  assert.equal(await points(), after);
  // An earlier position, and back.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await button("Back to the game").waitFor();
  assert.equal(await page.locator(".square.own").count(), 0);
  await page.getByText("Marshall played " + list[1].san).waitFor();
  await shot("earlier");
  await button("Back to the game").click();
  await page.keyboard.press("Enter");
  await page.getByText("You are Marshall").waitFor();
  // Left and resumed at the same move.
  await button("Back to the games").click();
  await page.locator(".guess-lead").first().waitFor();
  assert.equal((await shelf())[first.id].turns.length, 3);
  await page.locator('.guess-card[data-game="' + first.id + '"]').click();
  await page.getByText("You are Marshall").waitFor();
  assert.equal(await points(), after);
  assert.equal(await page.locator(".guess-sheet em").count(), 3);
  await button("Back to the games").click();
  // The last move of a game, the result and today's work.
  const end = moves(nearly).at(-1);
  await page.locator('.guess-card[data-game="' + nearly.id + '"]').click();
  await page.getByText("You are Fischer").waitFor();
  await move(end.real);
  await verdict.waitFor();
  await page.locator(".guess-panel.done").waitFor();
  assert.equal(await page.locator(".guess-moments button").count(), 2);
  // The first result is the best one, so it stands there once.
  assert.equal(await page.locator(".guess-panel .outcome > div").count(), 2);
  const art = await page.locator(".guess-moments .piece").first().boundingBox();
  assert.ok(art.width > 10 && art.height > 10);
  await everywhere("result", ".guess-panel");
  await page.locator(".guess-moments button").last().click();
  await page.locator(".board .arrows path").waitFor();
  await shot("moment");
  const now = (await shelf())[nearly.id];
  assert.equal(now.plays, 1);
  assert.equal(now.best.of, 10 * moves(nearly).length);
  assert.equal(
    await page.evaluate(
      () =>
        Object.values(JSON.parse(localStorage.getItem("activity")))[0].drills,
    ),
    1,
  );
  // On to another game, and to a long one.
  await slowly("Next game");
  await page.locator('.lesson:not([data-game="' + nearly.id + '"])').waitFor();
  await button("Back to the games").click();
  await page.locator('.guess-card[data-game="' + open.id + '"]').click();
  await page.getByText("You are Kasparov").waitFor();
  await square("a1").waitFor();
  await everywhere("idle", ".guess-panel");
  await button("Back to the games").click();
  // The shelf of someone who never played.
  await button("Back to the puzzles").click();
  await page.evaluate(() => localStorage.removeItem("classics"));
  await button("Guess the move").click();
  await page.locator(".guess-lead").first().waitFor();
  assert.doesNotMatch(
    await page.locator(".guess-shelf").innerText(),
    /NaN|undefined|%/,
  );
  await shot("new");
  // With every game finished the first one begins anew.
  await button("Back to the puzzles").click();
  await page.evaluate(
    (all) => localStorage.setItem("classics", all),
    JSON.stringify(
      Object.fromEntries(
        games.map((c) => {
          const turns = moves(c).map((m) =>
            m.real ? turn(m.real, 10, "Best", 0) : turn("", 0, "", 0),
          );
          const found = turns.filter((x) => x.points).length;
          return [
            c.id,
            { turns, plays: 1, best: score(10 * found, found, turns.length) },
          ];
        }),
      ),
    ),
  );
  await button("Guess the move").click();
  await page.locator(".guess-lead").click();
  await page.getByText("You are Anderssen").waitFor();
  assert.equal(await points(), 0);
  // An engine that does not answer costs no move.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("search");
    ipcMain.handle("search", () => {
      throw Error("No engine");
    });
  });
  await button("Back to the games").click();
  await enter("evergreen");
  await slowly("Play again");
  await page.getByText("You are Anderssen").waitFor();
  await slowly("Show the move");
  await button("Try again").waitFor();
  await shot("silent");
  await button("Try again").click();
  await button("Try again").waitFor();
  assert.equal((await shelf()).evergreen.turns.length, 0);
  // The games ship with the app.
  assert.equal(requests.length, asked);
}
