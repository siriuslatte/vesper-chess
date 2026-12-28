import assert from "node:assert/strict";
import test from "node:test";
import { after, echoFor, levelOf, rated, standing } from "../src/ladder";
import { rivals } from "../src/rivals";
import type { Study } from "../src/store";

type Played = NonNullable<Study["match"]>;
let day = 0;
const game = (bot: string, score: number, more: Partial<Played> = {}) => {
  const side = more.side ?? "White";
  return {
    id: "g" + ++day,
    pgn: "",
    original: "",
    saved: [],
    attempts: [],
    date: day,
    match: {
      bot,
      side,
      result:
        score === 0.5
          ? "1/2-1/2"
          : score === +(side === "White")
            ? "1-0"
            : "0-1",
      ...more,
    },
  } as Study;
};
const many = (n: number, bot: string, score: (i: number) => number) =>
  Array.from({ length: n }, (_, i) => game(bot, score(i)));

test("a result moves the rating as far as little is known", () => {
  // Beating an opponent moves the rating up, more so while little is known.
  const sure = after({ rating: 1500, doubt: 60 }, 1500, 1),
    unsure = after({ rating: 1500, doubt: 350 }, 1500, 1);
  assert.ok(sure.rating > 1500 && unsure.rating - 1500 > sure.rating - 1500);
  assert.ok(unsure.doubt < 350);
  // A win over somebody far weaker says next to nothing.
  assert.ok(after({ rating: 2000, doubt: 80 }, 450, 1).rating - 2000 < 1);
});
test("nothing is shown before three games, and ten make it firm", () => {
  assert.equal(standing([]), undefined);
  assert.equal(standing(many(2, "cat", () => 1)), undefined);
  assert.equal(standing(many(3, "cat", (i) => i % 2))!.provisional, true);
  const firm = standing(many(12, "cat", (i) => i % 2))!;
  assert.equal(firm.provisional, false);
  assert.equal(firm.games, 12);
});
test("somebody who scores half against an opponent is about as strong", () => {
  for (const b of rivals) {
    const { rating } = standing(many(40, b.id, (i) => i % 2))!;
    assert.ok(Math.abs(rating - b.elo) < 90, b.name + " " + rating);
  }
  const strong = standing(many(20, "fox", (i) => +(i % 4 > 0)))!.rating,
    weak = standing(many(20, "fox", (i) => +(i % 4 === 0)))!.rating;
  assert.ok(strong > 1580 && weak < 1420, weak + " " + strong);
});
test("help, take-backs and positions from elsewhere do not count", () => {
  const plain = game("cat", 1);
  assert.ok(rated(plain));
  assert.ok(!rated(game("cat", 1, { coach: true })));
  assert.ok(!rated(game("cat", 1, { backs: 1 })));
  assert.ok(!rated(game("cat", 1, { from: 0 })));
  assert.ok(!rated({ ...plain, match: undefined }));
  const real = many(6, "cat", (i) => i % 2);
  assert.deepEqual(
    standing([
      ...real,
      game("wolf", 1, { coach: true }),
      game("wolf", 1, { backs: 2 }),
      // Nobody knows this one any more.
      game("badger", 1),
    ]),
    standing(real),
  );
});
test("the side and the order of the list make no difference", () => {
  const list = [
    game("cat", 1),
    game("bear", 0, { side: "Black" }),
    game("cat", 0.5, { side: "Black" }),
    game("mirror:1210", 1),
  ];
  assert.deepEqual(standing(list), standing([...list].reverse()));
});
test("Echo starts from the usual rating and then follows the games", () => {
  assert.equal(levelOf([], 1400), 1400);
  assert.equal(levelOf([]), 1000);
  const lost = many(5, "bear", () => 0),
    half = levelOf(lost, 1800),
    own = standing(lost)!.rating;
  assert.ok(half > own && half < 1800);
  assert.equal(
    levelOf(
      many(10, "bear", (i) => i % 2),
      2400,
    ),
    standing(many(10, "bear", (i) => i % 2))!.rating,
  );
  assert.equal(echoFor([], 1234).id, "mirror:1230");
});
