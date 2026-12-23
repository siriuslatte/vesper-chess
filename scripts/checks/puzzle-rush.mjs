// Puzzle rush in all its ways, and the panel beside a normal puzzle. A local
// stand-in serves puzzles made of the blunders in the sample games.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { makeFen } from "chessops/fen";
import { parsePgn } from "chessops/pgn";
import { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import { makeUci, parseUci } from "chessops/util";
const pool = [];
for (const g of JSON.parse(
  gunzipSync(readFileSync("tests/fixtures/season.json.gz")).toString(),
).games) {
  const p = Chess.default(),
    sans = [...parsePgn(g.pgn)[0].moves.mainline()].map((n) => n.san);
  sans.forEach((san, i) => {
    const before = makeFen(p.toSetup()),
      m = parseSan(p, san),
      then = g.rows.find((r) => r.i === i + 1),
      now = g.rows.find((r) => r.i === i);
    p.play(m);
    // A mistake sets the puzzle, and the engine's answer solves it.
    if (
      !["Blunder", "Mistake", "Miss"].includes(now?.label) ||
      !then?.best.pv.length
    )
      return;
    const q = p.clone(),
      line = [];
    for (const uci of then.best.pv.slice(0, i % 3 ? 1 : 3)) {
      const x = parseUci(uci);
      if (!q.isLegal(x)) break;
      line.push(uci);
      q.play(x);
    }
    if (line.length % 2) pool.push({ before, moves: [makeUci(m), ...line] });
  });
}
const lines = new Map();
let away = false,
  slow = false,
  next = 0;
export const start = {
  season: true,
  serve(url, res) {
    if (url.pathname !== "/puzzles" || away) return false;
    const [lo, hi] = [
      ...url.searchParams.get("where").matchAll(/"Rating"[>=<]+(\d+)/g),
    ].map((m) => +m[1]);
    const rows = Array.from({ length: 100 }, (_, i) => {
      const { before, moves } = pool[next % pool.length],
        id = "t" + (next++).toString(36);
      lines.set(id, moves);
      return {
        row: {
          PuzzleId: id,
          FEN: before,
          Moves: moves.join(" "),
          Rating: lo + Math.floor(((hi - lo) * i) / 100),
          RatingDeviation: 78,
          Themes: [
            ["fork", "middlegame", "short"],
            ["hangingPiece", "opening", "short"],
            ["pin", "sacrifice", "middlegame", "long"],
            ["endgame", "deflection", "kingsideAttack", "long"],
          ][i % 4],
        },
      };
    });
    const send = () => res.end(JSON.stringify({ num_rows_total: 100, rows }));
    if (slow) setTimeout(send, 1500);
    else send();
    return true;
  },
};
export default async function check(t) {
  const { page, room, button, square, shot, size, requests, assert } = t;
  const lesson = page.locator(".lesson"),
    id = () => lesson.getAttribute("data-task"),
    score = async () =>
      Number(await page.locator(".rush-score b").first().innerText());
  /** Plays on the board as soon as it takes a move. */
  const move = async (m) => {
    await page.locator("[data-square=" + m.slice(0, 2) + "].own").waitFor();
    await square(m.slice(0, 2)).click();
    await square(m.slice(2, 4)).click();
    if (m.length > 4)
      await page
        .locator(".promotion button")
        .nth(["q", "r", "b", "n"].indexOf(m[4]))
        .click();
  };
  const changed = (old) =>
    page.waitForFunction(
      (old) =>
        document.querySelector(".lesson")?.dataset.task !== old ||
        document.querySelector("[data-over]"),
      old,
    );
  const solve = async () => {
    const at = await id(),
      moves = lines.get(at);
    for (let i = 1; i < moves.length; i += 2) await move(moves[i]);
    return at;
  };
  /** Any legal move that is not the answer and not mate. */
  const fail = async () => {
    const at = await id(),
      moves = lines.get(at),
      own = pool.find((x) => x.moves === moves),
      p = Chess.fromSetup(
        (await import("chessops/fen")).parseFen(own.before).unwrap(),
      ).unwrap();
    p.play(parseUci(moves[0]));
    for (const [from, to] of p.allDests())
      for (const s of to) {
        const m = { from, to: s },
          q = p.clone();
        if (makeUci(m) === moves[1].slice(0, 4)) continue;
        if (p.board.get(from).role === "pawn" && (s < 8 || s > 55)) continue;
        q.play(m);
        if (q.isCheckmate()) continue;
        await move(makeUci(m));
        return at;
      }
  };
  const { app } = t;
  const sizes = [
    [1060, 720, "small"],
    [1394, 900, ""],
    [1920, 1080, "large"],
  ];
  const fit = async (w, h) => {
    // The smallest window is that small with its frame.
    if (h > 720) await size(w, h);
    else
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setSize(1060, 720),
      );
    // A small screen may not allow the largest size, so this only waits.
    await page.waitForTimeout(500);
  };
  /** A picture at every size, where nothing may stick out or scroll. */
  const all = async (what) => {
    for (const [w, h, name] of sizes) {
      await fit(w, h);
      const out = await page.evaluate(() => {
        const bad = [],
          panel = document.querySelector(".lesson-panel");
        const edge = panel.getBoundingClientRect();
        if (document.documentElement.scrollHeight > innerHeight + 1)
          bad.push("page scrolls");
        for (const e of panel.querySelectorAll("*")) {
          const s = getComputedStyle(e),
            r = e.getBoundingClientRect();
          if (
            /auto|scroll/.test(s.overflowY) &&
            e.scrollHeight > e.clientHeight + 1
          )
            bad.push("scrolls: " + e.className);
          if (
            r.width &&
            (r.right > edge.right + 1 || r.bottom > edge.bottom + 1)
          )
            if (!e.closest(".rush-past, .piece, .rush-lives"))
              bad.push("sticks out: " + e.tagName + " " + e.className);
          if (
            e.children.length === 0 &&
            e.textContent &&
            e.scrollWidth > e.clientWidth + 1 &&
            s.overflowX === "hidden"
          )
            bad.push("cut: " + e.textContent);
        }
        return bad;
      });
      assert.deepEqual(out, [], what + " at " + w);
      await shot(what + (name && "-" + name));
    }
    await fit(1394, 900);
  };
  await fit(1394, 900);
  await room("Puzzles");
  await page.getByText("Puzzle rush").click();
  await page.locator(".rush-ways button").first().waitFor();
  assert.equal(await page.locator(".rush-ways button").count(), 3);
  await all("lobby-new");
  // Survival: no clock, harder with every puzzle, over with the third mistake.
  await page.locator(".rush-ways button").nth(2).click();
  await page.locator(".rush[data-task]").waitFor();
  assert.equal(await page.getByRole("timer").count(), 0);
  const shown = [];
  for (let i = 0; i < 9; i++) {
    const at = i === 4 || i === 7 ? await fail() : await solve();
    shown.push(at);
    await changed(at);
  }
  assert.equal(await score(), 7);
  assert.equal(await page.locator(".rush-lives .fallen").count(), 2);
  await all("run");
  shown.push(await fail());
  await page.locator("[data-over=lives]").waitFor();
  assert.equal(new Set(shown).size, 10, "No puzzle comes twice");
  assert.equal(await page.locator(".rush-total").innerText(), "7");
  assert.equal(await page.locator(".rush-cards button").count(), 3);
  await page.locator(".rush-cards button").nth(1).click();
  await page.locator(".rush-line .strip button.on").nth(0).waitFor();
  await page.keyboard.press("ArrowRight");
  await all("over");
  const saved = await page.evaluate(() => ({
    puzzles: JSON.parse(localStorage.getItem("puzzles")),
    runs: JSON.parse(localStorage.getItem("rush")),
    log: Object.values(JSON.parse(localStorage.getItem("activity")))[0],
  }));
  assert.equal(saved.puzzles.rating, 1200, "The rating stays as it is");
  assert.equal(saved.puzzles.played, 0);
  assert.deepEqual(new Set(saved.puzzles.seen), new Set(shown));
  assert.equal(Object.keys(saved.puzzles.again).length, 3);
  assert.equal(saved.log.puzzles, 7);
  assert.equal(saved.runs.length, 1);
  assert.deepEqual([saved.runs[0].score, saved.runs[0].missed], [7, 3]);
  const asked = requests.filter((r) => r.url.pathname === "/puzzles").length;
  assert.ok(asked <= 6, "A run needs a handful of requests, not " + asked);
  // Three minutes. The clock is moved forward instead of waited for.
  await button("Other mode").click();
  await page.locator(".rush-ways button").first().click();
  await page.locator(".rush[data-task]").waitFor();
  assert.match(await page.getByRole("timer").innerText(), /^(3:00|2:\d\d)$/);
  let at = await solve();
  await changed(at);
  const [m, sec] = (await page.getByRole("timer").innerText()).split(":");
  await page.evaluate(
    (left) => {
      const real = Date.now;
      window.skip = (left - 9.5) * 1000;
      Date.now = () => real() + window.skip;
    },
    60 * m + +sec,
  );
  await page.locator(".rush-clock.low").waitFor();
  await shot("low");
  await page.evaluate(() => (window.skip += 10000));
  await page.locator("[data-over=time]").waitFor();
  assert.equal(await page.locator(".rush-total").innerText(), "1");
  await all("time");
  console.log("  runs with and without a clock passed");
  // Without the internet the clock stands still and there is a way to retry.
  await page.evaluate(() => (window.skip = 0));
  await page.locator('[title="Back to puzzle rush"]').click();
  assert.deepEqual(await page.locator(".rush-ways strong").allInnerTexts(), [
    "1",
    "7",
  ]);
  await all("lobby");
  // Many more levels are needed than were fetched ahead.
  away = true;
  await page.locator(".rush-ways button").nth(1).click();
  await page.locator(".rush[data-task]").waitFor();
  while (!(await page.getByText("No puzzles came through").count())) {
    at = await id();
    if (!at) {
      await page.waitForTimeout(50);
      continue;
    }
    await solve();
    await changed(at);
  }
  const still = await page.getByRole("timer").innerText(),
    before = await score();
  await page.evaluate(() => (window.skip += 60000));
  await page.waitForTimeout(400);
  assert.equal(await page.getByRole("timer").innerText(), still);
  await shot("offline");
  slow = true;
  away = false;
  await button("Try again").click();
  await page.getByText("Getting puzzles").waitFor();
  await page.evaluate(() => (window.skip += 60000));
  await page.locator(".rush[data-task]").waitFor();
  assert.equal(await score(), before);
  assert.match(await page.getByRole("timer").innerText(), /^[1-5]:\d\d$/);
  slow = false;
  // Leaving the room in the middle of a run keeps what it came to.
  await room("Home");
  await page.locator(".home").waitFor();
  const kept = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("rush")),
  );
  assert.deepEqual([kept.at(-1).way, kept.at(-1).score], ["five", before]);
  console.log("  a run without the internet passed");
  await panel(t, { all, solve, fail, id, changed, move });
}
/** The panel beside a normal puzzle, a repeat and a mistake from a game. */
async function panel(t, { all, solve, fail, id, changed }) {
  const { page, room, button, shot, assert } = t,
    side = page.locator(".lesson-panel"),
    // Ten days of puzzles, the rating rising from day to day.
    days = await page.evaluate(() => {
      const k = JSON.parse(localStorage.getItem("puzzles"));
      k.played = 90;
      k.rating = 1164;
      [1098, 1121, 1109, 1131, 1140, 1128, 1147, 1139, 1164].forEach((r, i) => {
        const d = new Date(Date.now() - (9 - i) * 86400000),
          two = (n) => String(n).padStart(2, "0");
        k.days[
          d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate())
        ] = [r, 5 + ((i * 5) % 8), 1 + ((i * 3) % 4)];
      });
      k.themes = {
        fork: [14, 5],
        pin: [3, 6],
        sacrifice: [5, 3],
        long: [2, 1],
      };
      // One of the puzzles missed in the rush is due today.
      Object.values(k.again)[0].progress = {
        box: 2,
        due: Date.now() - 1000,
        runs: 1,
        clean: 1,
      };
      localStorage.setItem("puzzles", JSON.stringify(k));
      return Object.keys(k.days).length;
    });
  assert.equal(days, 9);
  await room("Puzzles");
  await page.locator(".mode.lead").click();
  await page.locator(".lesson[data-task]").waitFor();
  /** Nothing about the puzzle itself before it is solved. */
  const closed = async () => {
    assert.equal(await page.locator(".puzzle-ideas").count(), 0);
    assert.equal(await page.locator(".outcome").count(), 0);
    assert.doesNotMatch(
      await side.innerText(),
      /Fork|Hanging|Pin|Sacrifice|Puzzle\n/,
    );
  };
  await page.locator(".puzzle-course").waitFor();
  assert.match(await page.locator(".puzzle-standing").innerText(), /1164/);
  await closed();
  await all("panel-first");
  for (let i = 0; i < 5; i++) {
    const at = await solve();
    await page.locator(".outcome").waitFor();
    assert.equal(await page.locator(".puzzle-marks .won").count(), i + 1);
    await page.keyboard.press("Enter");
    await changed(at);
  }
  assert.equal(await page.locator(".puzzle-run b").innerText(), "5");
  assert.match(
    await page.locator(".puzzle-standing").innerText(),
    /Today\s*\+\d+/,
  );
  await closed();
  await all("panel");
  let at = await solve();
  await page.locator(".puzzle-ideas").waitFor();
  assert.ok(await page.locator(".puzzle-ideas > div").count());
  await all("panel-solved");
  await page.keyboard.press("Enter");
  await changed(at);
  // Then a wrong move, and what the engine says about it.
  at = await fail();
  await page.locator(".verdict.wrong").waitFor();
  await page.waitForFunction(
    () => document.querySelector(".verdict")?.textContent.length > 20,
  );
  assert.equal(await page.locator(".puzzle-run b").innerText(), "0");
  await closed();
  await all("panel-wrong");
  await button("Solution").click();
  await page.locator(".outcome").waitFor();
  await all("panel-missed");
  await button("Back to the puzzles").click();
  // A puzzle that was missed earlier.
  await page.locator(".mode").filter({ hasText: "Try again" }).click();
  await page.locator(".lesson[data-task]").waitFor();
  await closed();
  assert.equal(await page.locator(".puzzle-pips .on").count(), 1);
  await all("panel-again");
  await solve();
  await page.locator(".outcome").waitFor();
  await shot("panel-again-solved");
  await button("Back to the puzzles").click();
  // And mistakes from the sample games.
  await page.locator(".mode").filter({ hasText: "Your mistakes" }).click();
  await page.locator(".lesson[data-task]").waitFor();
  await page.locator(".puzzle-kinds").first().waitFor();
  await all("panel-mistake");
  await button("Solution").click();
  await page.locator(".outcome").waitFor();
  await all("panel-mistake-done");
  assert.ok(await id());
  console.log("  the panel beside a puzzle passed");
}
