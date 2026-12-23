import test from "node:test";
import assert from "node:assert/strict";
import { unseen, waiting } from "../src/inbox";
import { empty, plan } from "../src/progress";
import type { Row } from "../src/review";
import { describe, everything, narrowed, shelf, speedOf } from "../src/shelf";
import type { Study } from "../src/store";
import { take } from "../src/sync";
const at = (cp: number) => ({
  pv: ["e2e4"],
  cp,
  depth: 20,
  tb: 0,
  nodes: 1,
});
const row = (i: number, loss = 0): Row => ({
  i,
  white: i % 2 === 0,
  engine: "sf",
  budget: 1,
  label: "Best",
  best: at(30),
  actual: at(30 - 400 * loss),
  loss,
  b: 0.52,
  a: 0.52 - loss,
  gap: 0,
  forced: false,
  uncertain: false,
  refined: true,
  phase: "Opening",
  tags: [],
  marks: [],
  info: { name: "", device: "", backend: "", network: "", id: "" },
});
let n = 0;
const game = (
  white: string,
  black: string,
  result: string,
  over: Partial<Study> = {},
  control = "180+2",
): Study => ({
  id: "g" + ++n,
  pgn: `[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n[TimeControl "${control}"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ${result}`,
  original: "",
  saved: [],
  attempts: [],
  date: 1000 * n,
  ...over,
});
// White gives away `loss` on every move, which shows in Black's next score.
const reviewed = (loss = 0): Pick<Study, "report"> => ({
  report: {
    rows: [0, 1, 2, 3, 4, 5].map((i) =>
      i % 2 ? { ...row(i), best: at(loss ? 400 : -30) } : row(i, loss),
    ),
    complete: true,
    model: "test",
    config: {} as never,
  },
});
const site = (id: string) => ({ site: "chess.com" as const, id });
test("games of the student wait for a review, and reviews wait to be seen", () => {
  const items = [
    game("Sam", "Foe", "1-0", { source: site("a") }),
    game("Foe", "Sam", "0-1", {
      source: site("b"),
      ...reviewed(),
      fresh: true,
    }),
    game("You", "Ember", "1-0", {
      match: { bot: "fox", side: "White", result: "1-0" },
    }),
    game("X", "Y", "1-0"),
    game("Sam", "Foe", "1-0", { source: site("c"), archived: true }),
    game("Morphy", "Duke", "1-0", { example: true }),
    game("Sam", "Foe", "1-0", {
      source: site("d"),
      ...reviewed(),
      fresh: true,
    }),
    game("Sam", "Foe", "1-0", {
      source: site("e"),
      ...reviewed(),
      fresh: true,
      archived: true,
    }),
  ];
  // Account and bot games only, the newest first. Pasted ones are opened by hand.
  assert.deepEqual(
    waiting(items).map((s) => s.id),
    [items[2].id, items[0].id],
  );
  assert.deepEqual(
    waiting(items, new Set([items[2].id])).map((s) => s.id),
    [items[0].id],
  );
  assert.deepEqual(
    unseen(items).map((s) => s.id),
    [items[6].id, items[1].id],
  );
});
test("the clock says how fast a game was", () => {
  assert.deepEqual(
    ["60", "120+1", "180", "300+3", "600", "900+10", "1/86400", "-", ""].map(
      speedOf,
    ),
    [
      "bullet",
      "bullet",
      "blitz",
      "blitz",
      "rapid",
      "rapid",
      "daily",
      undefined,
      undefined,
    ],
  );
});
test("the library filters by source, result, side, speed and state", () => {
  const items = [
    game("Sam", "Ann", "1-0", {
      source: site("1"),
      own: "White",
      ...reviewed(0.3),
    }),
    game(
      "Bo",
      "Sam",
      "1-0",
      { source: site("2"), own: "Black", ...reviewed() },
      "60",
    ),
    game(
      "Sam",
      "Cy",
      "1/2-1/2",
      { source: { site: "lichess", id: "3" }, own: "White" },
      "600",
    ),
    game("You", "Ember", "0-1", {
      match: { bot: "fox", side: "Black", result: "0-1" },
      ...reviewed(),
      fresh: true,
    }),
    game("Dee", "Eli", "0-1", {}, "1/86400"),
    game("Sam", "Old", "1-0", {
      source: site("6"),
      own: "White",
      archived: true,
    }),
  ];
  const cards = items.map((s) => describe(s, "", ""));
  assert.deepEqual(
    cards.map((c) => [c.from, c.mine, c.outcome, c.speed, c.state]),
    [
      ["chess.com", "white", "won", "blitz", "reviewed"],
      ["chess.com", "black", "lost", "bullet", "reviewed"],
      ["lichess", "white", "drawn", "rapid", "open"],
      ["bot", "black", "won", "blitz", "reviewed"],
      ["file", undefined, undefined, "daily", "open"],
      ["chess.com", "white", "won", "blitz", "open"],
    ],
  );
  assert.equal(cards[0].moves, 3);
  assert.ok(cards[0].accuracy!(true) < cards[1].accuracy!(true));
  // A pasted game belongs to the student once the name is known.
  assert.equal(describe(items[4], "", "eli").outcome, "won");
  const ids = (v: Partial<typeof everything>) =>
    shelf(cards, { ...everything, ...v }).map((c) => items.indexOf(c.s));
  assert.deepEqual(ids({}), [4, 3, 2, 1, 0]);
  assert.deepEqual(ids({ tab: "archive" }), [5]);
  assert.deepEqual(ids({ tab: "new" }), [3]);
  assert.deepEqual(ids({ sort: "oldest" }), [0, 1, 2, 3, 4]);
  assert.deepEqual(ids({ from: "chess.com" }), [1, 0]);
  assert.deepEqual(ids({ from: "bot" }), [3]);
  assert.deepEqual(ids({ from: "file" }), [4]);
  assert.deepEqual(ids({ outcome: "won" }), [3, 0]);
  assert.deepEqual(ids({ outcome: "lost" }), [1]);
  assert.deepEqual(ids({ outcome: "drawn" }), [2]);
  assert.deepEqual(ids({ side: "black" }), [3, 1]);
  assert.deepEqual(ids({ speed: "bullet" }), [1]);
  assert.deepEqual(ids({ speed: "daily" }), [4]);
  assert.deepEqual(ids({ state: "reviewed" }), [3, 1, 0]);
  assert.deepEqual(ids({ state: "open" }), [4, 2]);
  assert.deepEqual(ids({ text: "sam ann" }), [0]);
  assert.deepEqual(ids({ text: "EMBER" }), [3]);
  assert.deepEqual(ids({ side: "white", outcome: "won", speed: "blitz" }), [0]);
  // By the student's own accuracy. Games without a review go last.
  assert.deepEqual(ids({ sort: "worst" }), [0, 3, 1, 4, 2]);
  assert.deepEqual(ids({ sort: "best" }), [3, 1, 0, 4, 2]);
  assert.equal(narrowed(everything), 0);
  assert.equal(
    narrowed({ ...everything, text: " x ", side: "white", sort: "best" }),
    2,
  );
  // A new review of the same game is read again.
  const again = { ...items[2], ...reviewed() };
  assert.equal(describe(again, "", "").state, "reviewed");
});
test("ready reviews come first in the day's plan", () => {
  const base = { today: empty(), slips: 0, lines: 3, dueLines: 0 };
  const step = (x: Parameters<typeof plan>[0]) => plan(x).at(-1)!;
  assert.deepEqual(
    [step(base).title, step(base).go],
    ["Play a game and review it", { room: "bots" }],
  );
  const pending = step({ ...base, pending: "p" });
  assert.deepEqual(
    [pending.title, pending.cta, pending.go, pending.done],
    ["Review your latest game", "Review", { room: "review", id: "p" }, 0],
  );
  const one = step({ ...base, pending: "p", news: { count: 1, id: "n" } });
  assert.deepEqual(
    [one.title, one.go],
    ["Look at your new review", { room: "review", id: "n" }],
  );
  const many = step({
    ...base,
    today: { ...empty(), reviews: 2 },
    news: { count: 4, id: "n" },
  });
  assert.deepEqual(
    [many.title, many.done, many.goal],
    ["Look at your 4 new reviews", 1, 1],
  );
});
test("a deleted game of an account stays out", () => {
  const account = {
    site: "chess.com" as const,
    name: "Sam",
    speeds: ["blitz" as const],
  };
  const fetched = ["x", "y"].map((id, i) => ({
    id,
    pgn: game("Sam", "Foe", "1-0").pgn,
    white: "Sam",
    black: "Foe",
    when: 5000 + i,
    speed: "blitz" as const,
  }));
  const dropped = new Set(["chess.com:x", "lichess:y"]);
  assert.deepEqual(
    take([], account, fetched, 1, dropped).added.map((s) => s.source!.id),
    ["y"],
  );
  assert.equal(take([], account, fetched, 1).added.length, 2);
});
