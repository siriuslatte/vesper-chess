import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  best,
  ended,
  holds,
  keeps,
  learned,
  lessons,
  reply,
  upNext,
  verdictOf,
} from "../src/endings";
import { position } from "../src/game";
import { costly, dueSlips, owner, sideOf, slips } from "../src/mistakes";
import {
  Online,
  fromGame,
  puzzleOf,
  type Puzzle,
  type Table,
} from "../src/online";
import {
  activeDays,
  advice,
  byPhase,
  clock,
  empty,
  form,
  noted,
  plan,
  played,
  readLog,
  streak,
  ticking,
} from "../src/progress";
import type { Row } from "../src/review";
import type { Study } from "../src/store";
import {
  change,
  dayOf,
  fresh,
  read,
  record,
  repeated,
  right,
  score,
  themeOf,
  trust,
  themes,
  unfold,
  waiting,
} from "../src/tactics";
const DAY = 86400000,
  NOW = 1_800_000_000_000;
// Three puzzles of the Lichess set, as its table gives them.
const set = [
  {
    PuzzleId: "eQzK4",
    FEN: "7k/6bp/4K3/4P3/8/p4r2/8/B1R5 b - - 1 56",
    Moves: "f3b3 c1c8 g7f8 c8f8",
    Rating: 702,
    Themes: ["crushing", "endgame", "short"],
  },
  {
    PuzzleId: "i05U6",
    FEN: "2q5/kp4p1/p6p/P1b5/3n2P1/8/3BQP1P/R5K1 w - - 0 29",
    Moves: "e2c4 d4f3 g1g2 f3d2",
    Rating: 1550,
    Themes: ["crushing", "endgame", "fork", "short"],
  },
  {
    PuzzleId: "oPXsL",
    FEN: "2k4r/1pp2pp1/4pn2/8/6b1/4B1P1/PPP1BP2/3R2K1 w - - 1 22",
    Moves: "g1f1 h8h1 f1g2 h1d1 e2d1 g4d1",
    Rating: 1543,
    Themes: ["endgame", "advantage", "xRayAttack", "long"],
  },
];
const [mate, fork] = set.map((r) =>
  puzzleOf(r.PuzzleId, r.FEN, r.Moves.split(" "), r.Rating, r.Themes)!,
);
// What Lichess itself answers when asked for one puzzle.
const single = {
  game: {
    pgn: "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e6 Nxc6 bxc6 Qd2 Be7 O-O-O d5 exd5 cxd5 Bd3 O-O Bd4 Bd7 g4 Bb4 g5 Ne4 Bxe4 dxe4 Bxg7 Kxg7 Qxd7 Qxg5+ Kb1 Kh8",
  },
  puzzle: {
    id: "QqX3y",
    rating: 1483,
    solution: ["d7d4", "g5g7", "d4b4"],
    themes: ["middlegame", "short", "crushing", "fork"],
  },
};
test("puzzles are checked move by move before they are shown", () => {
  assert.equal(mate.moves.length, 4);
  assert.equal(puzzleOf("x", set[0].FEN, ["f3b3"], 700, []), undefined);
  assert.equal(puzzleOf("x", set[0].FEN, ["f3b3", "a1a2"], 700, []), undefined);
  assert.equal(puzzleOf("x", "nonsense", ["e2e4", "e7e5"], 700, []), undefined);
  const p = fromGame(
    single.puzzle.id,
    single.game.pgn,
    single.puzzle.solution,
    single.puzzle.rating,
    single.puzzle.themes,
  )!;
  // The last move of the game sets the task, with castling rights intact.
  assert.deepEqual(p.moves, ["g7h8", "d7d4", "g5g7", "d4b4"]);
  assert.ok(
    p.fen.startsWith("r4r2/3Q1pkp/p3p3/6q1/1b2p3/2N5/PPP2P1P/1K1R3R b - - "),
    p.fen,
  );
  assert.equal(fromGame("x", "e4 e5 Ke3", ["e8e7"], 1, []), undefined);
  const line = unfold(mate)!;
  assert.equal(line.white, true);
  assert.deepEqual(line.sans.slice(0, 3), ["Rb3", "Rc8+", "Bf8"]);
  assert.match(line.sans[3], /^Rxf8/);
  assert.ok(right(line.history[1], "c1c8", "c1c8"));
  assert.ok(!right(line.history[1], "c1c8", "c1c7"));
  // Another mate than the one in the solution counts as well.
  const two = position("6k1/5ppp/8/8/8/8/8/R3R1K1 w - - 0 1");
  assert.ok(right(two, "a1a8", "e1e8"));
});
test("the puzzle rating moves fast at first and remembers what went wrong", () => {
  let k = fresh();
  assert.equal(k.rating, 1200);
  const up = change(k, 1200, true),
    down = change(k, 1200, false);
  assert.deepEqual([up, down], [30, -30]);
  assert.ok(change(k, 1600, true) > up && change(k, 800, true) < up);
  // A puzzle few have played has an unsure rating and counts for less.
  assert.equal(trust(undefined), 1);
  assert.equal(trust(60), 1);
  assert.equal(trust(80), 1);
  assert.ok(trust(200) > 0.8 && trust(200) < 0.9, String(trust(200)));
  assert.ok(trust(500) > 0.5 && trust(500) < 0.6, String(trust(500)));
  assert.equal(change(k, 1200, true, 80), 30);
  assert.deepEqual(
    [change(k, 1200, true, 500), change(k, 1200, false, 500)],
    [17, -17],
  );
  assert.equal(
    record(k, { ...fork, rating: 1200, rd: 500 }, true, NOW).rating,
    1200 + change(k, 1200, true, 500),
  );
  k = record(k, { ...fork, rating: 1200 }, true, NOW);
  assert.equal(k.rating, 1230);
  assert.deepEqual(k.days[dayOf(NOW)], [1230, 1, 0]);
  assert.deepEqual(k.themes.fork, [1, 0]);
  assert.equal(k.themes.short, undefined);
  assert.deepEqual(k.seen, ["i05U6"]);
  k = record(k, mate, false, NOW);
  assert.ok(k.rating < 1230);
  assert.deepEqual(k.days[dayOf(NOW)].slice(1), [1, 1]);
  assert.deepEqual(Object.keys(k.again), ["eQzK4"]);
  // It comes back the next day, and leaves after three clean repeats.
  assert.equal(waiting(k, NOW).length, 0);
  assert.equal(waiting(k, NOW + DAY + 1).length, 1);
  let later = NOW + DAY + 1;
  k = repeated(k, "eQzK4", false, later);
  assert.equal(k.again.eQzK4.progress.box, 1);
  for (let i = 0; i < 3; i++) {
    assert.ok(k.again.eQzK4, "still there after " + i);
    later = k.again.eQzK4.progress.due + 1;
    k = repeated(k, "eQzK4", true, later);
  }
  assert.equal(k.again.eQzK4, undefined);
  for (let i = 0; i < 60; i++)
    k = record(k, { ...fork, id: "p" + i }, true, NOW);
  assert.equal(change({ ...k, rating: 1200 }, 1200, true), 11);
  // Saved state survives a round trip, and nonsense is dropped.
  assert.deepEqual(read(JSON.stringify(k)), k);
  assert.deepEqual(read("{broken"), fresh());
  assert.deepEqual(
    read(JSON.stringify({ rating: "high", days: { x: 1 }, again: { a: {} } })),
    fresh(),
  );
  assert.equal(score(k, "fork"), 1);
  assert.equal(score(k, "pin"), undefined);
  assert.equal(new Set(themes.map((t) => t.id)).size, themes.length);
  for (const t of themes) assert.match(t.about, /^[A-Z].*\.$/, t.id);
  assert.equal(themeOf("fork")!.name, "Fork");
});
test("a missed puzzle is there at any hour of the next day", () => {
  const at = (day: number, hour: number, minute = 0) =>
    new Date(2026, 11, day, hour, minute).getTime();
  let k = record(fresh(), mate, false, at(23, 19, 10));
  assert.equal(waiting(k, at(23, 23, 59)).length, 0);
  assert.equal(waiting(k, at(24, 7)).length, 1);
  // Too many missed in one day: the first of them make room for the last.
  for (let i = 0; i < 150; i++)
    k = record(k, { ...fork, id: "p" + i }, false, at(23, 20));
  assert.equal(Object.keys(k.again).length, 150);
  assert.ok(!k.again[mate.id] && k.again.p0 && k.again.p149);
  // Dates of earlier versions fall later on the day. They do not push out
  // what was missed after them.
  for (const a of Object.values(k.again)) a.progress.due = at(24, 19, 10);
  k = record(k, mate, false, at(23, 21));
  assert.ok(k.again[mate.id] && !k.again.p0 && k.again.p1);
});
const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });
test("puzzles come from the big set, a hundred at one level", async () => {
  const asked: URL[] = [];
  const net = new Online(
    async (url) => {
      const u = new URL(url);
      asked.push(u);
      return answer({
        num_rows_total: 4,
        rows: [...set, { ...set[0], PuzzleId: "bad", Moves: "f3b3 a1a2" }].map(
          (row) => ({ row }),
        ),
      });
    },
    {},
    () => 0.5,
  );
  const list = await net.puzzles(1500);
  assert.deepEqual(list.map((p) => p.id).sort(), ["eQzK4", "i05U6", "oPXsL"]);
  const where = asked[0].searchParams.get("where")!;
  // Any puzzle of that level can come: nothing is left out for being new.
  assert.equal(where, `"Rating">=1440 AND "Rating"<1560 AND "PuzzleId">='VV'`);
  assert.equal(
    asked[1].searchParams.get("where"),
    '"Rating">=1440 AND "Rating"<1560',
  );
  assert.ok(asked.every((u) => u.host === "datasets-server.huggingface.co"));
  assert.equal(asked[0].searchParams.get("dataset"), "Lichess/chess-puzzles");
});
test("a hundred puzzles are fetched once and handed out a few at a time", async () => {
  let requests = 0;
  const net = new Online(
    async () => {
      const n = requests++;
      return answer({
        num_rows_total: 60,
        rows: Array.from({ length: 60 }, (_, i) => ({
          row: {
            ...set[0],
            PuzzleId: "p" + n + "-" + i,
            RatingDeviation: i ? 78 : 412,
          },
        })),
      });
    },
    {},
    () => 0.5,
  );
  const all: Puzzle[] = [];
  for (let i = 0; i < 12; i++) {
    const some = await net.puzzles([1500, 1512, 1490][i % 3]);
    assert.equal(some.length, 5);
    all.push(...some);
  }
  assert.equal(requests, 1);
  assert.equal(new Set(all.map((p) => p.id)).size, 60);
  // How sure the rating is comes along.
  assert.equal(all.find((p) => p.id === "p0-0")!.rd, 412);
  assert.equal(all.find((p) => p.id !== "p0-0")!.rd, 78);
  // Used up, or at another level, the set is asked again.
  assert.equal((await net.puzzles(1500)).length, 5);
  assert.equal(requests, 2);
  assert.equal((await net.puzzles(1900)).length, 5);
  assert.equal(requests, 3);
});
test("without a connection the puzzles of a level close by are used up", async () => {
  let gone = false;
  const net = new Online(
    async () => {
      if (gone) throw Error("offline");
      return answer({
        num_rows_total: 12,
        rows: Array.from({ length: 12 }, (_, i) => ({
          row: { ...set[0], PuzzleId: "near" + i },
        })),
      });
    },
    {},
    () => 0.5,
  );
  const seen = (await net.puzzles(1500)).map((p) => p.id);
  gone = true;
  // Another theme and a level far away are no help.
  await assert.rejects(net.puzzles(1500, "fork"));
  await assert.rejects(net.puzzles(2200));
  seen.push(...(await net.puzzles(1650)).map((p) => p.id));
  seen.push(...(await net.puzzles(1700)).map((p) => p.id));
  assert.equal(new Set(seen).size, 12);
  assert.equal(seen.length, 12);
  await assert.rejects(net.puzzles(1500));
});
test("the puzzles follow a rating that is still finding its place", async () => {
  // A set with 40 puzzles on every rating, named so that the pages of two
  // levels next to each other overlap.
  const net = new Online(
    async (url) => {
      const where = new URL(url).searchParams.get("where")!,
        [lo, hi] = [...where.matchAll(/"Rating"[>=<]+(\d+)/g)].map(
          (m) => +m[1],
        );
      return answer({
        num_rows_total: 9999,
        rows: Array.from({ length: 100 }, (_, i) => {
          const Rating = lo + ((i * 7) % (hi - lo));
          return {
            row: { ...set[0], PuzzleId: "p" + Rating, Rating, Themes: [] },
          };
        }),
      });
    },
    {},
    () => 0.5,
  );
  // Someone far below the first level misses one puzzle after the other. As
  // in the puzzle room, more are asked for when the last one is on the board.
  let k = fresh();
  const seen = new Set<string>(),
    queue: Puzzle[] = [];
  for (let at = 0; at < 25; at++) {
    while (queue.length - at <= 1) {
      const some = (await net.puzzles(k.rating)).filter((p) => !seen.has(p.id));
      for (const p of some) seen.add(p.id);
      queue.push(...some);
    }
    assert.ok(
      Math.abs(queue[at].rating - k.rating) < 240,
      "Puzzle " + at + ": " + queue[at].rating + " for " + k.rating,
    );
    k = record(k, queue[at], false, NOW);
  }
  assert.ok(k.rating < 800, String(k.rating));
  assert.equal(new Set(queue.map((p) => p.id)).size, queue.length);
});
test("a theme with too few puzzles in the set is asked from Lichess", async () => {
  const asked: URL[] = [];
  let broken = false;
  const net = new Online(
    async (url) => {
      const u = new URL(url);
      asked.push(u);
      if (u.host === "lichess.org") return answer(single);
      if (broken) return answer({}, 500);
      return answer({ num_rows_total: 3, rows: set.map((row) => ({ row })) });
    },
    {},
    () => 0.5,
  );
  // One fork in a hundred is not enough to train forks.
  const forks = await net.puzzles(1500, "fork");
  assert.deepEqual(
    forks.map((p) => p.id),
    ["QqX3y"],
  );
  const last = asked.at(-1)!;
  assert.equal(last.pathname, "/api/puzzle/next");
  assert.equal(last.searchParams.get("angle"), "fork");
  assert.equal(last.searchParams.get("difficulty"), "normal");
  // A rare theme does not bother the big set at all.
  asked.length = 0;
  await net.puzzles(2100, "smotheredMate");
  assert.deepEqual(
    asked.map((u) => u.host + u.search),
    ["lichess.org?angle=smotheredMate&difficulty=hardest"],
  );
  // And when the set is down, Lichess still has a puzzle.
  broken = true;
  asked.length = 0;
  assert.equal((await net.puzzles(900))[0].id, "QqX3y");
  assert.equal(asked.at(-1)!.searchParams.get("difficulty"), "easiest");
});
const raw = {
  category: "win",
  dtm: 9,
  dtz: 1,
  moves: [
    { uci: "h3h4", san: "h4", category: "loss", dtm: -8, dtz: -2 },
    { uci: "b1c2", san: "Kc2", category: "draw", dtm: 0, dtz: 0 },
    { uci: "b1a1", san: "Ka1", category: "maybe-win", dtm: null, dtz: 4 },
    { uci: "b1b2", san: "Kb2", category: "cursed-win", dtm: null, dtz: 104 },
  ],
};
test("tablebase answers are turned to the side that moves", async () => {
  let url = "";
  const net = new Online(async (u) => {
    url = u;
    return answer(raw);
  });
  const t = await net.tablebase("8/8/8/1k6/8/7P/8/1K6 w - - 0 1");
  assert.equal(
    url,
    "https://tablebase.lichess.ovh/standard?fen=8/8/8/1k6/8/7P/8/1K6_w_-_-_0_1",
  );
  assert.equal(t.verdict, "win");
  assert.deepEqual(
    t.moves.map((m) => m.verdict),
    ["win", "draw", "loss", "draw"],
  );
  assert.equal(t.dtm, 9);
});
const table = (list: [string, Table["verdict"], number?][]): Table => ({
  verdict: "unknown",
  dtm: null,
  moves: list.map(([uci, verdict, dtm]) => ({
    uci,
    san: uci,
    verdict,
    dtm: dtm ?? null,
    dtz: null,
  })),
});
test("every endgame lesson starts from a real position", () => {
  assert.equal(new Set(lessons.map((l) => l.id)).size, lessons.length);
  for (const l of lessons) {
    const p = position(l.fen);
    assert.ok(!p.isEnd(), l.id);
    assert.match(l.idea, /^[A-Z].{40,}[.!]$/, l.id);
    assert.equal(ended(l, p, [p], 0), undefined, l.id);
    // A lesson about holding on is over after a few good moves.
    assert.equal(!!l.hold, l.goal === "draw", l.id);
    if (l.mate) assert.equal(l.goal, "win");
  }
  assert.ok(lessons.length >= 20);
});
test("endgame moves are judged by what they keep", () => {
  const win = lessons.find((l) => l.id === "square")!,
    draw = lessons.find((l) => l.id === "hold")!,
    mating = lessons.find((l) => l.id === "queen")!;
  assert.ok(keeps(win, "win") && !keeps(win, "draw") && !keeps(win, "loss"));
  assert.ok(keeps(draw, "draw") && keeps(draw, "win") && !keeps(draw, "loss"));
  // The defender holds out as long as it can.
  assert.equal(
    reply(
      table([
        ["a1a2", "loss", 6],
        ["a1b1", "loss", 12],
        ["a1b2", "loss", 4],
      ]),
    ),
    "a1b1",
  );
  // It takes a draw when there is one, the engine's try first.
  const drawn = table([
    ["a1a2", "loss", 3],
    ["a1b1", "draw"],
    ["a1b2", "draw"],
  ]);
  assert.equal(reply(drawn), "a1b1");
  assert.equal(reply(drawn, "a1b2"), "a1b2");
  assert.equal(reply(drawn, "a1a2"), "a1b1");
  assert.equal(reply(table([])), undefined);
  // The hint is the fastest win, or any move that draws.
  assert.equal(
    best(
      win,
      table([
        ["a1a2", "win", 14],
        ["a1b1", "win", 6],
        ["a1b2", "draw"],
      ]),
    ),
    "a1b1",
  );
  assert.equal(best(draw, drawn), "a1b1");
  assert.equal(best(win, drawn), undefined);
  // A lone king against a queen is won, unless the lesson is the mate itself.
  const bare = position("8/8/8/8/8/k7/8/1K5Q b - - 0 5");
  assert.equal(ended(win, bare, [bare], 5), "done");
  assert.equal(ended(mating, bare, [bare], 5), undefined);
  const mine = position("8/8/8/8/8/k7/8/1K5Q w - - 0 5");
  assert.equal(ended(win, mine, [mine], 5), undefined);
  const stale = position("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
  assert.equal(ended(mating, stale, [stale], 9), "failed");
  assert.equal(ended(draw, stale, [stale], 0), "done");
  const mated = position("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1");
  assert.equal(ended(mating, mated, [mated], 9), "done");
  assert.equal(ended(draw, mated, [mated], 0), "failed");
  const calm = position(draw.fen);
  assert.equal(ended(draw, calm, [calm], draw.hold! - 1), undefined);
  assert.equal(ended(draw, calm, [calm], draw.hold!), "done");
  const queened = position("Q6k/1pp5/8/8/8/8/8/7K b - - 0 5");
  const through = lessons.find((l) => l.id === "breakthrough")!;
  assert.equal(ended(through, queened, [queened], 4), "done");
  // Without the tablebase, a search score stands in.
  const line = (cp?: number, m?: number) => ({
    pv: ["e2e4"],
    cp,
    mate: m,
    depth: 20,
    tb: 0,
    nodes: 1,
  });
  assert.deepEqual(
    [
      line(900),
      line(40),
      line(-700),
      line(undefined, 3),
      line(undefined, -2),
    ].map(verdictOf),
    ["win", "draw", "loss", "win", "loss"],
  );
  assert.ok(holds(win, line(900), line(650)));
  assert.ok(!holds(win, line(900), line(0)));
  assert.ok(holds(win, line(40), line(0)), "no win was there to lose");
  assert.ok(holds(draw, line(0), line(-120)));
  assert.ok(!holds(draw, line(0), line(-800)));
});
test("endgames are offered new ones first, then the ones due again", () => {
  assert.equal(upNext({})!.id, lessons[0].id);
  const clean = { box: 2, due: NOW + DAY, runs: 1, clean: 1 },
    shaky = { box: 1, due: NOW - 1, runs: 2, clean: 0 };
  assert.ok(learned(clean) && !learned(shaky) && !learned(undefined));
  const book = { [lessons[0].id]: clean, [lessons[1].id]: shaky };
  assert.equal(upNext(book, "", NOW)!.id, lessons[1].id);
  assert.equal(upNext(book, lessons[1].id, NOW)!.id, lessons[2].id);
  // A learned lesson returns once its day has come.
  assert.equal(upNext(book, lessons[1].id, NOW + 2 * DAY)!.id, lessons[0].id);
  const all = Object.fromEntries(lessons.map((l) => [l.id, clean]));
  assert.equal(upNext(all, "", NOW), undefined);
});
const at = (cp: number) => ({ pv: ["e2e4"], cp, depth: 20, tb: 0, nodes: 1 });
const row = (i: number, over: Partial<Row> = {}): Row => ({
  i,
  white: i % 2 === 0,
  engine: "sf",
  budget: 1,
  label: "Best",
  best: at(30),
  actual: at(30),
  loss: 0,
  b: 0.52,
  a: 0.52,
  gap: 0,
  forced: false,
  uncertain: false,
  refined: true,
  phase: i < 20 ? "Opening" : i < 40 ? "Middlegame" : "Endgame",
  tags: [],
  marks: [],
  info: { name: "", device: "", backend: "", network: "", id: "" },
  ...over,
});
const game = (
  id: string,
  white: string,
  black: string,
  rows: Row[] = [],
  over: Partial<Study> = {},
): Study => ({
  id,
  pgn:
    '[White "' +
    white +
    '"]\n[Black "' +
    black +
    '"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
  original: "",
  saved: [],
  attempts: [],
  date: NOW,
  report: rows.length
    ? {
        rows,
        complete: true,
        model: "test",
        config: {} as never,
      }
    : undefined,
  ...over,
});
const blunder = (i: number) =>
  row(i, {
    label: "Blunder",
    loss: 0.3,
    a: 0.22,
    best: { ...at(30), pv: ["g1f3"] },
    actual: { ...at(-300), pv: ["d1h5"] },
  });
test("the student is found by name, and only their mistakes come back", () => {
  const rows = [row(0), row(1), blunder(2), row(3), row(4), blunder(5)];
  const items = [
    game("a", "Sam", "Ann", rows),
    game("b", "Bo", "Sam", rows),
    game("c", "Sam", "Cy"),
    game("demo", "Morphy", "Duke", rows, { example: true }),
  ];
  assert.equal(owner(items), "Sam");
  assert.equal(owner(items, "ann"), "ann");
  assert.equal(owner(items, "Nobody"), "Sam");
  assert.equal(owner(items.slice(0, 1)), "", "one game says nothing");
  assert.equal(owner([game("a", "Sam", "Ann"), game("b", "Ann", "Sam")]), "");
  assert.equal(sideOf(items[0], "Sam"), "white");
  assert.equal(sideOf(items[1], "sam"), "black");
  assert.equal(sideOf(items[0], ""), undefined);
  assert.equal(
    sideOf(
      game("m", "You", "Ember", [], {
        match: { bot: "fox", side: "Black", result: "0-1" },
      }),
      "",
    ),
    "black",
  );
  assert.ok(costly(blunder(2)) && !costly(row(2)));
  assert.ok(!costly({ ...blunder(2), uncertain: true }));
  assert.ok(!costly({ ...blunder(2), b: 0.04 }), "already lost");
  const mine = slips(items, "Sam");
  assert.deepEqual(
    mine.map((x) => x.id),
    ["a:2", "b:5"],
  );
  const [first] = mine;
  assert.deepEqual(
    [first.played, first.last, first.moves.length, first.white, first.title],
    ["Qh5", "e5", 2, true, "Against Ann"],
  );
  // Without a name, both players' mistakes are worth a look.
  assert.equal(slips(items, "").length, 4);
  const book = { "a:2": { box: 2, due: NOW + DAY, runs: 1, clean: 1 } };
  assert.deepEqual(
    dueSlips(mine, book, NOW).map((x) => x.id),
    ["b:5"],
  );
  assert.deepEqual(
    dueSlips(mine, book, NOW + 2 * DAY).map((x) => x.id),
    ["a:2", "b:5"],
  );
});
test("every kind of work is written down by the room it is done in", () => {
  const rooms = readdirSync("src")
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => readFileSync("src/" + f, "utf8"));
  for (const kind of Object.keys(empty()))
    assert.ok(
      rooms.some((text) => text.includes('note("' + kind + '")')),
      kind,
    );
});
test("Home hears of a new day while it stays open", (t) => {
  t.mock.timers.enable({
    apis: ["setInterval", "Date"],
    now: new Date(2026, 11, 23, 23, 58, 30),
  });
  const front = new EventTarget(),
    told = [clock()];
  Object.assign(globalThis, { window: front });
  t.after(() => Reflect.deleteProperty(globalThis, "window"));
  const stop = ticking((now) => {
    if (now !== told.at(-1)) told.push(now);
  });
  t.mock.timers.tick(60000);
  assert.deepEqual(told, ["2026-12-23 23"]);
  t.mock.timers.tick(60000);
  assert.deepEqual(told, ["2026-12-23 23", "2026-12-24 0"]);
  // The PC slept until the same hour of the next day.
  t.mock.timers.setTime(new Date(2026, 11, 25, 0, 10).getTime());
  front.dispatchEvent(new Event("focus"));
  assert.equal(told.at(-1), "2026-12-25 0");
  stop();
  t.mock.timers.setTime(new Date(2026, 11, 26, 9).getTime());
  front.dispatchEvent(new Event("focus"));
  assert.equal(told.length, 3);
});
test("days of work make a streak and today's plan", () => {
  let log = noted({}, "puzzles", 3, NOW);
  log = noted(log, "puzzles", 1, NOW);
  log = noted(log, "endgames", 1, NOW - DAY);
  log = noted(log, "openings", 2, NOW - 3 * DAY);
  const today = dayOf(NOW);
  assert.deepEqual(log[today], { ...empty(), puzzles: 4 });
  assert.deepEqual(readLog(JSON.stringify(log)), log);
  assert.deepEqual(readLog("[1,2"), {});
  assert.deepEqual(
    readLog(JSON.stringify({ [today]: { puzzles: "x" }, no: 1 })),
    {
      [today]: empty(),
    },
  );
  const days = activeDays(log, [
    game("g", "A", "B", [], { date: NOW - 2 * DAY }),
  ]);
  assert.equal(streak(days, NOW), 4);
  assert.equal(streak(activeDays(log, []), NOW), 2);
  // A day without work only ends the run the day after.
  assert.equal(streak(activeDays(log, []), NOW + DAY), 2);
  assert.equal(streak(activeDays(log, []), NOW + 2 * DAY), 0);
  const first = plan({
    today: empty(),
    slips: 0,
    lines: 0,
    dueLines: 0,
    endgame: { id: "queen", title: "Queen and king" },
  });
  assert.deepEqual(
    first.map((s) => [s.id, s.done, s.goal]),
    [
      ["puzzles", 0, 10],
      ["openings", 0, 1],
      ["endgames", 0, 1],
      ["game", 0, 1],
    ],
  );
  assert.match(first[1].title, /first opening line/);
  const busy = plan({
    today: {
      ...empty(),
      puzzles: 14,
      fixes: 2,
      endgames: 1,
      openings: 1,
      reviews: 2,
    },
    slips: 9,
    lines: 6,
    dueLines: 1,
  });
  assert.deepEqual(
    busy.map((s) => [s.id, s.done, s.goal]),
    [
      ["puzzles", 10, 10],
      ["fixes", 2, 5],
      ["openings", 1, 2],
      ["endgames", 1, 1],
      ["game", 1, 1],
    ],
  );
  // Lines that are all learned and not due need nothing today.
  assert.ok(
    !plan({
      today: empty(),
      slips: 0,
      lines: 4,
      dueLines: 0,
    }).some((s) => s.id === "openings"),
  );
});
test("advice follows the weakest part of the student's own games", () => {
  // White plays well for forty half-moves and badly in the endgame.
  const rows = Array.from({ length: 60 }, (_, i) =>
    i % 2
      ? row(i, { best: at(i > 40 ? 420 : -30) })
      : row(i, i >= 40 ? { loss: 0.25, label: "Mistake" } : {}),
  );
  const match = { bot: "fox", side: "White" as const, result: "1-0" };
  const items = ["a", "b", "c"].map((id, n) =>
    game(id, "You", "Ember", rows, { match, date: NOW + n }),
  );
  const games = played(items, "");
  assert.equal(games.length, 3);
  assert.ok(games.every((g) => g.white && g.score === 1));
  const parts = byPhase(games);
  assert.deepEqual(
    parts.map((p) => p.phase),
    ["Opening", "Middlegame", "Endgame"],
  );
  assert.ok(
    parts[0].accuracy! > parts[2].accuracy! + 20,
    JSON.stringify(parts),
  );
  assert.equal(form(games).games, 3);
  const tip = advice(games, fresh(), 0);
  assert.deepEqual(tip.go, { room: "endgames" });
  assert.match(tip.text, /endgame accuracy is \d+, against \d+ in the opening/);
  // Black's games are not the student's here.
  assert.equal(played([game("x", "A", "B", rows)], "").length, 0);
  // With no games, puzzles say where the trouble is.
  const weak = { ...fresh(), themes: { fork: [1, 7], pin: [6, 1] } };
  assert.deepEqual(advice([], weak as never, 0).go, {
    room: "puzzles",
    theme: "fork",
  });
  assert.deepEqual(advice([], fresh(), 3).go, {
    room: "puzzles",
    mode: "mistakes",
  });
  assert.deepEqual(advice([], fresh(), 0).go, { room: "bots" });
});
