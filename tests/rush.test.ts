import test from "node:test";
import assert from "node:assert/strict";
import type { Puzzle } from "../src/online";
import {
  LIVES,
  Stock,
  begin,
  best,
  clock,
  comment,
  deal,
  elapsed,
  end,
  left,
  level,
  mark,
  missed,
  pace,
  past,
  peak,
  readRuns,
  remember,
  solved,
  wait,
  ways,
  type Past,
  type Run,
} from "../src/rush";
import {
  aside,
  dayOf,
  fresh,
  lastDays,
  lately,
  levels,
  read,
  record,
  repeated,
  today,
  waiting,
} from "../src/tactics";
const DAY = 86400000,
  NOW = 1_800_000_000_000;
// A real puzzle of the Lichess set. Only its name and rating change here.
const puzzle = (id: string, rating: number, rd = 78): Puzzle => ({
  id,
  fen: "7k/6bp/4K3/4P3/8/p4r2/8/B1R5 b - - 1 56",
  moves: ["f3b3", "c1c8", "g7f8", "c8f8"],
  rating,
  themes: ["endgame", "short"],
  rd,
});
/** A stand-in for the puzzle service, with a clock that is moved by hand. */
function service(answers = 25) {
  const asked: number[] = [],
    x = { asked, now: NOW, away: false, seen: new Set<string>(), n: 0 };
  const stock = new Stock(
    async (level) => {
      asked.push(level);
      if (x.away) throw Error("Offline");
      return Array.from({ length: answers }, (_, i) =>
        puzzle(
          "p" + x.n++,
          level - 60 + Math.round((120 * i) / Math.max(1, answers)),
        ),
      );
    },
    () => x.now,
  );
  return Object.assign(x, {
    stock,
    /** Everything the room does between two puzzles. */
    async pump(solved: number) {
      while ((await stock.fill(solved, x.seen)) !== undefined);
    },
    async take(solved: number) {
      const p = await stock.take(solved, x.seen);
      if (p) x.seen.add(p.id);
      return p;
    },
  });
}
test("puzzles of a rush get harder with every solved one", async () => {
  assert.equal(level(0), 500);
  assert.ok(level(10) > level(9));
  assert.equal(level(500), 3000);
  const s = service();
  await s.pump(0);
  // Three levels ahead, one request for each.
  assert.deepEqual(s.asked, [500, 620, 740]);
  const got: number[] = [];
  for (let n = 0; n < 40; n++) {
    const p = await s.take(n);
    assert.ok(p && Math.abs(p.rating - level(n)) <= 10, n + ": " + p?.rating);
    got.push(p.rating);
    await s.pump(n + 1);
  }
  assert.deepEqual(
    got,
    [...got].sort((a, b) => a - b),
  );
  assert.equal(s.seen.size, 40, "No puzzle comes twice");
  // One request for about three puzzles, and never the same level again.
  assert.ok(s.asked.length <= 17, String(s.asked.length));
  assert.equal(new Set(s.asked).size, s.asked.length);
  // The next run lives on what is left of this one.
  const before = s.asked.length;
  for (let n = 0; n < 30; n++) {
    assert.ok(await s.take(n));
    await s.pump(n + 1);
  }
  assert.equal(s.asked.length, before);
});
test("puzzles that were seen or that nobody is sure of are passed over", async () => {
  const s = service();
  s.seen.add("p12").add("p13");
  await s.pump(0);
  const first = await s.take(0);
  assert.ok(first && !["p12", "p13"].includes(first.id));
  const list = [puzzle("shaky", 500, 400), puzzle("sound", 530, 80)],
    stock = new Stock(async () => list);
  assert.equal((await stock.take(0, new Set()))?.id, "sound");
  // A puzzle that cannot be played is never dealt.
  const broken = new Stock(async () => [
    { ...puzzle("x", 500), moves: ["a1a8", "a8a1"] },
  ]);
  assert.equal(await broken.take(0, new Set()), undefined);
});
test("requests are shared, spaced out, and rest after a failure", async () => {
  const s = service();
  await Promise.all([s.stock.fill(0, s.seen), s.stock.fill(0, s.seen)]);
  assert.deepEqual(s.asked, [500]);
  // Without an answer the stock is not asked for again for a while.
  s.away = true;
  assert.equal(await s.stock.fill(0, s.seen), undefined);
  assert.equal(await s.stock.fill(0, s.seen), undefined);
  assert.deepEqual(s.asked, [500, 620]);
  s.now += 16000;
  s.away = false;
  await s.pump(0);
  assert.deepEqual(s.asked, [500, 620, 620, 740]);
  // A player who waits is the exception, and gets a quick no.
  s.away = true;
  s.asked.length = 0;
  assert.equal(await s.take(30), undefined);
  assert.deepEqual(s.asked, [1700, 1700]);
  s.away = false;
  assert.ok(Math.abs((await s.take(30))!.rating - level(30)) <= 10);
});
test("a service that has one puzzle at a time is not hammered", async () => {
  const s = service(1);
  await s.pump(0);
  assert.equal(s.asked.length, 3);
  await s.pump(0);
  assert.equal(s.asked.length, 3);
  // The nearest puzzle there is will do when the level has none.
  const far = new Stock(async () => [puzzle("far", 900)]);
  assert.equal((await far.take(0, new Set()))?.id, "far");
  // The big set is slow and one hard puzzle comes from elsewhere. It is not
  // how a run begins: the second request finds the set awake.
  let n = 0;
  const slow = new Stock(async (level) =>
    n++ ? [puzzle("right", level + 5)] : [puzzle("hard", 1044)],
  );
  assert.equal((await slow.take(0, new Set()))?.id, "right");
  assert.equal(n, 2);
  // Where there is nothing else, only the first puzzle waits for two answers.
  let asked = 0,
    clock = NOW;
  const only = new Stock(
      async () => [puzzle("h" + asked++, 1044)],
      () => clock,
    ),
    seen = new Set<string>();
  for (const total of [2, 3, 4, 5]) {
    const p = await only.take(0, seen);
    assert.ok(p);
    seen.add(p.id);
    assert.equal(asked, total);
  }
  clock += 61000;
  assert.ok(await only.take(0, seen));
  assert.equal(asked, 7);
  // But leftovers of an easy level do not serve a hard one.
  const easy = service();
  await easy.pump(0);
  easy.away = true;
  assert.equal(await easy.take(30), undefined);
});
test("the clock runs only while there is a puzzle, and three mistakes end a run", () => {
  assert.deepEqual(
    ways.map((w) => w.limit),
    [180000, 300000, 0],
  );
  let r: Run = begin("three");
  assert.equal(left(r, NOW), 180000);
  // Loading takes as long as it takes.
  r = deal(r, puzzle("a", 500), NOW + 5000);
  assert.equal(left(r, NOW + 5000), 180000);
  assert.equal(left(r, NOW + 15000), 170000);
  r = mark(r, true, undefined, NOW + 15000);
  r = wait(r, NOW + 15000);
  assert.equal(r.now, undefined);
  assert.equal(left(r, NOW + 90000), 170000);
  r = deal(r, puzzle("b", 540), NOW + 90000);
  assert.equal(left(r, NOW + 100000), 160000);
  // A puzzle dealt while the clock runs does not give any time back.
  r = deal(mark(r, false, "Kf7"), puzzle("c", 540), NOW + 100000);
  assert.equal(left(r, NOW + 110000), 150000);
  assert.equal(left(r, NOW + 900000), 0);
  assert.deepEqual([solved(r), missed(r), r.over], [1, 1, undefined]);
  const timed = end(r, "time", NOW + 260000);
  assert.equal(elapsed(timed, NOW + 999999), 180000);
  // The PC slept in the middle: the run took its three minutes, not an hour.
  assert.equal(elapsed(end(r, "time", NOW + 3600000)), 180000);
  assert.equal(pace(end(mark(r, true), "time", NOW + 3600000)), 60);
  assert.equal(mark(timed, true), timed, "Nothing counts after the end");
  r = deal(mark(r, false), puzzle("d", 540), NOW + 120000);
  r = mark(r, false, undefined, NOW + 130000);
  assert.equal(missed(r), LIVES);
  assert.equal(r.over, "lives");
  assert.equal(elapsed(r, NOW + 999999), 50000);
  assert.equal(peak(r), 500);
  assert.equal(pace(r), 12.5);
  assert.equal(left(begin("survival")), undefined);
  assert.equal(pace(begin("five")), undefined);
  assert.equal(peak(begin("five")), 0);
  assert.deepEqual(past(r, NOW), {
    way: "three",
    score: 1,
    missed: 3,
    peak: 500,
    date: NOW,
  });
});
test("personal bests are kept for each way to play", () => {
  const run = (way: Past["way"], score: number, date = NOW): Past => ({
    way,
    score,
    missed: 3,
    peak: 700,
    date,
  });
  let runs: Past[] = [];
  assert.equal(best(runs, "three"), undefined);
  runs = remember(runs, run("three", 14, 1));
  for (let i = 0; i < 30; i++)
    runs = remember(runs, run(i % 2 ? "three" : "five", i % 9, i + 2), 10);
  assert.equal(best(runs, "three"), 14);
  assert.equal(best(runs, "five"), 8);
  assert.equal(best(runs, "survival"), undefined);
  assert.ok(runs.length <= 13);
  assert.equal(runs.at(-1)!.date, 31);
  assert.deepEqual(readRuns(JSON.stringify(runs)), runs);
  assert.deepEqual(readRuns("{broken"), []);
  assert.deepEqual(readRuns("{}"), []);
  assert.deepEqual(
    readRuns(JSON.stringify([null, { way: "ten", score: 1 }, run("five", -1)])),
    [],
  );
});
test("the coach speaks to the score, and the clock reads like a clock", () => {
  assert.match(comment(12, 11), /New best/);
  assert.match(comment(11, 11), /matched/);
  assert.match(comment(9, 11), /close/);
  assert.match(comment(7, 11), /Solid/);
  assert.match(comment(2, 11), /Not your day/);
  assert.match(comment(5), /build on/);
  assert.doesNotMatch(comment(2), /best|build/i);
  assert.ok(comment(0));
  assert.deepEqual([180000, 179999, 65000, 10000, 9999, 400, 0].map(clock), [
    "3:00",
    "3:00",
    "1:05",
    "0:10",
    "9.9",
    "0.4",
    "0.0",
  ]);
});
test("a puzzle of a rush is never shown again, unless it was missed", () => {
  const k = record(fresh(), puzzle("a", 1200), true, NOW);
  let r = aside(k, puzzle("b", 500), undefined, NOW);
  assert.deepEqual(r, { ...k, seen: ["a", "b"] }, "It is only on the board");
  r = aside(r, puzzle("b", 500), false, NOW);
  assert.deepEqual(r.seen, ["a", "b"]);
  // The rating and everything behind it stays as it was.
  assert.deepEqual(
    [r.rating, r.played, r.themes, r.run],
    [k.rating, k.played, k.themes, k.run],
  );
  assert.equal(waiting(r, NOW).length, 0);
  assert.deepEqual(
    waiting(r, NOW + DAY + 1).map((p) => p.id),
    ["b"],
  );
  assert.equal(repeated(r, "b", true, NOW + DAY + 1).again.b.progress.box, 2);
  for (let i = 0; i < 200; i++)
    r = aside(r, puzzle("m" + i, 500), false, NOW + i);
  assert.equal(Object.keys(r.again).length, 150);
  assert.ok(r.again.m199 && !r.again.b);
});
test("every puzzle counts for its day, and only rated ones move the rating", () => {
  let k = record(fresh(), puzzle("a", 1200), true, NOW - DAY);
  const { rating } = k;
  // A rush: two solved and one missed.
  for (const [id, ok] of [
    ["b", true],
    ["c", true],
    ["d", false],
  ] as const) {
    k = aside(k, puzzle(id, 500), undefined, NOW);
    k = aside(k, puzzle(id, 500), ok, NOW);
  }
  assert.deepEqual(k.days[dayOf(NOW)], [rating, 2, 1]);
  assert.deepEqual(today(k, NOW), { solved: 2, missed: 1, change: 0 });
  // A repeat is a puzzle of the day as well.
  k = repeated(k, "d", true, NOW);
  assert.deepEqual(k.days[dayOf(NOW)], [rating, 3, 1]);
  k = record(k, puzzle("e", 1200), true, NOW);
  assert.deepEqual(today(k, NOW), {
    solved: 4,
    missed: 1,
    change: k.rating - rating,
  });
  assert.ok(k.rating > rating);
  assert.deepEqual(levels(k, 30, NOW), [rating]);
  assert.deepEqual(read(JSON.stringify(k)), k);
});
test("the panel knows the run, today's change and the last days", () => {
  let k = fresh();
  assert.equal(today(k, NOW), undefined);
  assert.deepEqual(levels(k, 30, NOW), []);
  // The first day is measured from where everybody starts.
  k = record(k, puzzle("a", 1200), true, NOW - 3 * DAY);
  assert.deepEqual(today(k, NOW - 3 * DAY), {
    solved: 1,
    missed: 0,
    change: 30,
  });
  assert.equal(today(k, NOW), undefined);
  const before = k.rating;
  k = record(k, puzzle("b", 1200), true, NOW);
  k = record(k, puzzle("c", 1200), true, NOW);
  assert.deepEqual([k.run, k.longest], [3, 3]);
  k = record(k, puzzle("d", 1200), false, NOW);
  assert.deepEqual([k.run, k.longest], [0, 3]);
  assert.deepEqual(today(k, NOW), {
    solved: 2,
    missed: 1,
    change: k.rating - before,
  });
  assert.deepEqual(levels(k, 30, NOW), [before]);
  const week = lately(k, 7, NOW);
  assert.deepEqual(
    week.map((d) => d.key),
    lastDays(7, NOW),
  );
  assert.equal(week.at(-1)!.key, dayOf(NOW));
  assert.deepEqual(
    week.map((d) => d.solved + d.missed),
    [0, 0, 0, 1, 0, 0, 3],
  );
  assert.deepEqual(read(JSON.stringify(k)), k);
  // A save from before runs were counted starts at zero.
  const { run, longest, ...old } = k;
  assert.deepEqual(
    [read(JSON.stringify(old)).run, read(JSON.stringify(old)).longest],
    [0, 0],
  );
});
