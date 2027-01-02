import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mine, type Mine } from "../src/games";
import { slips } from "../src/mistakes";
import { empty, type Log } from "../src/progress";
import type { Row } from "../src/review";
import type { Study } from "../src/store";
import { dayOf, fresh, type Kept } from "../src/tactics";
import {
  beginning,
  bestOf,
  dearest,
  focus,
  lately,
  puzzled,
  recap,
  spanOf,
  weekOf,
} from "../src/week";
import { season, STUDENT } from "./season";
const book = Array.from("abcde", (k) =>
  readFileSync("assets/" + k + ".tsv", "utf8").trim(),
).join("\n");
// A Wednesday evening.
const NOW = new Date(2026, 6, 15, 18).getTime(),
  items = season(NOW),
  games = mine(items, STUDENT, book);
/** Runs something as if the PC stood somewhere else. */
function at(zone: string, run: () => void) {
  const home = process.env.TZ;
  process.env.TZ = zone;
  try {
    assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, zone);
    run();
  } finally {
    if (home === undefined) delete process.env.TZ;
    else process.env.TZ = home;
  }
}
const row = (x: Partial<Row>) =>
  ({
    i: 0,
    white: true,
    label: "Best",
    loss: 0,
    b: 0.5,
    forced: false,
    uncertain: false,
    tags: [],
    best: { pv: ["e2e4"] },
    actual: { pv: ["d2d4"] },
    ...x,
  }) as unknown as Row;
const game = (x: Partial<Mine> & { date: number }): Mine =>
  ({
    s: { id: String(x.date), date: x.date },
    id: String(x.date),
    white: true,
    foe: "Birch",
    rows: [],
    ucis: Array(80).fill("d2d4"),
    ...x,
  }) as unknown as Mine;
const blank = { games: [], items: [], log: {}, kept: fresh() };
test("a week runs from Monday to Sunday", () => {
  const w = weekOf(NOW);
  assert.deepEqual(w.days, [
    "2026-07-13",
    "2026-07-14",
    "2026-07-15",
    "2026-07-16",
    "2026-07-17",
    "2026-07-18",
    "2026-07-19",
  ]);
  assert.equal(w.from, new Date(2026, 6, 13).getTime());
  assert.equal(w.to, new Date(2026, 6, 20).getTime());
  // The last moment of a Sunday, and the first of the Monday after it.
  assert.deepEqual(weekOf(w.to - 1).days, w.days);
  assert.equal(weekOf(w.to).days[0], "2026-07-20");
  assert.deepEqual(weekOf(w.from).days, w.days);
  assert.equal(weekOf(w.from - 1).days[6], "2026-07-12");
  assert.equal(weekOf(NOW, -2).days[0], "2026-06-29");
});
test("weeks fit together over the turn of the year and clock changes", () => {
  // Clocks change at night, at midnight itself in some places, and on the
  // other half of the year in the south.
  for (const zone of [
    "UTC",
    "America/New_York",
    "Europe/Berlin",
    "America/Sao_Paulo",
    "America/Havana",
    "Australia/Lord_Howe",
    "Pacific/Auckland",
    "Asia/Beirut",
  ])
    at(zone, () => {
      const first = weekOf(new Date(2017, 11, 28, 12).getTime());
      for (let i = 0; i < 160; i++) {
        const w = weekOf(first.from, i),
          next = weekOf(first.from, i + 1);
        assert.equal(w.to, next.from, zone);
        assert.equal(new Date(w.days[0] + "T12:00").getDay(), 1);
        assert.equal(new Set(w.days).size, 7, zone + " " + w.days);
        assert.deepEqual(weekOf(w.from).days, w.days, zone + " " + w.days);
        assert.deepEqual(weekOf(w.to - 1).days, w.days, zone + " " + w.days);
        // Every hour of the week falls on one of its days.
        for (let t = w.from; t < w.to; t += 3600000)
          assert.ok(w.days.includes(dayOf(t)), zone + " " + new Date(t));
        assert.ok(!w.days.includes(dayOf(w.from - 1)));
        assert.ok(!w.days.includes(dayOf(w.to)));
      }
    });
});
test("a game near midnight belongs to the day it was played on", () => {
  for (const zone of ["America/New_York", "Asia/Tokyo", "America/Sao_Paulo"])
    at(zone, () => {
      // The clocks change in this week in two of the three places.
      const w = weekOf(new Date(2018, 10, 4, 12).getTime()),
        times = [
          new Date(2018, 9, 28, 23, 59, 59).getTime(),
          new Date(2018, 9, 29, 0, 0, 0).getTime(),
          new Date(2018, 10, 3, 23, 59).getTime(),
          new Date(2018, 10, 4, 1, 30).getTime(),
          new Date(2018, 10, 4, 23, 59, 59).getTime(),
          new Date(2018, 10, 5, 0, 0, 0).getTime(),
        ],
        x = recap({ ...blank, games: times.map((date) => game({ date })) }, w);
      assert.deepEqual(
        x.days.map((d) => d.games.length),
        [1, 0, 0, 0, 0, 1, 2],
        zone,
      );
      assert.equal(x.sum.games, 4);
    });
});
test("the name of a week", () => {
  const named = (y: number, m: number, d: number) =>
    spanOf(weekOf(new Date(y, m, d, 12).getTime()), NOW);
  assert.equal(named(2026, 6, 15), "July 13 – 19");
  assert.equal(named(2026, 6, 1), "June 29 – July 5");
  assert.equal(named(2026, 0, 1), "December 29, 2025 – January 4, 2026");
  assert.equal(named(2025, 9, 1), "September 29 – October 5, 2025");
  assert.equal(named(2025, 9, 15), "October 13 – 19, 2025");
  assert.equal(
    spanOf(weekOf(new Date(2026, 11, 31).getTime()), NOW),
    "December 28, 2026 – January 3, 2027",
  );
});
test("a week with games and training", () => {
  const w = weekOf(NOW, -1),
    log: Log = {
      [w.days[0]]: { ...empty(), puzzles: 12, endgames: 1 },
      [w.days[5]]: { ...empty(), fixes: 4, drills: 2 },
      [weekOf(NOW).days[0]]: { ...empty(), puzzles: 40 },
    },
    kept: Kept = { ...fresh(), days: { [w.days[0]]: [1240, 9, 3] } },
    x = recap({ games, items, log, kept }, w, NOW),
    there = games.filter((g) => g.date >= w.from && g.date < w.to);
  assert.ok(there.length >= 3);
  assert.deepEqual(x.games, there);
  assert.equal(x.sum.games, there.length);
  assert.deepEqual(
    x.days.flatMap((d) => d.games),
    there,
  );
  assert.deepEqual(
    [x.total.puzzles, x.total.endgames, x.total.fixes, x.total.drills],
    [12, 1, 4, 2],
  );
  assert.deepEqual([x.days[0].solved, x.days[0].failed], [9, 3]);
  // A day counts as trained for a game as well as for an exercise.
  assert.equal(
    x.trained,
    new Set([w.days[0], w.days[5], ...there.map((g) => dayOf(g.date))]).size,
  );
  assert.ok(x.days.every((d) => d.when === "past"));
  assert.equal(x.open, undefined);
  // This week is under way: Monday and Tuesday are over.
  assert.deepEqual(
    recap(blank, weekOf(NOW), NOW).days.map((d) => d.when),
    ["past", "past", "today", "ahead", "ahead", "ahead", "ahead"],
  );
});
test("a week without anything", () => {
  const x = recap(blank, weekOf(NOW), NOW);
  assert.equal(x.sum.games + x.trained, 0);
  assert.deepEqual(
    [x.best, x.worst, x.open, x.puzzles.rating, x.puzzles.was],
    [undefined, undefined, undefined, undefined, undefined],
  );
  assert.equal(x.puzzles.ever, false);
  assert.equal(beginning([], {}, fresh()), undefined);
  // The page asks for a game itself, so the advice is something else.
  assert.deepEqual(focus({ ...blank, me: "" }, weekOf(NOW)).go, {
    room: "puzzles",
    theme: "mateIn1",
  });
});
test("the button of a week opens as many positions as it says", () => {
  const x = { games, items, kept: fresh(), me: STUDENT };
  let named = 0;
  for (let back = 0; back > -9; back--) {
    const { cta, go } = focus(x, weekOf(NOW, back)),
      said = cta.match(/\d+/);
    if (!said || !("mode" in go) || go.mode !== "mistakes") continue;
    named++;
    assert.equal(go.only!.length, +said[0], cta);
  }
  assert.ok(named);
});
test("the first day there is something of", () => {
  const first = beginning(games, {}, fresh())!;
  assert.equal(dayOf(first), dayOf(games[0].date));
  const log = { "2025-12-31": empty() },
    kept = { ...fresh(), days: { "2025-12-30": [1200, 1, 0] } } as Kept;
  assert.equal(dayOf(beginning(games, log, kept)!), "2025-12-30");
});
test("the best game is long enough and was not lost", () => {
  const moves = (n: number) =>
      Array.from({ length: n }, (_, i) => row({ i: 2 * i })),
    short = game({ date: 1, accuracy: 99, score: 1, rows: moves(5) }),
    lost = game({ date: 2, accuracy: 95, score: 0, rows: moves(30) }),
    drawn = game({ date: 3, accuracy: 80, score: 0.5, rows: moves(30) }),
    won = game({ date: 4, accuracy: 70, score: 1, rows: moves(30) }),
    unseen = game({ date: 5, score: 1 });
  assert.equal(bestOf([short, lost, drawn, won, unseen]), drawn);
  assert.equal(bestOf([short, lost]), lost);
  assert.equal(bestOf([short, unseen]), undefined);
  // Moves from the book or without a choice do not make a game long.
  const book = moves(30).map((r, i) => ({
    ...r,
    ...(i % 2 ? { label: "Book" } : { forced: true }),
  }));
  assert.equal(
    bestOf([game({ date: 6, accuracy: 100, rows: book })]),
    undefined,
  );
});
test("the most expensive move is a clear mistake of the student", () => {
  const a = game({
      date: 1,
      rows: [
        row({ i: 0, label: "Mistake", loss: 0.12 }),
        row({ i: 1, label: "Blunder", loss: 0.9, white: false }),
        row({ i: 2, label: "Blunder", loss: 0.4 }),
        row({ i: 4, label: "Blunder", loss: 0.8, uncertain: true }),
        row({ i: 6, label: "Blunder", loss: 0.7, forced: true }),
      ],
    }),
    b = game({ date: 2, rows: [row({ i: 3, label: "Miss", loss: 0.3 })] });
  assert.equal(dearest([a, b])!.row.i, 2);
  assert.equal(dearest([a, b])!.g, a);
  assert.equal(dearest([b])!.g, b);
  assert.equal(dearest([game({ date: 3, rows: [row({})] })]), undefined);
  assert.equal(dearest([]), undefined);
  // Without the move or a better one there is nothing to draw.
  const worst = { label: "Blunder", loss: 0.9 } as const,
    pv = { pv: [] } as unknown as Row["best"];
  assert.equal(
    dearest([game({ date: 4, rows: [row({ ...worst, best: pv })] })]),
    undefined,
  );
  assert.equal(
    dearest([game({ date: 5, ucis: [], rows: [row(worst)] })]),
    undefined,
  );
});
test("the puzzle rating moves from the week before", () => {
  const w = weekOf(NOW),
    kept: Kept = {
      ...fresh(),
      days: {
        "2026-06-30": [1300, 5, 5],
        "2026-07-10": [1250, 6, 2],
        [w.days[0]]: [1262, 7, 3],
        [w.days[2]]: [1291, 9, 1],
        "2026-07-20": [1400, 1, 0],
      },
    };
  assert.deepEqual(puzzled(kept, w), {
    solved: 16,
    failed: 4,
    rating: 1291,
    was: 1250,
    line: [1250, 1262, 1291],
    ever: true,
  });
  // A week without puzzles keeps the rating and moves nothing.
  const quiet = puzzled(kept, weekOf(NOW, -1 - 1));
  assert.deepEqual(
    [quiet.solved, quiet.rating, quiet.was],
    [5, 1300, undefined],
  );
  const later = puzzled(kept, weekOf(NOW, 3));
  assert.deepEqual(
    [later.solved, later.rating, later.was],
    [0, 1400, undefined],
  );
  // Nothing is known of the rating before the first puzzle.
  assert.equal(puzzled(kept, weekOf(NOW, -8)).rating, undefined);
  assert.equal(puzzled(kept, weekOf(NOW, -8)).ever, true);
});
test("the last weeks side by side", () => {
  const list = lately(games, weekOf(NOW));
  assert.equal(list.length, 6);
  assert.deepEqual(
    list.map((x) => x.away),
    [-5, -4, -3, -2, -1, 0],
  );
  assert.equal(list[5].week.days[0], "2026-07-13");
  assert.equal(
    list[4].sum.games,
    recap({ ...blank, games }, weekOf(NOW, -1)).sum.games,
  );
  for (const x of list)
    assert.equal(x.sum.accuracy === undefined, x.sum.reviewed < 3);
});
test("one thing to work on, from the week itself when it can say", () => {
  const w = weekOf(NOW, -1),
    x = { games, items, kept: fresh(), me: STUDENT },
    week = games.filter((g) => g.date >= w.from && g.date < w.to);
  assert.ok(focus(x, w).title);
  // Three games without a weak phase and with plain mistakes: these are the
  // ones to practice, and no others.
  const ids = slips(
      week.map((g) => g.s),
      STUDENT,
    ).map((s) => s.id),
    even = (g: Mine): Mine => ({
      ...g,
      rows: g.rows.map((r) => ({ ...r, phase: "Middlegame", tags: [] })),
      rating: undefined,
    }),
    tip = focus({ ...x, games: week.map(even) }, w);
  assert.ok(ids.length > 0);
  assert.deepEqual(tip.go, { room: "puzzles", mode: "mistakes", only: ids });
  // The page asks for a review of the week's own games. When only older ones
  // are waiting, the newest of them is where to start.
  const unseen = games.map((g) => ({ ...g, rows: [], accuracy: undefined })),
    older = unseen.filter((g) => g.date < w.from);
  assert.deepEqual(focus({ ...x, games: unseen }, w).go, {
    room: "puzzles",
    theme: "mateIn1",
  });
  assert.deepEqual(focus({ ...x, games: older }, w).go, {
    room: "review",
    id: older.at(-1)!.id,
  });
  // Two clean games are too few to say that there is no weak spot.
  const clean = (n: number) =>
    focus({ ...x, items: [], games: week.slice(0, n).map(even) }, w).go;
  assert.deepEqual(clean(2), { room: "puzzles", theme: "mateIn1" });
  // A theme that goes wrong is known without any game.
  const kept = { ...fresh(), themes: { fork: [2, 8] } } as Kept;
  assert.deepEqual(focus({ ...x, games: unseen, kept }, w).go, {
    room: "puzzles",
    theme: "fork",
  });
  // Games after the week do not speak for it.
  const early = weekOf(games[0].date);
  assert.deepEqual(
    focus({ ...x, items: [] as Study[], games: games.slice(1) }, early).go,
    { room: "puzzles", theme: "mateIn1" },
  );
});
