// Puzzle rush in all its ways, and the panel beside a normal puzzle. A local
// stand-in serves puzzles made of the blunders in the sample games.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { makeFen, parseFen } from "chessops/fen";
import { parsePgn } from "chessops/pgn";
import { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import { makeUci, parseUci } from "chessops/util";
import { misfits } from "../test-window.mjs";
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
const themes = [
    ["fork", "middlegame", "short"],
    ["hangingPiece", "opening", "short"],
    ["pin", "sacrifice", "middlegame", "long"],
    ["endgame", "deflection", "kingsideAttack", "long"],
  ],
  // A part of the game or a length is no idea.
  ideas = {
    fork: "Fork",
    hangingPiece: "Hanging piece",
    pin: "Pin",
    sacrifice: "Sacrifice",
    deflection: "Deflection",
    kingsideAttack: "Kingside attack",
  };
/** Every puzzle that was served, by its name. */
const sent = new Map();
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
        list = rating >= 630 && rating < 690 ? long : pool,
        { before, moves } = list[next % list.length],
        id = "t" + (next++).toString(36);
      sent.set(id, { before, moves, rating, themes: themes[i % 4] });
      return {
        row: {
          PuzzleId: id,
          FEN: before,
          Moves: moves.join(" "),
          Rating: rating,
          RatingDeviation: 78,
          Themes: themes[i % 4],
        },
      };
    });
    const send = () => res.end(JSON.stringify({ num_rows_total: 100, rows }));
    if (slow) setTimeout(send, 1500);
    else send();
    return true;
  },
};
const sizes = [
  [1044, 681],
  [1440, 900],
  [1920, 1032],
  [3440, 1392],
];
/**
 * Runs in the page and names what does not fit below the first row. A row or a
 * chart is there in full or not at all, and nothing has to be scrolled unless
 * the coach needs the room to explain a wrong move.
 */
function cut() {
  const box = document.querySelector(".below"),
    talks = document.querySelector(".verdict.wrong");
  if (!box || box.scrollHeight <= box.clientHeight + 2) return [];
  const { bottom } = box.getBoundingClientRect();
  return [...box.querySelectorAll(".entry, .track, p")]
    .filter((e) => {
      const r = e.getBoundingClientRect();
      return r.bottom > bottom + 2 && (!talks || r.top < bottom - 2);
    })
    .map((e) => e.innerText.replace(/\s+/g, " ").trim() || e.className);
}
/** Words as they are read, whatever stands between them. */
const flat = (text) => text.replace(/\s+/g, " ").trim();
export default async function check(t) {
  const { page, room, button, square, shot, size, requests, assert } = t;
  const task = page.locator(".stage [data-task]"),
    /** The puzzle on the board, as soon as there is one. */
    id = () => task.getAttribute("data-task"),
    timer = page.getByRole("timer"),
    row = (group, name) =>
      page
        .getByRole("group", { name: group })
        .locator(".entry", { hasText: name }),
    train = (name) => row("Ways to train", name),
    standing = page.locator(".puzzles .standing");
  /** Plays on the board as soon as it takes a move. */
  const move = async (m) => {
    await page.locator("[data-square=" + m.slice(0, 2) + "].own").waitFor();
    await square(m.slice(0, 2)).click();
    await square(m.slice(2, 4)).click();
    if (m.length > 4)
      await page.locator(".promotion button").nth("qrbn".indexOf(m[4])).click();
  };
  const changed = (old) =>
    page.waitForFunction(
      (old) =>
        document.querySelector("[data-task]")?.dataset.task !== old ||
        document.querySelector("[data-over]"),
      old,
    );
  const solve = async () => {
    const at = await id(),
      { moves } = sent.get(at);
    for (let i = 1; i < moves.length; i += 2) await move(moves[i]);
    return at;
  };
  /** Any legal move that is not the answer and not mate. */
  const fail = async () => {
    const at = await id(),
      { before, moves } = sent.get(at),
      p = Chess.fromSetup(parseFen(before).unwrap()).unwrap();
    p.play(parseUci(moves[0]));
    for (const [from, to] of p.allDests())
      for (const s of to) {
        const m = { from, to: s },
          q = p.clone();
        if (makeUci(m) === moves[1].slice(0, 4)) continue;
        if (p.board.get(from).role === "pawn" && (s < 8 || s > 55)) continue;
        // Castling again.
        if (p.board[p.turn].has(s)) continue;
        q.play(m);
        if (q.isCheckmate()) continue;
        await move(makeUci(m));
        return at;
      }
  };
  /** A picture at every size, with everything whole and in sight. */
  const fits = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(150);
      assert.deepEqual(await page.evaluate(misfits), [], what + " at " + w);
      assert.deepEqual(await page.evaluate(cut), [], what + " at " + w);
      await shot(what + "-" + w);
    }
    await size(1440, 900);
  };
  /** Opens the room, which begins with a puzzle at the student's level. */
  const enter = async () => {
    await room("Puzzles");
    await page.locator(".puzzles:not(.home) [data-task]").waitFor();
  };
  /** What the numbers behind the first row say. */
  const behind = async (look) => {
    await standing.click();
    const out = await look();
    await standing.click();
    return out;
  };
  const says = async () => flat(await page.locator(".rush .say").innerText()),
    total = async () =>
      flat(await page.locator(".rush .say h1").first().innerText()),
    // It stands in the place of the clock where there is none.
    score = async () =>
      parseInt(
        await page
          .locator(".rush .sum b, .rush .clock:not([role])")
          .first()
          .innerText(),
      ),
    begin = async (way) => {
      await button(way).click();
      await button("Start").click();
      await page.locator(".rush [data-task]").waitFor();
    },
    cards = page
      .getByRole("group", { name: "Puzzles to look at" })
      .getByRole("button"),
    line = page.locator(".rush .answer .strip button");
  /** In the smallest window the blocks of the result leave no hole. */
  const even = async () => {
    await size(1044, 681);
    const gaps = await page.locator(".rush .panel > *").evaluateAll((all) => {
      const parts = all
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.height);
      return parts.slice(1).map((r, i) => r.top - parts[i].bottom);
    });
    assert.equal(gaps.length, 3);
    assert.ok(
      gaps.every((gap) => Math.abs(gap) < 1),
      "Gaps of " + gaps,
    );
  };
  await size(1440, 900);
  await enter();
  const asked = () =>
      requests.filter((r) => r.url.pathname === "/puzzles").length,
    first = asked();
  await train("Puzzle rush").click();
  assert.deepEqual(
    await page
      .getByRole("group", { name: "Ways to play" })
      .getByRole("button")
      .allInnerTexts(),
    ["3 minutes", "5 minutes", "Survival"],
  );
  await fits("lobby-new");
  // Survival: no clock, harder with every puzzle, over with the third mistake.
  await begin("Survival");
  assert.equal(await timer.count(), 0);
  const shown = [];
  for (let i = 0; i < 9; i++) {
    const at = i === 4 || i === 7 ? await fail() : await solve();
    shown.push(at);
    await changed(at);
  }
  assert.equal(await score(), 7);
  assert.equal(await page.locator(".rush .lives [data-lost]").count(), 2);
  assert.equal(
    await page
      .locator(".rush .lives .man")
      .evaluateAll(
        (all) =>
          new Set(all.map((e) => Math.round(e.getBoundingClientRect().top)))
            .size,
      ),
    1,
    "The kings stand on one line",
  );
  await fits("run");
  shown.push(await fail());
  await page.locator("[data-over=lives]").waitFor();
  assert.equal(new Set(shown).size, 10, "No puzzle comes twice");
  assert.equal(await total(), "7 in survival");
  assert.equal(await cards.count(), 3);
  // The first one missed was a long one.
  await cards.first().click();
  await line.nth(9).click();
  assert.equal(await line.count(), 10);
  await fits("over-long");
  await even();
  // The strip follows the move on the board, so the last one stays in sight.
  await line.first().click();
  for (let i = 1; i < 10; i++) await page.keyboard.press("ArrowRight");
  assert.ok(
    await line.last().evaluate((e) => {
      const box = e.closest(".strip").getBoundingClientRect(),
        on = e.getBoundingClientRect();
      return (
        e.matches("[aria-current]") &&
        on.top >= box.top - 1 &&
        on.bottom <= box.bottom + 1
      );
    }),
  );
  await size(1440, 900);
  await cards.nth(1).click();
  await line.nth(0).and(page.locator("[aria-current]")).waitFor();
  await page.keyboard.press("ArrowRight");
  await line.nth(1).and(page.locator("[aria-current]")).waitFor();
  await fits("over");
  await even();
  await size(1440, 900);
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
  const needed = asked() - first;
  assert.ok(needed <= 6, "A run needs a handful of requests, not " + needed);
  // Three minutes. The clock is moved forward instead of waited for.
  await button("Other mode").click();
  await begin("3 minutes");
  assert.match(await timer.innerText(), /^(3:00|2:\d\d)$/);
  let at = await solve();
  await changed(at);
  const [m, sec] = (await timer.innerText()).split(":");
  await page.evaluate(
    (left) => {
      const real = Date.now;
      window.skip = (left - 9.5) * 1000;
      Date.now = () => real() + window.skip;
    },
    60 * m + +sec,
  );
  await page.locator(".rush .clock[data-low]").waitFor();
  await shot("low");
  await page.evaluate(() => (window.skip += 10000));
  await page.locator("[data-over=time]").waitFor();
  assert.equal(await total(), "1 in 3 minutes");
  await fits("time");
  // A double click on "Stop" ends one run and does not begin another, though
  // "Play again" comes up under the pointer.
  await button("Play again").click();
  await page.locator(".rush [data-task]").waitFor();
  const stop = await button("Stop").boundingBox(),
    [x, y] = [stop.x + stop.width * 0.75, stop.y + stop.height / 2];
  await page.mouse.dblclick(x, y);
  await page.locator("[data-over=left]").waitFor();
  assert.equal(await total(), "0 in 3 minutes");
  const again = await button("Play again").boundingBox();
  assert.ok(
    x > again.x &&
      x < again.x + again.width &&
      y > again.y &&
      y < again.y + again.height,
  );
  console.log("  runs with and without a clock passed");
  // Without the internet the clock stands still and there is a way to retry.
  await page.evaluate(() => (window.skip = 0));
  // A click this soon would still count as the second half of that one.
  await page.waitForTimeout(600);
  await page.locator('[title="Back to puzzle rush"]').click();
  for (const [way, words] of [
    ["3 minutes", /^Three mistakes .+ You solved 1 today\. None missed\./],
    ["5 minutes", /^Three mistakes and it’s over Ready\?$/],
    ["Survival", /^7 in survival Can you beat it\? That was today\./],
  ]) {
    await button(way).click();
    assert.match(await says(), words);
  }
  await fits("lobby");
  // Many more levels are needed than were fetched ahead.
  away = true;
  await begin("5 minutes");
  while (!(await page.getByText("No puzzles came through").count())) {
    if (!(await task.count())) {
      await page.waitForTimeout(50);
      continue;
    }
    at = await solve();
    await changed(at);
  }
  const still = await timer.innerText(),
    before = await score();
  await page.evaluate(() => (window.skip += 60000));
  await page.waitForTimeout(400);
  assert.equal(await timer.innerText(), still);
  await fits("offline");
  slow = true;
  away = false;
  await button("Try again").click();
  await page.getByText("Getting puzzles").waitFor();
  await page.evaluate(() => (window.skip += 60000));
  await page.locator(".rush [data-task]").waitFor();
  assert.equal(await score(), before);
  assert.match(await timer.innerText(), /^[1-5]:\d\d$/);
  slow = false;
  // Leaving the room in the middle of a run keeps what it came to.
  await room("Home");
  await page.locator(".stage.home").waitFor();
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
  await enter();
  assert.match(
    await behind(() => row("Your puzzles", "Solved today").innerText()),
    new RegExp("^" + (8 + before) + "\\s"),
    "The runs count for the day",
  );
  assert.equal(
    flat(await train("Puzzle rush").innerText()),
    "Puzzle rush Best 21",
  );
  await train("Puzzle rush").click();
  const runs = page
    .getByRole("list", { name: "The last runs in 5 minutes" })
    .getByRole("button");
  await runs.first().waitFor();
  assert.equal(await runs.count(), 3);
  assert.equal(await says(), "19 in 5 minutes Can you beat it?");
  // A press on a column tells more about that run, another one goes back.
  await runs.nth(1).click();
  assert.match(
    await says(),
    /^14 (yesterday|on \w+ \d+) 2 missed\. The hardest one solved was 1060\.$/,
  );
  await runs.nth(1).click();
  assert.equal(await total(), "19 in 5 minutes");
  await fits("lobby-full");
  console.log("  a run without the internet passed");
  await panel(t, {
    ...{ fits, solve, fail, id, changed, enter, behind, row, train, standing },
  });
}
/** The panel beside a normal puzzle, a repeat and a mistake from a game. */
async function panel(t, tools) {
  const { page, room, button, assert } = t,
    { fits, solve, fail, id, changed, enter, behind, row, train } = tools,
    { standing } = tools,
    over = button("Next"),
    right = page.locator(".panel > .track [data-mark=right]"),
    where = async () => flat(await standing.innerText()),
    /** The quiet button that leads back to the puzzles. */
    leave = () =>
      page
        .locator(".acts")
        .getByRole("button", { name: "Puzzles", exact: true })
        .click();
  // Ten days of puzzles, the rating rising from day to day.
  const [days, due] = await page.evaluate(() => {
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
    const again = Object.values(k.again)[0];
    again.progress = {
      box: 2,
      due: Date.now() - 1000,
      runs: 1,
      clean: 1,
    };
    localStorage.setItem("puzzles", JSON.stringify(k));
    return [Object.keys(k.days).length, again.id];
  });
  assert.equal(days, 9);
  await enter();
  /** Nothing about the puzzle itself before it is solved. */
  const closed = async () => {
    assert.equal(
      await page.getByRole("group", { name: "This puzzle" }).count(),
      0,
    );
    assert.equal(await page.locator(".acts .go").count(), 0);
    assert.doesNotMatch(
      await page.locator(".panel").innerText(),
      /Fork|Hanging|Pin|Sacrifice|Deflection|Kingside/,
    );
  };
  /** How hard it was and its ideas, with a number only where there is a score. */
  const told = async (at) => {
    const { rating, themes } = sent.get(at),
      tries = await page.evaluate(
        () => JSON.parse(localStorage.getItem("puzzles")).themes,
      );
    assert.equal(
      flat(await row("This puzzle", /Puzzle$/).innerText()),
      rating + " Puzzle",
    );
    assert.deepEqual(
      (
        await page
          .getByRole("group", { name: "This puzzle" })
          .getByRole("button")
          .allInnerTexts()
      ).map(flat),
      themes
        .filter((theme) => ideas[theme])
        .map((theme) => {
          const [won = 0, lost = 0] = tries[theme] || [],
            share = Math.round((100 * won) / (won + lost));
          return (won + lost < 4 ? "" : share + "% ") + ideas[theme];
        }),
    );
  };
  await page.locator(".standing .spark polyline").waitFor();
  assert.equal(await where(), "1164 Rating");
  await closed();
  assert.equal(await right.count(), 0);
  await page.getByRole("img", { name: "No results yet" }).waitFor();
  await fits("panel-first");
  for (let i = 0; i < 5; i++) {
    const at = await solve();
    await over.waitFor();
    assert.equal(await right.count(), i + 1);
    await page.keyboard.press("Enter");
    await changed(at);
  }
  const streak = async () =>
    flat(await row("Your puzzles", "In a row").innerText());
  assert.equal(await behind(streak), "5 In a row Best 5");
  assert.match(await where(), /^\d+ Rating \+\d+ today$/);
  await closed();
  await fits("panel");
  await behind(() => fits("panel-numbers"));
  let at = await solve();
  await over.waitFor();
  await told(at);
  await fits("panel-solved");
  // The first move of the next one joins the panel without moving anything.
  const [early, late] = await page.evaluate(async (at) => {
    const tops = [];
    document.querySelector(".acts .go").click();
    while (tops[1] === undefined) {
      await new Promise(requestAnimationFrame);
      const now = document.querySelector("[data-task]");
      if (!now || now.dataset.task === at) continue;
      const moves = document.querySelectorAll(".told .strip span").length;
      tops[+!!moves] ??= document.querySelector(".standing").offsetTop;
    }
    return tops;
  }, at);
  assert.ok(early > 0);
  assert.equal(late, early);
  // Then a wrong move, and what the engine says about it.
  at = await fail();
  await page.locator(".verdict.wrong").waitFor();
  await page.waitForFunction(
    () => document.querySelector(".verdict")?.textContent.length > 20,
  );
  assert.equal(await behind(streak), "0 In a row Best 6");
  await closed();
  await fits("panel-wrong");
  await button("Solution").click();
  await over.waitFor();
  await told(at);
  await fits("panel-missed");
  await over.click();
  await changed(at);
  // A puzzle that was missed earlier.
  assert.equal(flat(await train("Try again").innerText()), "Try again 1 left");
  await train("Try again").click();
  await page.locator('[data-task="' + due + '"]').waitFor();
  await closed();
  assert.equal(await where(), "1 of 3 Repeats");
  await fits("panel-again");
  const todays = async () =>
      Number(
        await page.locator(".below > .track [data-mark=now] b").innerText(),
      ),
    until = await behind(todays);
  await solve();
  await over.waitFor();
  assert.match(await where(), /^2 of 3 Repeats Comes back /);
  assert.equal(await behind(todays), until + 1, "A repeat counts as well");
  await fits("panel-again-solved");
  await leave();
  // And mistakes from the sample games.
  const left = async () =>
      Number(
        flat(await train("Your mistakes").innerText()).match(/ (\d+) left$/)[1],
      ),
    all = await left();
  await train("Your mistakes").click();
  await page.locator('[data-task^="season-"]').waitFor();
  await fits("panel-mistake");
  await behind(async () => {
    const kinds = await row(
      "Your mistakes",
      /Blunder|Mistake|Miss/,
    ).allInnerTexts();
    assert.equal(
      kinds.reduce((n, text) => n + parseInt(text), 0),
      Math.min(40, all),
      String(kinds),
    );
    await fits("panel-mistake-numbers");
  });
  await button("Solution").click();
  await over.waitFor();
  await fits("panel-mistake-done");
  at = await id();
  await page.keyboard.press("Enter");
  await changed(at);
  assert.match(await where(), / 1 done today$/);
  assert.equal(await left(), all - 1);
  await fits("panel-mistake-next");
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
  await page.locator(".stage.home").waitFor();
  await enter();
  assert.equal(await left(), 1);
  await train("Your mistakes").click();
  await page.locator('[data-task^="season-"]').waitFor();
  const empty = async (what) => {
    await page.getByText("Your week starts here.").waitFor();
    await fits(what);
  };
  await behind(() => empty("panel-mistake-one"));
  await leave();
  await page.getByText("From easy to master level").waitFor();
  await behind(() => empty("panel-new"));
  console.log("  the panel beside a puzzle passed");
}
