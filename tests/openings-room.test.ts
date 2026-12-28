import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { answer, detours, pick, sensible, weighted } from "../src/detour";
import { mine } from "../src/games";
import { legal, makeFen } from "../src/game";
import { lines, played } from "../src/my-openings";
import {
  catalog,
  drillOf,
  named,
  walk,
  type Replies,
  type Saved,
} from "../src/training";
import { season, STUDENT } from "./season";
const replies = JSON.parse(
  readFileSync("assets/replies.json", "utf8"),
) as Replies;
const book = ["a", "b", "c", "d", "e"]
    .map((k) => readFileSync("assets/" + k + ".tsv", "utf8"))
    .join("\n"),
  all = catalog(book);
const italian = walk("e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6".split(" "));
test("surprises are common moves at the opponent's turns, never the line's", () => {
  for (const side of ["white", "black"] as const) {
    const list = detours(replies, italian, side);
    assert.ok(list.length > 3);
    for (const d of list) {
      assert.equal(d.ply % 2, side === "white" ? 1 : 0);
      assert.ok(d.ply >= 2);
      assert.ok(d.share >= 0.05 && d.share < 1);
      assert.notEqual(d.san, italian.sans[d.ply]);
      assert.ok(legal(italian.history[d.ply]).includes(d.uci));
    }
  }
  assert.deepEqual(detours(replies, walk(["d4"]), "white"), []);
});
test("master games stand in where the collection knows nothing", () => {
  const nodes = {
    3: {
      white: 0,
      draws: 0,
      black: 0,
      total: 400,
      moves: [
        { uci: "b8c6", san: "Nc6", games: 300 },
        { uci: "g8f6", san: "Nf6", games: 90 },
        { uci: "h7h6", san: "h6", games: 10 },
      ],
    },
  } as never;
  assert.deepEqual(
    detours({}, { ...italian, nodes }, "white").map((d) => [d.ply, d.san]),
    [[3, "Nf6"]],
  );
});
test("the next surprise is a new one, and common ones come more often", () => {
  const list = detours(replies, italian, "white");
  let had: typeof list = [];
  for (let i = 0; i < list.length; i++) {
    const d = pick(list, had, () => 0.5)!;
    assert.ok(!had.includes(d));
    had = [...had, d];
  }
  assert.ok(pick(list, had));
  assert.equal(pick([]), undefined);
  const two = [{ share: 0.8 }, { share: 0.2 }];
  assert.equal(
    weighted(two, () => 0.79),
    two[0],
  );
  assert.equal(
    weighted(two, () => 0.81),
    two[1],
  );
});
test("a popular answer that scores is sensible, others go to the engine", () => {
  const p = walk(["e4", "e5", "Nf3", "d6"]).history.at(-1)!;
  assert.equal(sensible(replies, p, "d2d4"), true);
  assert.equal(sensible(replies, p, "a2a3"), undefined);
  const made = (score: number): Replies => ({
    [makeFen(p.toSetup(), { epd: true })]: [
      ["d4", 500, 60],
      ["Bc4", 500, score],
    ],
  });
  assert.equal(sensible(made(56), p, "f1c4"), true);
  // Popular, but it does clearly worse.
  assert.equal(sensible(made(48), p, "f1c4"), undefined);
  const next = answer(replies, p, () => 0);
  assert.ok(next && legal(p).includes(next));
  assert.equal(answer({}, p), undefined);
});
test("the room starts with what the student plays", () => {
  const games = mine(season(), STUDENT, book);
  for (const side of ["white", "black"] as const) {
    const list = played(games, side, all);
    assert.ok(list.length && list.length <= 6);
    const mineIn = games.filter((g) => g.white === (side === "white"));
    for (const x of list) {
      const same = mineIn.filter((g) => g.family === x.family);
      assert.equal(x.games, same.length);
      assert.equal(x.usual.name.split(/[:,]/)[0], x.family);
      assert.ok(same.some((g) => named(all, g.sans) === x.usual));
    }
    const counts = list.map((x) => x.games);
    assert.deepEqual(
      counts,
      [...counts].sort((a, b) => b - a),
    );
  }
  assert.deepEqual(played([], "white", all), []);
});
test("all learned lines stand in one list, the due ones first", () => {
  const [a, b] = [drillOf(all[40], "white"), drillOf(all[90], "black")],
    now = 1_800_000_000_000,
    saved: Saved = {
      extra: { [a.id]: a, [b.id]: b, lost: { ...a, id: "lost" } },
      progress: {
        [a.id]: { box: 6, due: now + 9e8, runs: 6, clean: 6 },
        [b.id]: { box: 0, due: now - 1, runs: 0, clean: 0 },
      },
    };
  assert.deepEqual(
    lines(saved, now).map((x) => [x.drill.side, x.due, x.share]),
    [
      ["black", true, 0],
      ["white", false, 1],
    ],
  );
});
