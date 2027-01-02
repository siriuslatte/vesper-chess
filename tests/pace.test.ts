import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mine, type Mine } from "../src/games";
import { chosen, slips } from "../src/mistakes";
import { advance, clocks, flag, matchPgn, newMatch } from "../src/match";
import {
  byPace,
  byPhase,
  course,
  flagged,
  kinds,
  limits,
  longest,
  lows,
  people,
  PLENTY,
  rushed,
  spent,
  thinks,
  timed,
  timesOf,
  written,
} from "../src/pace";
import type { Row } from "../src/review";
import { rivals } from "../src/rivals";
import type { Study } from "../src/store";
import { season, STUDENT } from "./season";
const book = Array.from("abcde", (k) =>
  readFileSync("assets/" + k + ".tsv", "utf8").trim(),
).join("\n");
const all = mine(season(), STUDENT, book);
let made = 0;
const near = (a: number | undefined, b: number, by = 1e-9) =>
  assert.ok(Math.abs(a! - b) < by, a + " is not " + b);
/** A game against Birch from moves and the clock after each of them. */
function game(
  moves: string,
  marks: (string | number | undefined)[],
  tags: Record<string, string> = {},
  more: Partial<Study> = {},
) {
  const headers = {
    White: STUDENT,
    Black: "Birch",
    Result: "0-1",
    TimeControl: "180",
    ...tags,
  };
  const black = / b /.test(tags.FEN || ""),
    pgn =
      Object.entries(headers)
        .map(([k, v]) => "[" + k + ' "' + v + '"]\n')
        .join("") +
      "\n" +
      moves
        .split(" ")
        .map((san, i) => {
          const n = i + +black,
            clk = marks[i];
          return (
            (n % 2 ? (n - 1) / 2 + 1 + "... " : n / 2 + 1 + ". ") +
            san +
            (clk === undefined ? "" : " {[%clk " + clk + "]}")
          );
        })
        .join(" ") +
      " " +
      headers.Result;
  const s = {
    id: "own-" + ++made,
    pgn,
    original: pgn,
    saved: [],
    attempts: [],
    date: made,
    ...more,
  } as unknown as Study;
  const [g] = mine([s], STUDENT, book);
  assert.ok(g, "The game can be read");
  return g;
}
test("the times beside the moves mark long thinks and slips in haste", () => {
  const control = { base: 600, plus: 0 },
    // Fifteen seconds a move: fast up to 5, slow from 22.5 on.
    clocks = [600, 600, 597, 520, 593, 519, 100, 440, 97, undefined, 96, 430],
    bad = {
      label: "Blunder",
      loss: 0.4,
      b: 0.6,
      best: { pv: ["a2a3"] },
      actual: { pv: ["g1f3"] },
    } as unknown as Row,
    rows = Array<Row>(12);
  rows[2] = rows[3] = rows[8] = bad;
  const got = timesOf(clocks, control, rows);
  assert.deepEqual(got.slice(0, 2), [undefined, undefined]);
  assert.deepEqual(got[2], { text: "3s", kind: "rushed" });
  // A slip after a long think is a long think.
  assert.deepEqual(got[3], { text: "1:20", kind: "long" });
  // Quick and fine.
  assert.deepEqual(got[4], { text: "4s", kind: undefined });
  assert.deepEqual(got[6], { text: "8:13", kind: "long" });
  // Quick and wrong, but there was no time left.
  assert.deepEqual(got[8], { text: "3s", kind: undefined });
  assert.equal(got[9], undefined);
  assert.equal(got[11], undefined);
  assert.equal(
    timesOf([7200, 7200, 3300], { base: 7200, plus: 0 })[2]!.text,
    "1h05",
  );
  // Without a time control nothing says what is long.
  assert.deepEqual(timesOf(clocks), []);
});
const knights = "Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8";
test("the time of a move is the clock before it, the increment and the clock after it", () => {
  const g = game(
    knights,
    [
      "0:02:59.9",
      "0:03:00",
      "0:02:58.5",
      "0:03:01",
      "0:02:58.5",
      undefined,
      "0:03:12",
      "0:02:40",
      "0:03:11",
      "0:02:41",
      "0:02:03",
      "0:02:42",
    ],
    { TimeControl: "180+2" },
  );
  // Nothing says when a side began to think about its first move.
  assert.equal(spent(g, 0), undefined);
  assert.equal(spent(g, 1), undefined);
  assert.equal(spent(g, 2), 3.4);
  assert.equal(spent(g, 3), 1);
  assert.equal(spent(g, 4), 2);
  // A clock is missing, once after the move and once before it.
  assert.equal(spent(g, 5), undefined);
  assert.equal(spent(g, 7), undefined);
  // The opponent gave time, so nobody knows how long the move took.
  assert.equal(spent(g, 6), undefined);
  assert.equal(spent(g, 8), 3);
  assert.equal(spent(g, 10), 70);
  // Whole seconds can be off by one.
  assert.equal(spent(g, 9), 1);
  const list = thinks(g);
  assert.deepEqual(
    list.filter((t) => t.mine).map((t) => [t.i, t.spent, t.before]),
    [
      [2, 3.4, 179.9],
      [4, 2, 178.5],
      [8, 3, 192],
      [10, 70, 191],
    ],
  );
  assert.equal(list.at(-2)!.pace, "slow");
  // Four timed moves are too few to look at.
  assert.deepEqual(timed([g]), []);
});
test("a game that starts later knows whose move it is", () => {
  const g = game(
    "Kd7 Kd3 Kd6 Kd4 Kc6 Kc4 Kb6",
    ["0:09:58", "0:10:00", "0:09:50", "0:09:10", "0:09:49", "0:09:08"],
    {
      TimeControl: "600",
      SetUp: "1",
      FEN: "4k3/8/8/8/8/4K3/P7/8 b - - 0 41",
      White: "Birch",
      Black: STUDENT,
    },
  );
  assert.equal(g.white, false);
  assert.deepEqual(
    thinks(g).map((t) => [t.i, t.mine, t.spent, t.phase]),
    [
      [2, true, 8, "Endgame"],
      [3, false, 50, "Endgame"],
      [4, true, 1, "Endgame"],
      [5, false, 2, "Endgame"],
    ],
  );
  assert.equal(written(g, 0), "41... Kd7");
  assert.equal(written(g, 1), "42. Kd3");
  assert.equal(written(all[0], 4), "3. " + all[0].sans[4]);
});
test("games without a clock are left out", () => {
  const none = game(knights, []),
    daily = game(
      knights,
      knights.split(" ").map(() => "23:59:00"),
      {
        TimeControl: "1/86400",
      },
    ),
    loose = game(
      knights,
      knights.split(" ").map(() => "0:02:00"),
      {
        TimeControl: "-",
      },
    );
  assert.deepEqual(timed([none, daily, loose]), []);
  assert.deepEqual(kinds([]), []);
  // No page asks these for an empty list, and none of them breaks on it.
  assert.deepEqual(course([]), []);
  assert.deepEqual(lows([]), []);
  assert.ok(
    byPhase([]).every((p) => p.share === 0 && p.me === undefined && !p.moves),
  );
  assert.ok(byPace([]).every((p) => p.seconds === undefined));
});
test("fast and slow follow the clock", () => {
  assert.deepEqual(limits(180, 0), { fast: 1.5, slow: 6.75 });
  assert.deepEqual(limits(600, 0), { fast: 5, slow: 22.5 });
  assert.deepEqual(limits(180, 2), { fast: 6.5 / 3, slow: 9.75 });
  assert.equal(limits(60, 0).fast, 0.5);
  // Ten seconds are a look at the board, however long the game is.
  assert.equal(limits(1800, 0).fast, 10);
  // Most moves are neither, and no kind is rare.
  const list = all.flatMap(thinks),
    share = (pace: string) =>
      list.filter((t) => t.pace === pace).length / list.length;
  assert.ok(share("normal") > 0.4 && share("fast") > 0.2);
  assert.ok(share("slow") > 0.08 && share("slow") < 0.25);
});
test("the season is read by speed, phase and clock", () => {
  assert.equal(timed(all).length, 30);
  assert.deepEqual(kinds(all), [
    ["bullet", 1],
    ["blitz", 19],
    ["rapid", 10],
  ]);
  for (const g of all)
    for (const t of thinks(g)) {
      // Worked out without the review, and the same as in it.
      assert.equal(t.phase, t.row!.phase);
      assert.equal(t.mine, t.row!.white === g.white);
      assert.ok(t.spent >= 0 && t.before <= g.base! + 60);
    }
  const blitz = all.filter((g) => g.speed === "blitz"),
    parts = byPhase(blitz);
  near(
    parts.reduce((s, p) => s + p.share, 0),
    1,
  );
  assert.ok(parts[0].me! < parts[1].me!, "The opening goes faster");
  // Blitz games with an endgame are too few to say anything about it.
  assert.ok(parts[2].moves < 40 && parts[2].me === undefined);
});
test("the clocks run down as an average over the same games", () => {
  const rapid = all.filter((g) => g.speed === "rapid"),
    line = course(rapid),
    end = line.length,
    // The clocks of both sides after a move, straight from the text.
    after = (g: Mine, move: number) => {
      const marks = [...g.s.pgn.matchAll(/%clk 0:(\d+):(\d+)/g)].map(
          (m) => (+m[1] * 60 + +m[2]) / g.base!,
        ),
        [w, b] = marks.slice(2 * move - 2, 2 * move);
      return b === undefined ? undefined : g.white ? [w, b] : [b, w];
    },
    lasted = rapid.filter((g) => after(g, end));
  // Half of the games got this far, and one move further it is fewer.
  assert.equal(lasted.length, 5);
  assert.ok(rapid.filter((g) => after(g, end + 1)).length < 5);
  assert.ok(end > 20 && end < 40);
  for (const p of line) {
    const both = lasted.map((g) => after(g, p.move)!),
      average = (i: number) => both.reduce((s, x) => s + x[i], 0) / 5;
    assert.equal(p.games, 5);
    near(p.me, average(0));
    near(p.foe, average(1));
  }
  // Without an increment no clock gains time, whichever games have ended.
  line.slice(1).forEach((p, i) => {
    assert.ok(p.me <= line[i].me && p.foe! <= line[i].foe!);
  });
  // Two games are no average.
  assert.deepEqual(course(rapid.slice(0, 2)), []);
  // A few missing clocks do not matter, a file without the first ones does.
  const holes = rapid.map((g, n) => ({
      ...g,
      clocks: g.clocks.map((c, i) => (i % 11 === n ? undefined : c)),
    })),
    late = rapid.map((g) => ({
      ...g,
      white: true,
      clocks: g.clocks.with(0, undefined),
    }));
  assert.ok(course(holes).length > 20);
  course(holes).forEach((p, i) => near(p.me, line[i].me, 0.05));
  assert.deepEqual(course(late), []);
});
test("only people are opponents, and only when they are the rule", () => {
  const rapid = all.filter((g) => g.speed === "rapid"),
    bots = (n: number) =>
      rapid.map((g, i) => (i < n ? { ...g, bot: "x" } : g)) as Mine[];
  assert.equal(people(bots(0)).length, 10);
  assert.equal(people(bots(5)).length, 5);
  // Four games against people say nothing about six against bots.
  for (const n of [6, 10]) {
    assert.deepEqual(people(bots(n)), []);
    assert.ok(course(bots(n)).every((p) => p.foe === undefined && p.me));
    assert.ok(byPhase(bots(n)).every((p) => p.foe === undefined));
    assert.ok(byPace(bots(n)).every((p) => !p.foe.moves));
  }
  assert.ok(byPhase(bots(5)).some((p) => p.foe));
});
test("mistakes are counted by the time of the move", () => {
  const list = byPace(all),
    free = all
      .flatMap(thinks)
      .filter(
        ({ mine, row }) =>
          mine && row!.label !== "Book" && !row!.forced && !row!.routine,
      );
  assert.equal(
    list.reduce((s, p) => s + p.me.moves, 0),
    free.length,
  );
  for (const p of list) {
    near(p.me.rate, p.me.wrong / p.me.moves);
    assert.ok(p.me.rate! > 0.05 && p.me.rate! < 0.4);
    assert.ok(p.foe.rate! > 0.05 && p.foe.rate! < 0.4);
  }
  assert.ok(list[0].seconds! < list[1].seconds!);
  assert.ok(list[1].seconds! < list[2].seconds!);
  // One game says nothing, whatever it says.
  const [bullet] = all.filter((g) => g.speed === "bullet");
  assert.ok(byPace([bullet]).every((p) => p.me.rate === undefined));
  // Neither do games without a review.
  const plain = all.map((g) => ({ ...g, rows: [] }));
  assert.ok(byPace(plain).every((p) => !p.me.moves && p.seconds === undefined));
  assert.deepEqual(longest(plain, 5), []);
});
test("rushed mistakes are exercises, made fast with time left, worst first", () => {
  const list = rushed(all, STUDENT),
    known = new Set(slips(season(), STUDENT).map((s) => s.id));
  assert.ok(list.length >= 10 && list.length < 40);
  list.forEach((x, n) => {
    assert.ok(known.has(x.slip.id));
    assert.equal(x.slip.id, x.g.id + ":" + x.i);
    assert.equal(x.slip.played, x.g.sans[x.i]);
    assert.ok(x.spent <= limits(x.g.base!, x.g.plus!).fast);
    assert.ok(x.before >= x.g.base! * PLENTY);
    assert.ok(!n || x.slip.row.loss <= list[n - 1].slip.row.loss);
  });
  const some = all.slice(0, 5);
  assert.ok(rushed(some, STUDENT).every((x) => some.includes(x.g)));
  const long = longest(all, 6);
  assert.equal(long.length, 6);
  assert.ok(long.every((t, n) => !n || t.spent <= long[n - 1].spent));
  assert.ok(long.every((t) => t.mine && t.row!.label));
});
test("rushed mistakes are counted in all games, not just the newest", () => {
  const items = season(),
    once = rushed(all, STUDENT).length,
    many = Array.from({ length: 10 }, (_, n) =>
      items.map((s) => ({ ...s, id: s.id + "+" + n })),
    ).flat(),
    list = rushed(mine(many, STUDENT, book), STUDENT),
    ids = list.map((x) => x.slip.id);
  assert.equal(list.length, 10 * once);
  // And each of them can be practiced.
  assert.deepEqual(
    chosen(many, STUDENT, ids).map((x) => x.id),
    ids,
  );
});
test("chosen exercises are found however many newer mistakes there are", () => {
  const items = season(),
    // Twenty times the same ten weeks, one after the other.
    many = Array.from({ length: 20 }, (_, n) =>
      items.map((s) => ({
        ...s,
        id: s.id + "-" + n,
        date: s.date - n * 70 * 86400000,
      })),
    ).flat(),
    old = rushed(mine(many.slice(-30), STUDENT, book), STUDENT),
    ids = old.map((x) => x.slip.id),
    newest = new Set(slips(many, STUDENT).map((x) => x.id));
  assert.ok(ids.length > 9 && !ids.some((id) => newest.has(id)));
  assert.deepEqual(
    chosen(many, STUDENT, ids).map((x) => x.id),
    ids,
  );
  // A game that was deleted meanwhile takes its exercises with it.
  assert.deepEqual(chosen(many, STUDENT, ["gone:12", ids[0]]).length, 1);
  assert.deepEqual(chosen([], STUDENT, ids), []);
});
test("a loss on time is known in the words of every site", () => {
  const ends = (end: string, Result = "0-1", tag = "Termination") =>
    flagged(game(knights, [], { Result, [tag]: end }));
  // Chess.com names the winner.
  assert.ok(ends("Birch won on time"));
  assert.ok(!ends(STUDENT + " won on time", "1-0"));
  assert.ok(!ends("Birch won by resignation"));
  assert.ok(!ends("Birch won by checkmate"));
  assert.ok(!ends("Birch won - game abandoned"));
  assert.ok(!ends("Game drawn by timeout vs insufficient material", "1/2-1/2"));
  // A name proves nothing.
  assert.ok(!ends("TimeOut won by checkmate"));
  // Lichess says the same for both sides, and for a draw.
  assert.ok(ends("Time forfeit"));
  assert.ok(!ends("Time forfeit", "1-0"));
  assert.ok(!ends("Time forfeit", "1/2-1/2"));
  assert.ok(!ends("Normal"));
  assert.ok(!ends("Abandoned"));
  assert.ok(ends("Time out", "0-1", "VesperFinish"));
  assert.equal(all.filter(flagged).length, 2);
});
test("a bot game counts its own clock and its own flag", () => {
  const blitz = clocks.findIndex((c) => c.seconds === 180 && c.plus === 2);
  let m = newMatch(rivals[0].id, "Black", blitz);
  const line = "g1f3 g8f6 f3g1 f6g8";
  for (const [i, move] of (line + " " + line + " " + line)
    .split(" ")
    .slice(0, 7)
    .entries())
    m = advance(m, move, i % 2 ? 21000 : 1000);
  const lost = flag(m);
  assert.equal(lost.end!.reason, "Time out");
  const [g] = mine(
    [
      {
        id: "bot-game",
        pgn: matchPgn(lost),
        date: 1,
        match: { bot: m.bot, side: "Black", result: lost.end!.result },
      } as unknown as Study,
    ],
    STUDENT,
    book,
  );
  assert.equal(g.white, false);
  assert.equal(g.bot, m.bot);
  assert.deepEqual([g.base, g.plus, g.score], [180, 2, 0]);
  assert.deepEqual(
    thinks(g)
      .filter((t) => t.mine)
      .map((t) => t.spent),
    [21, 21],
  );
  assert.ok(flagged(g));
  assert.deepEqual(
    lows([g]).map((x) => [x.seconds, x.share, x.i, x.flagged]),
    [[0, 0, g.sans.length - 1, true]],
  );
});
test("the lowest clock is found where it was reached", () => {
  const g = game(
    knights,
    [180, 180, 100, 150, 14, 120, 40, 90, 41, 80, 39, 70].map(
      (s) => "0:0" + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"),
    ),
  );
  const [low] = lows([g]);
  assert.deepEqual([low.i, low.seconds, low.flagged], [4, 14, false]);
  near(low.share, 14 / 180);
  const list = lows(all);
  assert.equal(list.length, 30);
  assert.ok(list.every((x) => x.share >= 0 && x.share <= 1.05));
});
