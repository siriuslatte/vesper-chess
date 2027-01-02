import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mine, type Mine } from "../src/games";
import type { Row } from "../src/review";
import {
  curve,
  dates,
  ladder,
  marks,
  steady,
  straight,
  type Vertex,
} from "../src/scales";
import {
  against,
  compared,
  enough,
  few,
  fitting,
  frame,
  labelled,
  levelOf,
  measured,
  narrow,
  options,
  parts,
  pools,
  ratingName,
  settle,
  slices,
  spots,
  stretch,
  sum,
  whole,
} from "../src/trends";
import { season, STUDENT } from "./season";
const book = Array.from("abcde", (k) =>
    readFileSync("assets/" + k + ".tsv", "utf8").trim(),
  ).join("\n"),
  NOW = new Date(2026, 6, 15, 18).getTime(),
  games = mine(season(NOW), STUDENT, book);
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
/** A small game without moves, for everything that only counts games. */
const game = (x: Partial<Mine> & { date: number }): Mine =>
  ({
    s: { id: String(x.date) },
    id: String(x.date),
    white: true,
    foe: "Birch",
    family: "",
    rows: [],
    ...x,
  }) as unknown as Mine;
const row = (label: string, white = true) => ({ label, white }) as Row;
test("a range is made of whole days, today being the last", () => {
  const { from, before } = stretch("30", NOW);
  assert.equal(from, new Date(2026, 5, 16).getTime());
  assert.equal(before, new Date(2026, 4, 17).getTime());
  assert.deepEqual(stretch("all", NOW), { from: -Infinity });
  // The first moment of a day belongs to it, wherever the clocks change.
  for (const zone of ["America/New_York", "Europe/Berlin", "America/Sao_Paulo"])
    at(zone, () => {
      for (const [y, m, d] of [
        [2018, 10, 20],
        [2026, 2, 20],
        [2026, 10, 5],
        [2027, 0, 9],
      ]) {
        const { from, before } = stretch(
          "30",
          new Date(y, m, d, 23, 59).getTime(),
        );
        const count = (a: number, b: number) => Math.round((b - a) / 86400000);
        for (const x of [from, before!])
          assert.notEqual(
            new Date(x).getDate(),
            new Date(x - 1).getDate(),
            zone,
          );
        assert.equal(count(from, new Date(y, m, d + 1).getTime()), 30);
        assert.equal(count(before!, from), 30);
      }
    });
});
test("a range is held against the one before it", () => {
  const { list, sum: total, was } = compared(games, "30", NOW);
  assert.ok(list.length > 10 && list.length < 20);
  assert.equal(total.games, list.length);
  assert.equal(total.won + total.drawn + total.lost, list.length);
  assert.ok(total.score! > 0 && total.score! < 100);
  assert.ok(was.games! >= enough && was.accuracy! > 40 && was.accuracy! < 100);
  assert.ok(was.blunders! > 0 && was.score! > 0);
  // Ten weeks of games: 90 days have nothing before them.
  const long = compared(games, "90", NOW);
  assert.equal(long.list.length, 30);
  assert.deepEqual(
    Object.values(long.was).filter((x) => x !== undefined),
    [],
  );
  assert.equal(compared(games, "all", NOW).list.length, 30);
  // Games kept only since the middle of the earlier range say how well it
  // went and not how many there were.
  const late = games.filter((g) => g.date > NOW - 50 * 86400000),
    part = compared(late, "30", NOW).was;
  assert.equal(part.games, undefined);
  assert.ok(part.accuracy);
  // An opening that is new says so, when the library goes back further.
  assert.equal(
    compared(late, "30", NOW, games[0].date).was.games,
    late.length - compared(late, "30", NOW).list.length,
  );
});
test("two averages are compared from as many games as asked for", () => {
  const [four, more] = [sum(games.slice(0, 4)), sum(games.slice(4, 12))];
  assert.deepEqual(against(four), {});
  assert.equal(against(four, more).accuracy, undefined);
  assert.equal(against(four, more, few).accuracy, more.accuracy);
  assert.equal(against(sum(games.slice(0, 2)), more, few).accuracy, undefined);
});
test("the chart covers every game of the range", () => {
  const day = 86400000,
    at = (...ago: number[]) => ago.map((n) => game({ date: NOW - n * day }));
  // A range ends today, all games end with the last of them.
  assert.deepEqual(frame(at(20, 9), "30", NOW), {
    from: NOW - 20 * day,
    to: NOW,
  });
  assert.deepEqual(frame(at(20, 9), "all", NOW), {
    from: NOW - 20 * day,
    to: NOW - 9 * day,
  });
  // One evening gets a few days around it, and so does nothing at all.
  assert.deepEqual(frame(at(1), "all", NOW), {
    from: NOW - 5 * day,
    to: NOW - day,
  });
  assert.deepEqual(frame([], "30", NOW), { from: NOW - 4 * day, to: NOW });
  // The clock of the PC was wrong once: the game is still on the chart.
  assert.equal(frame(at(20, -2), "30", NOW).to, NOW + 2 * day);
});
test("an average needs a few games", () => {
  assert.deepEqual(sum([]), {
    games: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    score: undefined,
    reviewed: 0,
    accuracy: undefined,
    blunders: undefined,
  });
  const two = sum(games.slice(0, 2));
  assert.equal(two.games, 2);
  assert.equal(two.accuracy, undefined);
  assert.equal(two.score, undefined);
  assert.ok(sum(games.slice(0, 3)).accuracy);
  // Only the student's own blunders count, over the reviewed games.
  const rows = [row("Blunder"), row("Blunder", false), row("Best")];
  const list = [1, 2, 3, 4].map((date) =>
    game({ date, score: 0.5, ...(date < 4 && { rows, accuracy: 50 }) }),
  );
  assert.equal(sum(list).blunders, 1);
  assert.equal(sum(list).reviewed, 3);
  assert.equal(sum(list).score, 50);
  assert.equal(levelOf(list), undefined);
  assert.ok(levelOf(games)! > 800 && levelOf(games)! < 1600);
});
test("the first range shown is the shortest with enough games", () => {
  assert.equal(fitting(games, NOW), "30");
  assert.equal(fitting(games.slice(0, 20), NOW), "90");
  assert.equal(fitting(games.slice(0, 5), NOW), "all");
  assert.equal(fitting([], NOW), "all");
});
test("filters offer only what is a choice", () => {
  const all = options(games);
  assert.deepEqual(
    all.side.map(([v]) => v),
    ["white", "black"],
  );
  assert.deepEqual(
    all.speed.map(([v]) => v),
    ["bullet", "blitz", "rapid"],
  );
  assert.deepEqual(all.foe, []);
  assert.ok(all.family.length > 2);
  // The most played opening comes first, and none of a game or two.
  const each = all.family.map(
    ([name]) => narrow(games, { ...whole, family: name }).length,
  );
  assert.ok(each.every((n, i) => n >= few && (!i || n <= each[i - 1])));
  const white = narrow(games, { ...whole, side: "white" });
  assert.ok(white.length && white.every((g) => g.white));
  assert.deepEqual(options(white).side, []);
  // With a bot among them, people and bots can be told apart.
  const mixed = [...games, game({ date: NOW, bot: "otter" })];
  assert.equal(options(mixed).foe.length, 2);
  assert.equal(narrow(mixed, { ...whole, foe: "bots" }).length, 1);
  assert.equal(narrow(mixed, { ...whole, foe: "people" }).length, 30);
  assert.deepEqual(options([]), { side: [], speed: [], family: [], foe: [] });
  // A filter that is no longer offered goes off.
  assert.deepEqual(
    settle({ side: "white", speed: "daily", family: "Gone", foe: "bots" }, all),
    { ...whole, side: "white" },
  );
});
test("accuracy by phase, color and speed", () => {
  const [phase, side, speed] = parts(games);
  assert.deepEqual(
    phase.map((p) => p.name),
    ["Opening", "Middlegame", "Endgame"],
  );
  assert.equal(side[0].games + side[1].games, 30);
  assert.equal(
    speed.reduce((s, p) => s + p.games, 0),
    30,
  );
  // One bullet game is there, and no number made of it.
  const bullet = speed.find((p) => p.id === "bullet")!;
  assert.deepEqual([bullet.games, bullet.value], [1, undefined]);
  for (const p of [...phase, ...side, ...speed])
    if (p.value !== undefined) assert.ok(p.value > 20 && p.value <= 100);
  // The colors together give the accuracy of all games.
  const each = side.reduce((s, p) => s + p.value! * p.games, 0) / 30;
  assert.ok(Math.abs(each - sum(games).accuracy!) < 1e-9);
  // One color is no comparison.
  assert.ok(
    parts(games.filter((g) => g.white)).every((l) => l[0].id !== "white"),
  );
  assert.deepEqual(parts([]), []);
});
test("move labels per game", () => {
  const list = labelled(games),
    own = games.reduce(
      (s, g) => s + g.rows.filter((r) => r.white === g.white).length,
      0,
    );
  assert.equal(list.length, 11);
  assert.ok(
    Math.abs(list.reduce((s, l) => s + l.each, 0) - own / 30) < 1e-9,
    "Every move of the student has one label",
  );
  assert.equal(
    list.find((l) => l.name === "Blunder")!.each,
    sum(games).blunders,
  );
  assert.deepEqual(labelled(games.slice(0, 2)), []);
});
test("ratings of different speeds are different lines", () => {
  const list = pools(games);
  assert.deepEqual(
    list.map((p) => p.name),
    ["Blitz", "Rapid", "Bullet"],
  );
  assert.equal(
    list.reduce((s, p) => s + p.games, 0),
    30,
  );
  assert.equal(ratingName(list), "Chess.com rating");
  const rapid = spots(games, "elo", list[1].id);
  assert.equal(rapid.length, list[1].games);
  assert.ok(rapid.every((p) => p.g.speed === "rapid"));
  assert.equal(rapid[0].value, list[1].first);
  assert.equal(rapid.at(-1)!.value, list[1].last);
  // Two sites count apart, and say so.
  const more = [
      ...games,
      game({
        date: NOW,
        speed: "blitz",
        elo: 1500,
        s: { source: { site: "lichess", id: "x" } } as Mine["s"],
      }),
    ],
    both = pools(more);
  assert.equal(both.length, 4);
  assert.deepEqual(
    [both[0].name, both.find((p) => p.last === 1500)!.name],
    ["Chess.com blitz", "Lichess blitz"],
  );
  assert.equal(ratingName(both), "Site rating");
  assert.deepEqual(pools([]), []);
});
test("every account and every rating of Lichess has its own line", () => {
  const played = (
      site: "chess.com" | "lichess",
      name: string,
      base: number,
      elo: number,
      plus = 0,
    ) =>
      game({
        date: elo,
        name,
        elo,
        base,
        plus,
        speed: base + 40 * plus < 600 ? "blitz" : "rapid",
        s: { source: { site, id: String(elo) } } as Mine["s"],
      }),
    lines = (list: Mine[]) =>
      pools(list).map((p) => [
        p.name,
        ...spots(list, "elo", p.id).map((x) => x.value),
      ]);
  const two = [
    played("chess.com", "Arden", 600, 1400),
    played("chess.com", "Arden_two", 600, 800),
    played("chess.com", "Arden", 600, 1401),
    played("chess.com", "Arden_two", 600, 801),
    played("chess.com", "arden", 600, 1402),
  ];
  assert.deepEqual(lines(two), [
    ["Rapid · Arden", 1400, 1401, 1402],
    ["Rapid · Arden_two", 800, 801],
  ]);
  // One account needs no name, and Lichess counts slow games apart.
  const slow = [
    played("lichess", "Arden", 600, 1500),
    played("lichess", "Arden", 1800, 1720),
    played("lichess", "Arden", 300, 1501, 5),
    played("lichess", "Arden", 900, 1721, 15),
    played("lichess", "Arden", 900, 1502, 10),
    played("lichess", "Arden", 300, 1600, 3),
  ];
  assert.deepEqual(lines(slow), [
    ["Rapid", 1500, 1501, 1502],
    ["Classical", 1720, 1721],
    ["Blitz", 1600],
  ]);
  assert.deepEqual(
    pools([...two, ...slow]).map((p) => p.name),
    [
      "Chess.com rapid · Arden",
      "Lichess rapid",
      "Chess.com rapid · Arden_two",
      "Lichess classical",
      "Lichess blitz",
    ],
  );
});
test("points and what there is to measure", () => {
  assert.deepEqual(measured(games), ["accuracy", "rating", "elo"]);
  assert.deepEqual(measured([game({ date: 1 })]), []);
  // What a bot game states is no rating of a site.
  const bot = game({ date: 1, elo: 900, bot: "otter" });
  assert.deepEqual([measured([bot]), pools([bot])], [[], []]);
  assert.equal(spots(games, "accuracy").length, 30);
  assert.ok(spots(games, "rating").every((p) => p.value % 50 === 0));
  const counts = slices(games, games[0].date, NOW, 12, (l) => l.length);
  assert.equal(counts.length, 12);
  assert.equal(
    counts.reduce((a, b) => a + b),
    30,
  );
  assert.deepEqual(
    slices([], NOW, NOW, 3, (l) => l.length),
    [0, 0, 0],
  );
});
test("marks on the value axis are round and cover the values", () => {
  assert.deepEqual(marks(50, 80, 4), [50, 60, 70, 80]);
  assert.deepEqual(marks(43, 91, 6), [40, 50, 60, 70, 80, 90, 100]);
  assert.deepEqual(
    marks(1086, 1325, 6),
    [1050, 1100, 1150, 1200, 1250, 1300, 1350],
  );
  assert.deepEqual(
    marks(520, 1990, 7),
    [500, 750, 1000, 1250, 1500, 1750, 2000],
  );
  assert.deepEqual(marks(60, 70, 4), [60, 65, 70]);
  for (const [low, high] of [
    [70, 70],
    [0, 0.5],
    [100, 3200],
    [99.2, 100],
  ])
    for (const count of [2, 4, 9]) {
      const list = marks(low, high, count);
      assert.ok(list[0] <= low && list.at(-1)! >= high);
      assert.ok(list.length >= 2 && list.length <= count + 2, String(list));
    }
});
test("the ranks of a board as a chart are eight round and equal steps", () => {
  const cases: [number, number, [number, number], number][] = [
    [62, 88, [0, 100], 16],
    [97.4, 99.9, [0, 100], 16],
    [0, 3, [0, 100], 16],
    [1180, 1482, [0, 4000], 80],
    [1482, 1482, [0, 4000], 80],
    [5, 5, [0, 4000], 80],
  ];
  for (const [low, high, bounds, least] of cases) {
    const list = ladder(low, high, bounds, least),
      step = list[1] - list[0],
      digit = step / 10 ** Math.floor(Math.log10(step) + 1e-9);
    assert.equal(list.length, 9);
    assert.ok(list[0] <= low && list[8] >= high, String(list));
    assert.ok(list[0] >= bounds[0] && list[8] <= bounds[1], String(list));
    for (let i = 1; i < 9; i++)
      assert.ok(Math.abs(list[i] - list[i - 1] - step) < 1e-6);
    assert.ok([1, 1.25, 2, 2.5, 5].includes(digit), String(step));
  }
});
test("marks on the date axis sit on days, Mondays and months", () => {
  const run = (from: Date, to: Date, count: number) =>
    dates(from.getTime(), to.getTime(), count).map((t) => t.text);
  assert.deepEqual(
    run(new Date(2026, 11, 30, 15), new Date(2027, 0, 2, 9), 8),
    ["Dec 31", "Jan 1", "Jan 2"],
  );
  assert.deepEqual(run(new Date(2026, 11, 20), new Date(2027, 0, 20), 6), [
    "Dec 21",
    "Dec 28",
    "Jan 4",
    "Jan 11",
    "Jan 18",
  ]);
  assert.deepEqual(run(new Date(2026, 9, 10), new Date(2027, 2, 20), 6), [
    "Nov",
    "Dec",
    "2027",
    "Feb",
    "Mar",
  ]);
  assert.deepEqual(run(new Date(2019, 4, 1), new Date(2027, 2, 20), 5), [
    "2020",
    "2022",
    "2024",
    "2026",
  ]);
  for (const zone of ["America/New_York", "Europe/Berlin", "America/Sao_Paulo"])
    at(zone, () => {
      for (const days of [3, 20, 45, 200, 900, 5000])
        for (const count of [2, 5, 12]) {
          const from = new Date(2018, 9, 25, 13).getTime(),
            to = from + days * 86400000,
            list = dates(from, to, count);
          assert.ok(list.length <= count);
          assert.ok(list.every((t) => t.at >= from && t.at <= to));
          assert.equal(new Set(list.map((t) => t.at)).size, list.length);
          // Each mark is the first moment of its day.
          for (const t of list)
            assert.notEqual(
              new Date(t.at).getDate(),
              new Date(t.at - 1).getDate(),
              zone,
            );
        }
    });
});
test("the line follows the games without jumping to any of them", () => {
  const list = spots(games, "accuracy"),
    line = steady(list),
    values = list.map((p) => p.value);
  assert.ok(line.length <= list.length);
  assert.ok(line.every((p, i) => !i || p.at > line[i - 1].at));
  const spread = (a: number[]) => Math.max(...a) - Math.min(...a);
  assert.ok(spread(line.map((p) => p.value)) < spread(values) / 3);
  // Equal games give a level line, and one game is just itself.
  const flat = steady(list.map((p) => ({ ...p, value: 70 })));
  assert.ok(flat.every((p) => Math.abs(p.value - 70) < 1e-9));
  assert.deepEqual(steady([{ at: NOW, value: 61 }]), [{ at: NOW, value: 61 }]);
  assert.deepEqual(steady([]), []);
  // A thousand games on one day are one point.
  const day: Vertex[] = Array.from({ length: 1000 }, (_, i) => ({
    at: NOW + i,
    value: i % 100,
  }));
  assert.equal(steady(day).length, 1);
});
test("the curve never leaves the range of its points", () => {
  const points: [number, number][] = [
      [0, 50],
      [10, 90],
      [11, 10],
      [40, 10],
      [80, 60],
    ],
    path = curve(points),
    numbers = path.match(/-?[\d.]+/g)!.map(Number),
    ys = numbers.filter((_, i) => i % 2);
  assert.match(path, /^M0\.0 50\.0C/);
  assert.equal(path.match(/C/g)!.length, 4);
  assert.ok(ys.every((y) => y >= 10 && y <= 90));
  assert.equal(curve([[3, 4]]), "");
  assert.equal(curve([]), "");
  assert.equal(
    straight([
      [0, 1],
      [2, 3.04],
    ]),
    "M0.0 1.0L2.0 3.0",
  );
  assert.equal(straight([]), "");
});
test("bars know their games before the phases are worked out", () => {
  const first = parts(games, false),
    all = parts(games),
    shape = (list: ReturnType<typeof parts>) =>
      list.map((g) => g.map((p) => [p.id, p.games]));
  assert.deepEqual(shape(first), shape(all));
  assert.ok(first[0].every((p) => p.value === undefined));
  assert.ok(all[0].every((p) => p.value! > 0));
});
test("a game is read again only when it or its review has changed", () => {
  const items = season(NOW),
    read = () => mine(items, STUDENT, book),
    before = read();
  assert.ok(read().every((g, i) => g === before[i]));
  const s = items[3],
    { report } = s;
  s.report = undefined;
  const open = read().find((g) => g.id === s.id)!;
  assert.deepEqual([open.rows, open.accuracy], [[], undefined]);
  s.report = report;
  assert.ok(read().find((g) => g.id === s.id)!.accuracy! > 0);
});
