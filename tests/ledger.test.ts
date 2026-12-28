import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { duel, turns, WON } from "../src/duel";
import { mine, type Mine } from "../src/games";
import { drift, judged, ledger, sliced, study } from "../src/ledger";
import { costly } from "../src/mistakes";
import { inWords, late, LEAST, moment, rhythm, weigh } from "../src/rhythm";
import { sum } from "../src/trends";
import { kinds } from "../src/weakness";
import { season, STUDENT } from "./season";
const book = Array.from("abcde", (k) =>
    readFileSync("assets/" + k + ".tsv", "utf8").trim(),
  ).join("\n"),
  NOW = new Date(2026, 6, 15, 18).getTime(),
  games = mine(season(NOW), STUDENT, book);
test("every costly move is in the ledger once", () => {
  const all = ledger(games)!;
  const own = judged(games).flatMap((g) =>
    g.rows.filter((r) => r.white === g.white && costly(r)),
  ).length;
  assert.equal(
    all.lines.reduce((s, l) => s + l.cases.length, all.rest.count),
    own,
  );
  assert.equal(all.lines.length + all.never.length, Object.keys(kinds).length);
  for (const l of all.lines) {
    assert.equal(l.counts.length, all.games.length);
    // The latest case comes first.
    const at = l.cases.map((c) => games.find((g) => g.id === c.game)!.date);
    assert.deepEqual(
      at,
      [...at].sort((a, b) => b - a),
    );
  }
  assert.equal(ledger(games.slice(0, 2)), undefined);
});
test("a long library is read in several goes", () => {
  const fresh = mine(
    season(NOW).map((s) => ({ ...s, id: "other-" + s.id })),
    STUDENT,
    book,
  );
  let goes = 1;
  while (!study(fresh, 0)) goes++;
  assert.ok(goes > 5 && goes <= 31, goes + " goes");
  assert.ok(study(fresh, 0));
});
test("slices hold as many games each, and a trend is more than chance", () => {
  assert.deepEqual(sliced([1, 1, 0, 0, 2, 2]), [1, 0, 2]);
  assert.deepEqual(sliced([3]), [3]);
  assert.equal(sliced(Array(100).fill(1)).length, 12);
  const counts = (was: number, now: number) => [
    ...Array(10).fill(was / 10),
    ...Array(10).fill(now / 10),
  ];
  assert.equal(drift(counts(20, 4)), "better");
  assert.equal(drift(counts(4, 20)), "worse");
  assert.equal(drift(counts(10, 5)), undefined);
  assert.equal(drift(counts(0, 0)), undefined);
  // Whole counts, as they come: four to none happens by chance.
  const rare = (n: number) => [
    ...Array(10).fill(0),
    ...Array.from({ length: 10 }, (_, i) => +(i < n)),
  ];
  assert.equal(drift(rare(4)), undefined);
  assert.equal(drift(rare(7)), "worse");
  assert.equal(drift([9, 9, 0, 0]), undefined);
});
test("both sides are measured in the same games", () => {
  const d = duel(games)!;
  assert.equal(d.games, 30);
  assert.ok(Math.abs(d.accuracy.me - sum(games).accuracy!) < 1e-9);
  assert.deepEqual(
    d.phases.map((p) => p.name),
    ["Opening", "Middlegame", "Endgame"],
  );
  // Turned around, the numbers change places.
  const foes = duel(
    games.map((g) => ({ ...g, white: !g.white }) as unknown as Mine),
  )!;
  assert.ok(Math.abs(foes.accuracy.me - d.accuracy.foe) < 1e-9);
  assert.equal(foes.phases[1].me, d.phases[1].foe);
  assert.deepEqual(
    foes.labels.map((l) => l.me),
    d.labels.map((l) => l.foe),
  );
  assert.ok(d.spent!.me > 0 && d.left!.me > 0 && d.left!.me <= 1);
  // The clock of a bot is no measure.
  const bots = duel(
    games.map((g) => Object.assign(Object.create(g), { bot: "otter" })),
  )!;
  assert.deepEqual([bots.spent, bots.left], [undefined, undefined]);
  assert.equal(duel(games.slice(0, 2)), undefined);
});
const turned = (score: number | undefined, ...chances: number[]) =>
  ({
    id: "g",
    white: true,
    score,
    rows: chances.flatMap((b, n) => [
      { i: 2 * n, white: true, b },
      { i: 2 * n + 1, white: false, b: 1 - b },
    ]),
  }) as unknown as Mine;
test("won and lost positions are told by the student's own turns", () => {
  const of = (g: Mine) => {
    const { won, lost } = turns([g]);
    return [won, lost].map((l) => l.map((x) => [x.i, x.good]));
  };
  // Won from move two on, and won.
  assert.deepEqual(of(turned(1, 0.5, WON, 0.95)), [[[2, true]], []]);
  // The win got away after its last turn.
  assert.deepEqual(of(turned(0.5, 0.9, 0.9, 0.5)), [[[2, false]], []]);
  // Lost and saved, shown at its worst.
  assert.deepEqual(of(turned(0.5, 0.1, 0.02, 0.6)), [[], [[2, true]]]);
  assert.deepEqual(of(turned(0, 0.5, 0.1)), [[], [[2, false]]]);
  assert.deepEqual(of(turned(1, 0.5, 0.7)), [[], []]);
  assert.deepEqual(of(turned(undefined, 0.99)), [[], []]);
  const { won, lost } = turns(games);
  assert.ok(won.some((x) => x.good) && won.some((x) => !x.good));
  assert.ok(lost.some((x) => !x.good));
  for (const x of [...won, ...lost])
    assert.equal(x.g.rows[x.i].white, x.g.white);
});
const MIN = 60000,
  day = (n: number, hour: number, minute = 0) =>
    new Date(2026, 4, 1 + n, hour, minute).getTime();
const played = (end: number, score: number, accuracy: number, more = {}) =>
  ({
    s: { source: { site: "lichess", id: "x" } },
    id: String(end),
    date: end,
    white: true,
    speed: "blitz",
    clocks: [],
    sans: [],
    rows: [],
    score,
    accuracy,
    ...more,
  }) as unknown as Mine;
test("only a real time of play counts", () => {
  const end = day(0, 20),
    pasted = { s: {} };
  assert.deepEqual(moment(played(end, 1, 80), NOW), { start: end, end });
  assert.equal(moment(played(end, 1, 80, pasted), NOW), undefined);
  assert.equal(moment(played(end, 1, 80, { speed: "daily" }), NOW), undefined);
  assert.equal(moment(played(0, 1, 80), NOW), undefined);
  // The clocks say how long it took: 100 and 80 seconds of three minutes each.
  const timed = { base: 180, plus: 0, sans: ["e4", "e5"], clocks: [80, 100] };
  assert.deepEqual(moment(played(end, 1, 80, timed), NOW), {
    start: end - 180000,
    end,
  });
  // A file that names its second is as good as an account.
  assert.deepEqual(
    moment(played(NOW, 1, 80, { ...pasted, ...timed, began: end }), NOW),
    { start: end, end: end + 180000 },
  );
  assert.ok(late(day(0, 22)) && late(day(0, 3, 59)));
  assert.ok(!late(day(0, 21, 59)) && !late(day(0, 4)));
  // The tags of a real file.
  const [s] = season(NOW),
    pgn = s.pgn.replace(
      "[White ",
      '[UTCDate "2026.01.02"]\n[UTCTime "21:05:09"]\n[White ',
    );
  assert.equal(
    mine([{ ...s, id: "utc", pgn }], STUDENT, book)[0].began,
    Date.UTC(2026, 0, 2, 21, 5, 9),
  );
});
/** Evenings of two games: one that sets the mood and the one after it. */
const evenings = (n: number, after: (lost: boolean, i: number) => number) =>
  Array.from({ length: n }, (_, i) => {
    const lost = i % 2 === 0;
    return [
      played(day(i, 18), +!lost, 75),
      played(day(i, 18, 20), 1, after(lost, i)),
    ];
  }).flat();
test("a loss shows in the next game, or nothing is said", () => {
  const noise = (i: number) => ((i * 7) % 5) - 2;
  const worse = rhythm(
    evenings(20, (lost, i) => (lost ? 70 : 80) + noise(i)),
    NOW,
  ).loss!;
  assert.deepEqual([worse.way, worse.games], ["down", [10, 10]]);
  assert.match(inWords("loss", worse), /^Right after a loss .* 10 points less/);
  const same = rhythm(
    evenings(20, (_, i) => 75 + noise(i)),
    NOW,
  ).loss!;
  assert.equal(same.way, undefined);
  assert.match(inWords("loss", same), /no clear difference/);
  // Seven on a side are too few, and so are games of different evenings.
  assert.equal(
    rhythm(
      evenings(2 * LEAST - 2, () => 75),
      NOW,
    ).loss,
    undefined,
  );
  assert.equal(
    rhythm(
      Array.from({ length: 40 }, (_, i) => played(day(i, 18), i % 2, 75)),
      NOW,
    ).loss,
    undefined,
  );
});
test("late games are held against others of the same kind", () => {
  // Blitz only at night and rapid only by day would compare the clocks.
  const mixed = Array.from({ length: 40 }, (_, i) =>
    played(day(i, i % 2 ? 23 : 15), 1, i % 2 ? 60 : 85, {
      speed: i % 2 ? "blitz" : "rapid",
    }),
  );
  assert.equal(rhythm(mixed, NOW).late, undefined);
  const nights = Array.from({ length: 40 }, (_, i) =>
      played(day(i, i % 4 ? 15 : 23), 1, (i % 4 ? 80 : 72) + (i % 3)),
    ),
    found = rhythm(nights, NOW).late!;
  assert.deepEqual([found.way, found.games], ["down", [10, 30]]);
  assert.match(inWords("late", found), /8 points less accurately/);
  // Two groups that overlap this much prove nothing.
  assert.equal(weigh([60, 90, 70, 80], [65, 95, 75, 85]).way, undefined);
});
