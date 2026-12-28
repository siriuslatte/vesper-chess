import test from "node:test";
import assert from "node:assert/strict";
import { greeting, truths } from "../src/greeting";
import {
  aimOf,
  empty,
  noted,
  plan,
  played,
  readAim,
  type Log,
  type Played,
} from "../src/progress";
import { legOf } from "../src/road";
import type { Puzzle } from "../src/online";
import {
  aside,
  dayOf,
  fresh,
  groups,
  read,
  record,
  repeated,
  solvedToday,
} from "../src/tactics";
import { cases, weaknesses } from "../src/weakness";
import { season, STUDENT } from "./season";
const NOW = new Date(2026, 6, 15, 10).getTime(),
  DAY = 864e5,
  today = dayOf(NOW);
const puzzle = (id: string, ...themes: string[]) =>
  ({ id, fen: "", moves: [], rating: 1200, themes }) as unknown as Puzzle;
test("only solved puzzles of the theme count for the goal of the day", () => {
  let k = record(fresh(), puzzle("a", "fork", "middlegame"), true, NOW);
  k = record(k, puzzle("b", "pin"), true, NOW);
  k = record(k, puzzle("c", "fork"), false, NOW);
  assert.equal(solvedToday(k, "fork", NOW), 1);
  // A rush and a repeat are work on the theme as well.
  k = aside(k, puzzle("d", "fork"), true, NOW);
  k = repeated(k, "c", true, NOW);
  assert.equal(solvedToday(k, "fork", NOW), 3);
  assert.equal(solvedToday(k, "skewer", NOW), 0);
  // Saved and read again it is the same, and tomorrow starts at nothing.
  const back = read(JSON.stringify(k));
  assert.deepEqual(back.lately, k.lately);
  assert.equal(solvedToday(back, "fork", NOW + DAY), 0);
  const next = record(back, puzzle("e", "fork"), true, NOW + DAY);
  assert.equal(solvedToday(next, "fork", NOW + DAY), 1);
  // What an older version saved has no such line.
  assert.equal(read('{"rating":1300,"played":3}').lately, undefined);
  assert.equal(read('{"lately":{"day":"x"}}').lately, undefined);
  assert.deepEqual(read(`{"lately":{"day":"${today}"}}`).lately, {
    day: today,
    themes: {},
  });
});
test("the plan is about the weak spot and keeps its goal for the day", () => {
  const base = { today: { ...empty(), puzzles: 9 }, slips: 0, lines: 4 },
    step = (theme: string, solved = 0) =>
      plan({ ...base, dueLines: 0, aim: { theme, solved } })[0];
  assert.deepEqual(
    [step("hangingPiece", 2).title, step("hangingPiece", 2).done],
    ["Solve 5 hanging piece puzzles", 2],
  );
  assert.deepEqual(step("fork").go, { room: "puzzles", theme: "fork" });
  assert.equal(step("fork", 8).done, 5);
  assert.equal(step("rookEndgame").title, "Solve 5 rook endgame puzzles");
  assert.equal(step("mateIn2").title, "Solve 5 mate in 2 puzzles");
  assert.deepEqual([step("").title, step("").done], ["Solve 10 puzzles", 9]);
  for (const t of groups.flatMap((g) => g.list))
    assert.match(step(t.id).title, /^Solve 5 [a-zX].* puzzles$/);
  const hung = { kind: "hung" as const, theme: "hangingPiece" },
    fork = { kind: "fork" as const, theme: "fork" },
    opening = { kind: "opening" as const, theme: "opening" };
  const aim = aimOf(undefined, today, [opening, hung, fork], false);
  assert.deepEqual(aim, { day: today, theme: "hangingPiece" });
  // Another problem comes first after a review, and the goal stays.
  assert.equal(aimOf(aim, today, [fork], true).theme, "hangingPiece");
  assert.equal(aimOf(aim, "2026-07-16", [fork], false).theme, "fork");
  // Ten puzzles that were begun stay ten puzzles.
  const none = aimOf(undefined, today, [opening], false);
  assert.equal(none.theme, "");
  assert.equal(aimOf(none, today, [hung], true).theme, "");
  assert.equal(aimOf(none, today, [hung], false).theme, "hangingPiece");
  assert.deepEqual(readAim(JSON.stringify(aim)), aim);
  for (const bad of [null, "{", "3", '{"day":3}'])
    assert.equal(readAim(bad), undefined);
});
test("the next stop of the road is always close", () => {
  assert.deepEqual(legOf(1286, 2600, 100), {
    from: 1200,
    to: 1300,
    part: 0.86,
  });
  assert.deepEqual(legOf(1300, 2600, 100), { from: 1300, to: 1400, part: 0 });
  assert.equal(legOf(2570, 2600, 100).to, 2600);
  assert.equal(legOf(2700, 2600, 100).part, 1);
  assert.deepEqual(legOf(0, 24, 3), { from: 0, to: 3, part: 0 });
  // The last leg is shorter when the goal is no round number.
  assert.deepEqual(legOf(46, 47, 5), { from: 45, to: 47, part: 0.5 });
});
const items = season(NOW),
  games = played(items, STUDENT),
  x = {
    games,
    items: [],
    log: {} as Log,
    kept: fresh(),
    problems: weaknesses(games),
  };
test("what the robot says is counted from the games", () => {
  const facts = truths(x, NOW),
    n = games
      .slice(-20)
      .filter((g) =>
        cases(g).some((c) => c.kind === x.problems[0].kind),
      ).length;
  assert.ok(
    facts.some((f) => f.includes(` in ${n} of your last 20 reviewed games.`)),
    facts.join("\n"),
  );
  for (const f of facts) assert.ok(f.length < 130, f);
  assert.deepEqual(
    truths({ ...x, games: [], problems: [] }, NOW),
    [],
    "Nothing is made up for a new student",
  );
});
test("runs, results and the puzzle rating are told while they are true", () => {
  const none = { ...x, games: [] as Played[], problems: [] };
  const win = (ago: number, score: number) =>
    ({
      id: "g" + ago,
      date: NOW - ago * DAY,
      score,
      accuracy: 70,
      rows: [],
    }) as unknown as Played;
  const said = (more: Partial<typeof x>) =>
    truths({ ...none, ...more }, NOW).join(" ");
  assert.match(
    said({ games: [win(5, 0), win(3, 1), win(2, 1), win(1, 1)] }),
    /won your last three/,
  );
  assert.equal(said({ games: [win(3, 1), win(2, 1), win(1, 0)] }), "");
  // Old news is no news.
  assert.equal(said({ games: [win(9, 1), win(8, 1), win(7, 1)] }), "");
  let log: Log = {};
  for (const d of [3, 2, 1]) log = noted(log, "endgames", 1, NOW - d * DAY);
  assert.match(said({ log }), /three days in a row. Today would make it four/);
  assert.match(
    said({ log: noted(log, "fixes", 1, NOW) }),
    /^Four days in a row now/,
  );
  const kept = {
    ...fresh(),
    played: 40,
    rating: 1286,
    days: {
      [dayOf(NOW - 9 * DAY)]: [1240, 9, 3],
      [dayOf(NOW - DAY)]: [1286, 12, 3],
    } as Record<string, [number, number, number]>,
  };
  const about = said({ kept });
  assert.match(about, /1286\. That’s 46 more than a week ago/);
  assert.match(about, /14 more points and your puzzle rating reaches 1300/);
  assert.match(about, /12 puzzles yesterday/);
});
test("another day brings another sentence", () => {
  const facts = ["a", "b", "c"],
    said = [0, 1, 2].map((d) => greeting(facts, NOW + d * DAY).fact);
  assert.deepEqual([...said].sort(), facts);
  assert.equal(greeting(facts, NOW + 3600e3).fact, said[0]);
  assert.deepEqual(greeting([], NOW), { hello: "Good morning", fact: "" });
});
