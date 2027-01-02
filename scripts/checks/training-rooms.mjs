// The exercises made from the student's own games: pieces that hang, tactic or
// not, endgames to play out, their openings, their learned lines and an
// opponent who leaves one of them.
import { misfits } from "../test-window.mjs";
const puzzles = [
  ["7k/6bp/4K3/4P3/8/p4r2/8/B1R5 b - - 1 56", "f3b3 c1c8 g7f8 c8f8"],
  ["2q5/kp4p1/p6p/P1b5/3n2P1/8/3BQP1P/R5K1 w - - 0 29", "e2c4 d4f3 g1g2 f3d2"],
  [
    "2k4r/1pp2pp1/4pn2/8/6b1/4B1P1/PPP1BP2/3R2K1 w - - 1 22",
    "g1f1 h8h1 f1g2 h1d1 e2d1 g4d1",
  ],
].map(([FEN, Moves], i) => ({
  PuzzleId: "check" + i,
  FEN,
  Moves,
  Rating: 1200,
  Themes: ["crushing", "short"],
}));
const line = "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O".split(" "),
  sans = line.slice(0, 5),
  id = "white:" + sans.join(" ");
export const start = {
  season: true,
  storage: {
    sound: "off",
    openings: JSON.stringify({
      progress: { [id]: { box: 1, due: Date.now() - 1000, runs: 1, clean: 1 } },
      extra: {
        [id]: {
          id,
          family: "Italian Game",
          name: "Italian Game",
          side: "white",
          sans,
          full: line,
        },
      },
    }),
  },
  serve(url, res) {
    if (url.pathname !== "/puzzles") return false;
    res.end(
      JSON.stringify({
        num_rows_total: puzzles.length,
        rows: puzzles.map((row) => ({ row })),
      }),
    );
    return true;
  },
};
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
export default async function check({
  page,
  room,
  button,
  move,
  shot,
  size,
  assert,
}) {
  const group = (name) => page.getByRole("group", { name, exact: true }),
    mode = (name) =>
      group("Ways to train").locator(".entry", { hasText: name }),
    /** A square of the wall in the openings. */
    tile = (id) => page.locator(".courses > [data-tile=" + id + "]"),
    title = page.locator(".say h1"),
    says = (text) => page.locator(".say h1", { hasText: text }).waitFor();
  /** Everything is in sight, whatever the size of the window. */
  const fits = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(150);
      assert.deepEqual(await page.evaluate(misfits), [], what + " at " + w);
      await shot(what + "-" + w);
    }
    await size(1440, 900);
  };
  await room("Puzzles");
  await mode("What hangs here?").waitFor();
  // The list stands there while the first puzzle is still on its way.
  await page.locator("[data-task]").waitFor();
  await fits("puzzles");
  // A round begins with a click on the board. Giving up shows what hangs.
  await mode("What hangs here?").click();
  await page.locator(".vision-start").click();
  await page.locator("[data-drill=hangs][data-phase=run]").waitFor();
  const spot = page.locator("[data-drill=hangs]"),
    hanging = page.locator("[data-square][data-mark=here]"),
    first = await spot.getAttribute("data-spot");
  assert.match(first, /^season-/, "from the student's own games");
  assert.equal(await hanging.count(), 0);
  await button("Solution").click();
  await page.locator("[data-phase=told]").waitFor();
  assert.ok((await hanging.count()) >= 1);
  assert.match(
    await page.locator(".say p").innerText(),
    /^(Your|Their) \w+ on [a-h][1-8] /,
  );
  await fits("hangs");
  await button("Next").click();
  assert.notEqual(await spot.getAttribute("data-spot"), first);
  await page.getByTitle("All exercises").click();
  // Tactic or not: ten positions, whatever the answers are.
  await mode("Tactic or not?").click();
  await page.locator("[data-drill=tactic]").waitFor();
  await fits("tactic");
  for (let i = 0; ; i++) {
    assert.ok(i <= 12);
    await button("Nothing here").click();
    await page.locator("[data-phase=told]").waitFor();
    assert.ok((await page.locator(".say p").innerText()).length > 10);
    await button("Next").click();
    if (await page.locator("[data-phase=over]").count()) break;
  }
  assert.match(await title.innerText(), /^\d+\s+of \d+$/);
  await fits("tactic-over");
  // An endgame of an own game.
  await room("Learn");
  await button("Endgames").click();
  await group("Kind")
    .getByRole("button", { name: "Yours", exact: true })
    .click();
  const own = page.locator("[data-own]");
  await own.first().waitFor();
  const all = await own.count();
  await fits("own-endgames");
  // The first one stands on the board already, so one click opens it.
  assert.equal(await own.first().getAttribute("aria-current"), "true");
  await own.first().click();
  await says(/to (win|draw)$/);
  assert.match(
    await page
      .locator(".endgames .entry", { hasText: "Your games" })
      .innerText(),
    RegExp("^0 of " + all + "\\s+Your games$"),
  );
  await fits("own-endgame");
  // The openings they play, and the line they learned.
  await room("Learn");
  await button("Openings").click();
  await tile("played").waitFor();
  const squares = await page
    .locator(".courses > button")
    .evaluateAll((all) => all.map((e) => e.dataset.tile));
  assert.deepEqual(squares.slice(13), ["all", "played", "lines"]);
  await fits("openings");
  await tile("played").click();
  assert.ok((await group("You play these").getByRole("button").count()) >= 1);
  await fits("played");
  await tile("lines").click();
  const known = page.locator(".my-lines button");
  assert.equal(await known.count(), 1);
  assert.match(await known.innerText(), /Italian Game[\s\S]*Today/);
  await fits("lines");
  await known.click();
  // Nobody answers for the masters here, so the page says that as well.
  await page.getByText("No connection.", { exact: true }).waitFor();
  await fits("opening");
  await button("Surprise me").click();
  const ply = Number(await page.locator("[data-ply]").getAttribute("data-ply"));
  // White plays the line until the other side does something else.
  const moves = [
    "e2e4",
    "e7e5",
    "g1f3",
    "b8c6",
    "f1c4",
    "f8c5",
    "c2c3",
    "g8f6",
    "d2d3",
    "d7d6",
    "e1g1",
    "e8g8",
  ];
  for (let i = Math.max(0, ply - 4); i < ply; i++)
    if (i % 2 === 0) await move(moves[i]);
  await says("leaves your line with");
  await fits("surprise");
}
