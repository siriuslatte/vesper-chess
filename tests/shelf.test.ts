import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseGames } from "../src/game";
import { opening } from "../src/review";
import {
  describe,
  everything,
  grouped,
  narrowed,
  shelf,
  summary,
  type View,
} from "../src/shelf";
import { dayOf } from "../src/tactics";
import { season, STUDENT } from "./season";
const book = Array.from("abcde", (k) =>
  readFileSync(new URL("../assets/" + k + ".tsv", import.meta.url), "utf8"),
).join("\n");
const NOW = new Date(2026, 5, 15, 12).getTime(),
  cards = season(NOW).map((s) => describe(s, book, STUDENT)),
  see = (v: Partial<View>): View => ({ ...everything, ...v });

test("the band adds up the games that pass the filters", () => {
  const all = summary(cards, everything);
  assert.equal(all.games, 30);
  assert.equal(all.won + all.drawn + all.lost, 30);
  assert.equal(all.reviewed, 30);
  assert.equal(all.trend.length, 30);
  // The average is the mean of the student's own marks.
  const own = cards.map((c) => c.accuracy!(c.mine === "white"));
  assert.ok(
    Math.abs(all.accuracy! - own.reduce((s, x) => s + x) / own.length) < 1e-9,
  );
  const won = summary(cards, see({ outcome: "won" }));
  assert.deepEqual([won.games, won.drawn, won.lost], [all.won, 0, 0]);
  assert.equal(
    summary(cards, see({ side: "white" })).games +
      summary(cards, see({ side: "black" })).games,
    30,
  );
  // Nothing in the archive, so nothing to add up, and no average of nothing.
  const none = summary(cards, see({ tab: "archive" }));
  assert.deepEqual(
    [none.games, none.accuracy, none.openings],
    [0, undefined, []],
  );
});
test("the most played openings filter the list", () => {
  const { openings } = summary(cards, everything),
    counts = openings.map((o) => o.games);
  assert.equal(openings.length, 4);
  assert.deepEqual(
    counts,
    [...counts].sort((a, b) => b - a),
  );
  for (const o of openings) {
    const v = see({ opening: o.name }),
      list = shelf(cards, v);
    assert.equal(list.length, o.games);
    // All of its variations belong to it.
    assert.ok(list.every((c) => c.opening.startsWith(o.name)));
    assert.equal(narrowed(v), 1);
    const sum = summary(cards, v);
    assert.deepEqual([sum.games, sum.won], [o.games, o.won]);
    // The others stay to choose from.
    assert.deepEqual(
      sum.openings.map((x) => x.name),
      openings.map((x) => x.name),
    );
  }
  // An opening that is not among the most played shows up once it is chosen.
  const rare = cards.find((c) => !openings.some((o) => o.name === c.family))!;
  const sum = summary(cards, see({ opening: rare.family }));
  assert.equal(sum.openings.length, 4);
  assert.ok(sum.openings.some((o) => o.name === rare.family));
});
test("headings are days, months or years, whichever holds a few games", () => {
  const one = cards[0],
    at = (...dates: number[]) =>
      dates.map((date, i) => ({ ...one, s: { ...one.s, id: "x" + i, date } })),
    day = (y: number, m: number, d: number) => new Date(y, m, d, 12).getTime();
  const titles = (list: typeof cards, v = everything) =>
    grouped(shelf(list, v), v, NOW).map((g) => g.title + " " + g.games);
  const times = (n: number, date: number) => Array<number>(n).fill(date);
  assert.deepEqual(
    titles(at(...times(6, day(2026, 5, 14)), ...times(3, day(2026, 5, 2)))),
    ["June 14 6", "June 2 3"],
  );
  assert.deepEqual(
    titles(
      at(
        ...[1, 4, 9, 12, 20].map((d) => day(2026, 4, d)),
        ...[3, 5, 7, 30].map((d) => day(2025, 11, d)),
      ),
    ),
    ["May 5", "December 2025 4"],
  );
  // Ten games over three years, all in different months.
  assert.deepEqual(
    titles(at(...Array.from({ length: 10 }, (_, i) => day(2024, i * 3, 5)))),
    ["2026 2", "2025 4", "2024 4"],
  );
  // One game a year, and a list too short for headings.
  assert.deepEqual(
    titles(at(...Array.from({ length: 10 }, (_, i) => day(2010 + i, 1, 1)))),
    [" 0"],
  );
  assert.deepEqual(titles(cards.slice(0, 5)), [" 0"]);
  assert.deepEqual(titles([]), []);
  // The other way round in the oldest order, and none in the others.
  const old = titles(cards, see({ sort: "oldest" }));
  assert.deepEqual(old, titles(cards).reverse());
  assert.ok(old.length > 1);
  assert.deepEqual(titles(cards, see({ sort: "best" })), [" 0"]);
  // Nothing is lost between the headings.
  const all = grouped(shelf(cards, everything), everything, NOW);
  assert.equal(
    all.reduce((n, g) => n + g.cards.length, 0),
    30,
  );
  for (const g of all) {
    assert.equal(g.games, g.cards.length);
    assert.equal(
      new Set(g.cards.map((c) => dayOf(c.s.date).slice(0, 7))).size,
      1,
    );
  }
});
test("a card remembers its game, and finds the last position when asked", () => {
  const s = season(NOW)[0],
    first = describe(s, book, STUDENT);
  assert.equal(first.p, first.p);
  assert.ok(first.last);
  assert.equal(describe({ ...s, archived: true }, book, STUDENT).p, first.p);
  assert.equal(
    describe({ ...s, archived: true }, book, STUDENT).s.archived,
    true,
  );
});
test("a card follows the side the student says is theirs", () => {
  const { own, source, ...s } = season(NOW)[0];
  assert.equal(describe(s, book, "").mine, undefined);
  assert.equal(describe({ ...s, own: "White" }, book, "").mine, "white");
  const black = describe({ ...s, own: "Black" }, book, "");
  assert.equal(black.mine, "black");
  assert.ok(black.outcome);
});
test("the opening book is read once and gives the longest line", () => {
  const name = (pgn: string) => opening(parseGames(pgn)[0], book);
  assert.match(name("1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 *").name, /Italian Game/);
  assert.match(name("1. e4 c6 2. d4 d5 3. e5 *").name, /Advance/);
  assert.equal(name("1. e4 c6 2. d4 d5 3. e5 *").count, 5);
  // Another book takes the place of the one that was read before.
  const own = "eco\tname\tpgn\nZ00\tMine\t1. e4 e5";
  assert.match(opening(parseGames("1. e4 e5 *")[0], own).name, /Mine/);
});
