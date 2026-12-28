// The exercises made from the student's own games: pieces that hang, tactic or
// not, endgames to play out, their openings, their learned lines and an
// opponent who leaves one of them.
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
  [1366, 700],
  [1920, 1080],
  [1394, 900],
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
  /** Nothing scrolls the page, and no button is cut off. */
  const fits = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(150);
      assert.deepEqual(
        await page.evaluate(() => [
          document.documentElement.scrollHeight > innerHeight + 1,
          [
            ...document.querySelectorAll(
              ".lesson-actions, .lesson-actions button, .openings-head, .modes.extra .mode, .scan-ask button, .about-head, .my-openings > button",
            ),
          ]
            .filter((e) => e.scrollWidth > e.clientWidth + 1)
            .map((e) => e.className + ": " + e.textContent.slice(0, 50)),
        ]),
        [false, []],
        what + " at " + w + " x " + h,
      );
      await shot(what + "-" + w);
    }
  };
  const mode = (name) => page.locator(".mode").filter({ hasText: name });
  await room("Puzzles");
  await mode("What hangs here?").waitFor();
  await fits("puzzles");
  // A round: a square where nothing hangs, then giving up on the rest.
  await mode("What hangs here?").click();
  await page.locator(".vision-start").click();
  const spot = page.locator("[data-drill=hangs]"),
    first = await spot.getAttribute("data-spot");
  assert.match(first, /^season-/, "from the student's own games");
  await button("I see no more").click();
  assert.ok((await page.locator(".vision-layer .here").count()) >= 1);
  assert.match(
    await page.locator(".say p").innerText(),
    /^(Your|Their) \w+ on [a-h][1-8] /,
  );
  await fits("hangs");
  await button("Next").click();
  assert.notEqual(await spot.getAttribute("data-spot"), first);
  await button("All exercises").click();
  // Tactic or not: ten positions, whatever the answers are.
  await mode("Tactic or not?").click();
  const quiz = page.locator("[data-drill=tactic]");
  await quiz.waitFor();
  await fits("tactic");
  for (let i = 0; ; i++) {
    assert.ok(i <= 12);
    await button("Nothing").click();
    await page.locator("[data-phase=told]").waitFor();
    assert.ok((await page.locator(".say p").innerText()).length > 10);
    await button("Next").click();
    if (await page.locator("[data-phase=over]").count()) break;
  }
  assert.match(await page.locator(".scan-total").innerText(), /^\d+\s+of \d+$/);
  await shot("tactic-over");
  // An endgame of an own game.
  await room("Endgames");
  const own = page.locator("[data-own]");
  await own.first().waitFor();
  await shot("own-endgames");
  await own.first().click();
  await page
    .locator(".say h3")
    .getByText(/to (win|draw)$/)
    .waitFor();
  assert.match(
    await page.locator(".endgame-beside .puzzle-standing").innerText(),
    /^Your games\s+0 \/ \d+/,
  );
  await fits("own-endgame");
  // The openings they play, and the line they learned.
  await room("Openings");
  assert.ok((await page.locator(".my-openings > button").count()) >= 1);
  assert.equal(await page.locator(".courses > button").count(), 13);
  await fits("openings");
  await page.locator(".lines-button").click();
  const known = page.locator(".my-lines button");
  assert.equal(await known.count(), 1);
  assert.match(await known.innerText(), /Italian Game[\s\S]*Due now/);
  await shot("lines");
  await known.click();
  await button("Surprise me").waitFor();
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
  await page
    .locator(".say h3")
    .getByText(/leaves your line with/)
    .waitFor();
  await fits("surprise");
}
