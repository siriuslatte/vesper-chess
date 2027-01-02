// Guess the move: the list, a new game with a hit, a miss and a shown move,
// leaving and resuming, the result of a finished game, hasty clicks, keys
// typed elsewhere, and an engine that does not answer.
import { readFileSync } from "node:fs";
import { Chess } from "chessops/chess";
import { makeSan, parseSan } from "chessops/san";
import { makeUci } from "chessops/util";
import { misfits } from "../test-window.mjs";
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
const share = (s) => Math.round((100 * s.points) / s.of) + "%";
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
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
/** Words as they are read, whatever stands between them. */
const flat = (text) => text.replace(/\s+/g, " ").trim();
export default async function check(t) {
  const { app, page, room, button, move, square, shot, size, requests } = t,
    { assert } = t;
  /** A picture in every size, with everything whole and in sight. */
  const fits = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(150);
      assert.deepEqual(await page.evaluate(misfits), [], what + " at " + w);
      await shot(what + "-" + w);
    }
    await size(1440, 900);
  };
  const shelf = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("classics")));
  // A click right after another one is taken for a double click.
  const slowly = async (name) => {
    await page.waitForTimeout(600);
    await button(name).click();
  };
  const rows = page.locator(".guess .entry[data-game]"),
    row = (id) => page.locator('.guess .entry[data-game="' + id + '"]'),
    chosen = () =>
      page
        .locator(".guess .entry[data-game][aria-pressed=true]")
        .getAttribute("data-game"),
    go = page.locator(".guess .acts .go"),
    title = (text) =>
      page.locator(".guess .say h1", { hasText: text }).waitFor();
  /** One press chooses a game, and one on the chosen game opens it. */
  const enter = async (id) => {
    if ((await chosen()) !== id) await row(id).click();
    assert.equal(await chosen(), id);
    await row(id).click();
    await page.locator('.field > [data-game="' + id + '"]').waitFor();
  };
  const tried = page.locator(".guess .tried[data-label]"),
    earned = page.locator(".guess .turn em"),
    points = async () =>
      Number(
        await page.locator(".guess [data-points]").getAttribute("data-points"),
      );
  // The games ship with the app. Only the puzzles beside them are asked for.
  let asked;
  const visit = async () => {
      await page.getByText("No puzzles came through").waitFor();
      asked = requests.length;
      await button("Guess the move").click();
      await rows.first().waitFor();
    },
    leave = async () => {
      assert.equal(requests.length, asked);
      await page.locator('.acts [title="Back to the puzzles"]').click();
    };
  await size(1440, 900);
  await room("Puzzles");
  await visit();
  assert.equal(await rows.count(), games.length);
  // The game that is open comes first.
  assert.equal(await chosen(), nearly.id);
  assert.equal(await go.innerText(), "Continue");
  assert.deepEqual(
    await page
      .locator('.guess .entry .note[title^="Best result"]')
      .allInnerTexts(),
    ["byrne-fischer", "tal-smyslov", "shirov-polgar"].map((id) =>
      share(saved[id].best),
    ),
  );
  await fits("shelf");
  await row("petrosian-spassky").scrollIntoViewIfNeeded();
  await shot("shelf-middle");
  // A new game: the opening runs, then the student finds the master's move.
  const list = moves(first);
  await enter(first.id);
  await title("What did Marshall play?");
  await shot("start");
  await move(list[0].real);
  await tried.waitFor();
  assert.equal(await points(), 10);
  // A move of the master is praised and not blamed at the same time, in words
  // or with a badge.
  assert.doesNotMatch(
    await tried.evaluate((e) => e.textContent),
    /inaccuracy|mistake|miss|blunder/i,
  );
  await shot("hit");
  // It goes on by itself, with the reply on the board.
  await title("What did Marshall play?");
  assert.equal(await earned.count(), 1);
  // Another move: the real one is shown at once, the points follow.
  await move(list[1].other);
  await title("Marshall played " + list[1].san);
  await tried.waitFor();
  const after = await points();
  assert.ok(after >= 10 && after <= 18, "points " + after);
  await fits("miss");
  // A double click goes on by one move and does not give the next one away,
  // though the button for that comes up under the pointer.
  const spot = await button("Next move").boundingBox(),
    [x, y] = [spot.x + spot.width / 2, spot.y + spot.height / 2];
  await page.mouse.dblclick(x, y);
  await title("What did Marshall play?");
  const show = await button("Show the move").boundingBox();
  assert.ok(x > show.x && x < show.x + show.width);
  await page.waitForTimeout(600);
  assert.equal((await shelf())[first.id].turns.length, 2);
  // Keys typed into a window above the game stay there, even if they are a
  // move.
  await page.getByTitle("Settings", { exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" }),
    field = settings.getByLabel("Your name"),
    san = list[2].san;
  await field.pressSequentially(san);
  await field.press("ArrowLeft");
  await field.press("ArrowLeft");
  await field.pressSequentially("-");
  await field.press("Enter");
  assert.equal(
    await field.inputValue(),
    san.slice(0, -2) + "-" + san.slice(-2),
  );
  await settings.getByTitle("Close").click();
  await settings.waitFor({ state: "detached" });
  assert.equal(await button("Back to the game").count(), 0);
  assert.equal((await shelf())[first.id].turns.length, 2);
  // Asking for the move earns nothing.
  await slowly("Show the move");
  await title("Marshall played " + san);
  await page.locator(".guess .acts .go:enabled").waitFor();
  assert.equal(await points(), after);
  // An earlier position, and back.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await button("Back to the game").waitFor();
  assert.equal(await page.locator(".square.own").count(), 0);
  await title("Marshall played " + list[1].san);
  await shot("earlier");
  await button("Back to the game").click();
  await page.keyboard.press("Enter");
  await title("What did Marshall play?");
  // Left and resumed at the same move.
  await button("All games").click();
  await rows.first().waitFor();
  assert.equal((await shelf())[first.id].turns.length, 3);
  assert.equal(await chosen(), first.id);
  await enter(first.id);
  await title("What did Marshall play?");
  assert.equal(await points(), after);
  assert.equal(await earned.count(), 3);
  await button("All games").click();
  // The last move of a game, the result and today's work.
  const end = moves(nearly).at(-1);
  await enter(nearly.id);
  await title("What did Fischer play?");
  await move(end.real);
  await tried.waitFor();
  const moments = page
    .getByRole("group", { name: "Moments" })
    .getByRole("button");
  await moments.first().waitFor();
  assert.equal(await moments.count(), 2);
  const now = (await shelf())[nearly.id];
  assert.equal(now.plays, 1);
  assert.equal(now.best.of, 10 * moves(nearly).length);
  // The first result is the best one, so it stands there once.
  const result = flat(await page.locator(".guess .say").innerText());
  assert.ok(result.startsWith(share(now.best) + " of the points "), result);
  assert.doesNotMatch(result, /Your best/);
  await fits("result");
  await moments.last().click();
  await page.locator(".board .arrows path").waitFor();
  await shot("moment");
  assert.equal(
    await page.evaluate(
      () =>
        Object.values(JSON.parse(localStorage.getItem("activity")))[0].drills,
    ),
    1,
  );
  // On to another game, and to a long one.
  await slowly("Next game");
  await page
    .locator('.field > [data-game]:not([data-game="' + nearly.id + '"])')
    .waitFor();
  await button("All games").click();
  await enter(open.id);
  await title("What did Kasparov play?");
  await square("a1").waitFor();
  await fits("idle");
  await button("All games").click();
  // The list of someone who never played.
  await leave();
  await page.evaluate(() => localStorage.removeItem("classics"));
  await visit();
  assert.doesNotMatch(
    await page.locator(".guess .panel").innerText(),
    /NaN|undefined|%/,
  );
  await shot("new");
  // With every game finished the first one begins anew.
  await leave();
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
  await visit();
  assert.equal(await go.innerText(), "Play again");
  await go.click();
  await title("What did Anderssen play?");
  assert.equal(await points(), 0);
  // An engine that does not answer costs no move.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("search");
    ipcMain.handle("search", () => {
      throw Error("No engine");
    });
  });
  await button("All games").click();
  await enter("evergreen");
  await slowly("Play again");
  await title("What did Anderssen play?");
  await slowly("Show the move");
  await button("Try again").waitFor();
  await shot("silent");
  await button("Try again").click();
  await button("Try again").waitFor();
  assert.equal((await shelf()).evergreen.turns.length, 0);
  assert.equal(requests.length, asked);
}
