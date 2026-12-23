// Puzzle rush in all its ways, and the panel beside a normal puzzle. A local
// stand-in serves puzzles made of the blunders in the sample games.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { makeFen } from "chessops/fen";
import { parsePgn } from "chessops/pgn";
import { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import { makeUci, parseUci } from "chessops/util";
const pool = [],
  // Longer than any the engine gave: the next nine moves of a game.
  long = [];
for (const g of JSON.parse(
  gunzipSync(readFileSync("tests/fixtures/season.json.gz")).toString(),
).games) {
  const p = Chess.default(),
    sans = [...parsePgn(g.pgn)[0].moves.mainline()].map((n) => n.san),
    whole = [];
  let from;
  sans.forEach((san, i) => {
    const before = makeFen(p.toSetup()),
      m = parseSan(p, san),
      then = g.rows.find((r) => r.i === i + 1),
      now = g.rows.find((r) => r.i === i);
    p.play(m);
    if (i === 19) from = before;
    if (i >= 19 && i < 29) whole.push(makeUci(m));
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
  // Castling is written another way here than in the app.
  if (whole.length === 10 && !sans.slice(19, 29).join().includes("O"))
    long.push({ before: from, moves: whole });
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
      const rating = lo + Math.floor(((hi - lo) * i) / 100),
        // The fifth puzzle of a rush, and the ones close to it, are long.
        list = rating >= 645 && rating < 675 ? long : pool,
        { before, moves } = list[next % list.length],
        id = "t" + (next++).toString(36);
      lines.set(id, moves);
      return {
        row: {
          PuzzleId: id,
          FEN: before,
          Moves: moves.join(" "),
          Rating: rating,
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
      own = [...pool, ...long].find((x) => x.moves === moves),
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
  const sizes = [
    [1044, 681, "small"],
    [1394, 900, ""],
    [1920, 1080, "large"],
  ];
  const fit = async (w, h) => {
    await size(w, h);
    await page.waitForTimeout(500);
  };
  /** A picture at every size, where nothing may stick out or scroll. */
  const all = async (what) => {
    for (const [w, h, name] of sizes) {
      await fit(w, h);
      const out = await page.evaluate(() => {
        const bad = [],
          panel = document.querySelector(".lesson-panel"),
          aside = (e) =>
            e &&
            e.getBoundingClientRect().left >=
              e.parentElement.getBoundingClientRect().right - 1;
        const edge = panel.getBoundingClientRect();
        if (document.documentElement.scrollHeight > innerHeight + 1)
          bad.push("page scrolls");
        for (const e of panel.querySelectorAll("*")) {
          const s = getComputedStyle(e),
            r = e.getBoundingClientRect();
          if (
            /auto|scroll/.test(s.overflowY) &&
            e.scrollHeight > e.clientHeight + 1 &&
            // The strip of a long solution follows the move on the board.
            !e.matches(".rush-line .strip")
          )
            bad.push("scrolls: " + e.className);
          if (
            r.width &&
            (r.right > edge.right + 1 || r.bottom > edge.bottom + 1)
          )
            // What steps aside for want of room is out of sight as a whole.
            if (
              !e.closest(".piece, .rush-lives") &&
              !aside(e.closest(".rush-past > *, .puzzle-beside > div > *"))
            )
              bad.push("sticks out: " + e.tagName + " " + e.className);
          if (e.matches("button > svg")) {
            const b = e.parentElement.getBoundingClientRect();
            if (r.right > b.right || r.left < b.left)
              bad.push("outside its button: " + e.parentElement.textContent);
          }
          // A row or a chart is there in full or not at all.
          if (e.matches(".rush-past > *, .puzzle-beside > div > *")) {
            const box = e.parentElement.getBoundingClientRect();
            if (!aside(e) && r.bottom > box.bottom + 1)
              bad.push("cut below: " + e.className + e.textContent);
            for (const x of e.querySelectorAll("b, small, span"))
              if (x.getBoundingClientRect().top < r.top - 1)
                bad.push("sticks out above: " + e.className);
          }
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
  /** The result has no chart in the smallest window, and no hole either. */
  const even = async () => {
    await fit(1044, 681);
    const gaps = await page.evaluate(() => {
      const parts = [...document.querySelector(".rush-end").children]
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.height);
      return parts.slice(1).map((r, i) => r.top - parts[i].bottom);
    });
    assert.equal(gaps.length, 4);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) < 1, "Gaps of " + gaps);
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
  assert.equal(
    await page
      .locator(".rush-lives .piece")
      .evaluateAll(
        (all) =>
          new Set(all.map((e) => Math.round(e.getBoundingClientRect().top)))
            .size,
      ),
    1,
    "The kings stand on one line",
  );
  await all("run");
  shown.push(await fail());
  await page.locator("[data-over=lives]").waitFor();
  assert.equal(new Set(shown).size, 10, "No puzzle comes twice");
  assert.equal(await page.locator(".rush-total").innerText(), "7");
  assert.equal(await page.locator(".rush-cards button").count(), 3);
  // The first one missed was a long one. Its last move stays in sight.
  await page.locator(".rush-line .strip button").nth(9).click();
  assert.equal(await page.locator(".rush-line .strip button").count(), 10);
  await all("over-long");
  await even();
  assert.ok(
    await page.evaluate(() => {
      const box = document.querySelector(".rush-line .strip"),
        on = box.querySelector(".on").getBoundingClientRect();
      return on.bottom <= box.getBoundingClientRect().bottom + 1;
    }),
  );
  await page.locator(".rush-cards button").nth(1).click();
  await page.locator(".rush-line .strip button.on").nth(0).waitFor();
  await page.keyboard.press("ArrowRight");
  await all("over");
  await even();
  const saved = await page.evaluate(() => ({
    puzzles: JSON.parse(localStorage.getItem("puzzles")),
    runs: JSON.parse(localStorage.getItem("rush")),
    log: Object.values(JSON.parse(localStorage.getItem("activity")))[0],
  }));
  assert.equal(saved.puzzles.rating, 1200, "The rating stays as it is");
  assert.equal(saved.puzzles.played, 0);
  assert.deepEqual(Object.values(saved.puzzles.days), [[1200, 7, 3]]);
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
  // A double click on "End run" ends one run and does not begin another.
  await button("Play again").click();
  await page.locator(".rush[data-task]").waitFor();
  await button("End run").dblclick({ position: { x: 60, y: 15 } });
  await page.locator("[data-over=left]").waitFor();
  assert.equal(await page.locator(".rush-total").innerText(), "0");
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
  // The lobby of somebody who plays a lot.
  await page.evaluate(() =>
    localStorage.setItem(
      "rush",
      JSON.stringify(
        [9, 12, 11, 15, 14, 17, 21, 19].map((score, i) => ({
          way: ["three", "five", "survival"][i % 3],
          score,
          missed: 1 + (i % 3),
          peak: 500 + 40 * score,
          date: Date.now() - (8 - i) * 40000000,
        })),
      ),
    ),
  );
  await room("Puzzles");
  assert.match(
    await page.locator(".mode.lead").innerText(),
    new RegExp(8 + before + " solved today"),
    "The runs count for the day",
  );
  await page.getByText("Puzzle rush").click();
  await page.locator(".rush-past").waitFor();
  assert.match(await page.locator(".say").innerText(), /19 in 5 minutes/);
  await all("lobby-full");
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
      k.days = {};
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
  /** Its ideas, without its length, and a bar only where there is a score. */
  const ideas = async () => {
    const rows = page.locator(".puzzle-ideas > div");
    assert.ok(await rows.count());
    for (const row of await rows.all()) {
      assert.match(await row.innerText(), /^[A-Z][a-z ]+(\s+\d+%)?$/);
      assert.doesNotMatch(await row.innerText(), /moves/);
      assert.equal(
        await row.locator(".puzzle-track").count(),
        await row.locator("b").count(),
      );
    }
  };
  await page.locator(".puzzle-course").waitFor();
  assert.match(await page.locator(".puzzle-standing").innerText(), /1164/);
  await closed();
  assert.equal(await page.locator(".puzzle-marks").count(), 0);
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
  await ideas();
  await all("panel-solved");
  // The first move of the next one joins the panel without moving anything.
  const [early, late] = await page.evaluate(async () => {
    const tops = [];
    document.querySelector(".lesson-actions .primary").click();
    while (tops[1] === undefined) {
      const moves = document.querySelectorAll(".lesson .strip span").length;
      tops[+!!moves] ??= document.querySelector(".puzzle-standing")?.offsetTop;
      await new Promise(requestAnimationFrame);
    }
    return tops;
  });
  assert.ok(early > 0);
  assert.equal(late, early);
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
  await ideas();
  await all("panel-missed");
  await button("Back to the puzzles").click();
  // A puzzle that was missed earlier.
  await page.locator(".mode").filter({ hasText: "Try again" }).click();
  await page.locator(".lesson[data-task]").waitFor();
  await closed();
  assert.equal(await page.locator(".puzzle-pips .on").count(), 1);
  await all("panel-again");
  const todays = () =>
      page.locator(".puzzle-days .now span").first().innerText(),
    until = Number(await todays());
  await solve();
  await page.locator(".outcome").waitFor();
  assert.equal(Number(await todays()), until + 1, "A repeat counts as well");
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
  await page.keyboard.press("Enter");
  await page.locator(".puzzle-standing").waitFor();
  assert.match(
    await page.locator(".puzzle-standing").innerText(),
    /To go\s*39\s*Done today\s*1/,
  );
  await all("panel-mistake-next");
  // Somebody with a single mistake to practice, and no puzzle ever solved.
  await room("Home");
  await page.evaluate(async () => {
    localStorage.removeItem("puzzles");
    localStorage.removeItem("slips");
    localStorage.removeItem("activity");
    const db = await new Promise((ok) => {
      const r = indexedDB.open("vesper", 1);
      r.onsuccess = () => ok(r.result);
    });
    await new Promise((ok) => {
      const tx = db.transaction("studies", "readwrite"),
        store = tx.objectStore("studies"),
        r = store.getAll();
      r.onsuccess = () => {
        store.clear();
        const one = r.result.find((x) =>
          x.report?.rows.some((r) => r.label === "Blunder"),
        );
        let kept = false;
        for (const row of one.report.rows)
          if (["Blunder", "Mistake", "Miss"].includes(row.label)) {
            if (kept || row.label !== "Blunder") row.label = "Good";
            else kept = true;
          }
        delete one.own;
        store.put(one);
      };
      tx.oncomplete = ok;
    });
    db.close();
    localStorage.removeItem("me");
  });
  await page.reload();
  await page.locator(".home").waitFor();
  await room("Puzzles");
  await page.locator(".mode").filter({ hasText: "Your mistakes" }).click();
  await page.locator(".lesson[data-task]").waitFor();
  assert.match(await page.locator(".puzzle-standing").innerText(), /To go\s*1/);
  await page.getByText("Your week starts here.").waitFor();
  await all("panel-mistake-one");
  await button("Back to the puzzles").click();
  await page.locator(".mode.lead").click();
  await page.locator(".lesson[data-task]").waitFor();
  await page.getByText("Your week starts here.").waitFor();
  await all("panel-new");
  console.log("  the panel beside a puzzle passed");
}
