import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parseGames,
  mainTrace,
  makePgn,
  trace,
  branch,
  legal,
  position,
  terminal,
  INITIAL_FEN,
  demo,
} from "../src/game";
import {
  quality,
  accuracy,
  ep,
  average,
  facts,
  obvious,
  classify,
  rated,
  theory,
  type Row,
} from "../src/review";
import { defaults, display } from "../src/shared";
import { parseInfo } from "../src/engine";
export const annotated =
  '[Event "Nested"]\n[White "A"]\n[Black "B"]\n[WhiteElo "1830"]\n\n1. e4 {[%clk 0:04:58]} e5 (1...c5 $1 {Sicilian} 2.Nf3 (2.Nc3 Nc6) d6) 2.Nf3 *';
test("preserve headers, nested variations, clocks and NAGs", () => {
  const games = parseGames(annotated + "\n\n" + demo);
  assert.equal(games.length, 2);
  const g = parseGames(makePgn(games[0]))[0];
  assert.equal(g.headers.get("WhiteElo"), "1830");
  const t = trace(g, [0, 1, 1, 0]);
  assert.deepEqual(t.root.moves, ["e2e4", "c7c5", "b1c3", "b8c6"]);
  assert.deepEqual(t.nodes[1].data.nags, [1]);
  assert.match(t.nodes[0].data.comments![0], /clk/);
  assert.equal(t.nodes[1].data.comments![0], "Sicilian");
  assert.deepEqual(branch(g, [0], "e7e6"), [0, 2]);
  assert.equal(mainTrace(g).root.moves[1], "e7e5");
  for (const x of [
    "1. e4 e5 2. Ra6",
    "1. e4 gibberish",
    "1. e4 (1. d4",
    "{}",
    "invalid",
  ])
    assert.throws(() => parseGames(x));
});
test("special moves and setup validation", () => {
  const line = (s: string) => mainTrace(parseGames(s)[0]);
  assert.equal(line(demo).root.moves[22], "e1c1");
  assert.equal(line("1. e4 a6 2. e5 d5 3. exd6 *").p.board.get(35), undefined);
  assert.equal(
    line('[FEN "8/8/8/8/8/k7/4p3/6K1 b - - 0 20"]\n\n20...e1=N *').root
      .moves[0],
    "e2e1n",
  );
  const p = position("6k1/P7/8/8/8/8/8/6K1 w - - 0 1");
  assert.equal(legal(p).filter((m) => m.startsWith("a7")).length, 4);
  for (const fen of [
    INITIAL_FEN.replace(" - ", " e6 "),
    "7k/8/8/8/8/8/8/K7 w K - 0 1",
    "7k/8/8/8/8/8/8/8 w - - 0 1",
  ])
    assert.throws(() => position(fen));
  const draw = line("1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2");
  assert.equal(terminal(draw.p, draw.history), "Threefold repetition");
  assert.equal(
    terminal(position("7k/5K2/6Q1/8/8/8/8/8 b - - 0 1"), []),
    "Stalemate",
  );
});
test("expected points, boundaries, exact scores only and perspective", () => {
  assert.deepEqual(
    [
      -0.02, 0, 0.0001, 0.02, 0.020001, 0.05, 0.050001, 0.1, 0.100001, 0.2,
      0.200001,
    ].map((v) => quality(v, defaults.cuts)),
    [
      "Best",
      "Best",
      "Excellent",
      "Excellent",
      "Good",
      "Good",
      "Inaccuracy",
      "Inaccuracy",
      "Mistake",
      "Mistake",
      "Blunder",
    ],
  );
  const x = parseInfo(
    "info depth 15 score cp 132 wdl 700 200 100 nodes 800 pv e2e4",
  )!;
  // Human odds: a pawn helps, five pawns nearly decide.
  assert.equal(ep({ ...x, cp: 0 }), 0.5);
  assert.ok(Math.abs(ep({ ...x, cp: 100 }) - 0.5695) < 0.002);
  assert.ok(ep({ ...x, cp: 500 }) > 0.8);
  assert.equal(ep({ ...x, cp: 240 }) + ep({ ...x, cp: -240 }), 1);
  assert.equal(display(x, false), "−1.32");
  assert.equal(ep({ ...x, mate: -3 }, "lc"), 0);
  assert.equal(display({ ...x, mate: -3 }, false), "+M3");
  assert.equal(ep({ ...x, cp: 20000, tb: 1 }, "sf"), 1);
  for (const bound of ["lowerbound", "upperbound"])
    assert.equal(
      parseInfo("info score cp 11 " + bound + " pv a2a3"),
      undefined,
    );
});
test("accuracy and game rating fall together as moves get worse", () => {
  // One side loses `drops` centipawns per move, the other answers perfectly.
  const game = (...drops: number[]) =>
    drops.flatMap((d, n) => [
      { i: 2 * n, white: true, best: { cp: 0 }, actual: { cp: -d } },
      { i: 2 * n + 1, white: false, best: { cp: d }, actual: { cp: d } },
    ]);
  const white = (r: { white: boolean }) => r.white;
  assert.ok(accuracy(game(0, 0, 0, 0, 0, 0), white) > 95);
  assert.equal(average([], white), "—");
  assert.equal(rated(game(0, 0, 0, 0), white), "—");
  let last = 101,
    level = 9999;
  for (const d of [0, 60, 110, 180, 300, 900]) {
    const rows = game(0, d, 0, d, 20, d),
      x = accuracy(rows, white),
      r = Number(rated(rows, white));
    assert.ok(x <= last && r <= level, d + " " + x + " " + r);
    assert.ok(r >= 100 && r <= 3200 && r % 50 === 0, String(r));
    [last, level] = [x, r];
  }
  // A dreadful short game of a stranger still says little about them.
  assert.ok(last < 35 && level < 900, last + " " + level);
  const moves = (loss: number, n = 30) => game(...Array(n).fill(loss)),
    at = (known?: number, rows = moves(40)) =>
      Number(rated(rows, white, known));
  // Of a stranger it is the rating of players whose games look like this one.
  assert.ok(at() >= 1100 && at() <= 1800, String(at()));
  // With a known rating the game is compared with the games of equally rated
  // players. The same game is a good day for a beginner and a poor one for a
  // master, and it stays near the rating: one game is no proof of another level.
  assert.ok(at(500) > 500 && at(2400) < 2400, at(500) + " " + at(2400));
  assert.ok(at(500) < at(1500) && at(1500) < at(2400));
  assert.ok(Math.abs(at(1500) - 1500) <= 300, String(at(1500)));
  // Better moves show more and worse moves less, whatever is known.
  for (const known of [undefined, 500, 1500, 2400]) {
    assert.ok(at(known, moves(0)) > at(known), String(known));
    assert.ok(at(known) > at(known, moves(250)), String(known));
  }
  assert.ok(at(500, moves(250)) >= 100);
  // Eight moves of theory show no level at all.
  assert.equal(
    rated(
      game(...Array(8).fill(0)).map((r) => ({ ...r, label: "Book" })),
      white,
      1500,
    ),
    "—",
  );
  // A longer game counts for more.
  assert.ok(at(500, moves(0, 70)) > at(500, moves(0, 8)));
  // A move without an alternative does not count.
  const rows = game(0, 900, 0, 0, 0, 0).map((r) => ({
    ...r,
    forced: r.i === 2,
  }));
  assert.ok(accuracy(rows, white) > 90);
});
test("the accuracy table never rewards giving away more", () => {
  for (const before of [-900, -400, -100, 0, 100, 400, 900]) {
    let last = Infinity;
    for (let d = 0; d < 1500; d += 25) {
      const rows = [
        {
          i: 20,
          white: true,
          best: { cp: before },
          actual: { cp: before - d },
        },
      ];
      const x = accuracy(rows, () => true);
      assert.ok(x <= last + 4, before + " " + d);
      last = x;
    }
  }
});
test("accuracy is read from both looks at a move", () => {
  // The deeper look finds nothing wrong, the first look saw 150 lost a move.
  const rows = Array.from({ length: 12 }, (_, n) => [
    {
      i: 2 * n,
      white: true,
      best: { cp: 0 },
      actual: { cp: 0 },
      first: { best: { cp: 0 }, actual: { cp: -150 } },
    },
    {
      i: 2 * n + 1,
      white: false,
      best: { cp: 0 },
      actual: { cp: 0 },
      first: { best: { cp: 150 }, actual: { cp: 150 } },
    },
  ]).flat();
  const white = (r: { white: boolean }) => r.white,
    deep = rows.map(({ first, ...r }) => r),
    quick = rows.map(({ first, ...r }) => ({ ...r, ...first }));
  const [a, b, both] = [deep, quick, rows].map((x) => accuracy(x, white));
  assert.ok(a > b + 20, a + " " + b);
  assert.ok(Math.abs(both - (a + b) / 2) < 1e-9, String(both));
  // A review with one look reads as before.
  assert.equal(accuracy(deep, white), a);
  const level = (x: typeof deep) => Number(rated(x, white));
  assert.ok(level(deep) > level(rows) && level(rows) > level(quick));
});
test("a worse move never raises the game rating", () => {
  // Twenty fair moves, then one that gives away more and more.
  const fair = Array.from({ length: 20 }, (_, n) => [
    { i: 2 * n, white: true, best: { cp: 0 }, actual: { cp: -30 } },
    { i: 2 * n + 1, white: false, best: { cp: 30 }, actual: { cp: 30 } },
  ]).flat();
  for (const known of [undefined, 600, 1800])
    for (const before of [-600, -200, 0, 200, 600]) {
      let last = Infinity;
      for (let d = 0; d <= 1200; d += 50) {
        const rows = [
          ...fair,
          {
            i: 40,
            white: true,
            best: { cp: before },
            actual: { cp: before - d },
          },
          {
            i: 41,
            white: false,
            best: { cp: d - before },
            actual: { cp: d - before },
          },
        ];
        const r = Number(rated(rows, (x) => x.white, known));
        assert.ok(r <= last, known + " " + before + " " + d + ": " + r);
        last = r;
      }
    }
});
test("popular moves count as book beyond the named lines", () => {
  const g = parseGames("1. e4 e5 2. Nf3 Nc6 3. Nc3 Bc5 4. Qe2 *")[0];
  const read = (f: string) => readFileSync("assets/" + f, "utf8");
  const book = Array.from("abcde", (k) => read(k + ".tsv")).join("\n");
  const n = theory(g, book, JSON.parse(read("replies.json")));
  assert.equal(n, 6);
});
test("reject pseudo-sacrifices, check line-supported tactical facts", () => {
  assert.equal(
    facts(position("6k1/5ppp/8/3p4/8/8/8/3Q2K1 w - - 0 1"), ["d1d5"]).sac,
    false,
  );
  assert.ok(
    facts(
      position("4k3/8/8/8/8/8/3r4/4R1K1 w - - 0 1".replace("4R1K1", "3R2K1")),
      ["d1e1"],
    ).tags.length === 0,
  );
  const offered = (fen: string, line: string) =>
    facts(position(fen), line.split(" ")).sac;
  // A rook for a knight, and the material is taken straight back: a trade.
  assert.equal(
    offered(
      "6k1/8/4p3/3n4/8/8/6B1/3R2K1 w - - 0 1",
      "d1d5 e6d5 g2d5 g8h8 d5e4",
    ),
    false,
  );
  // Nothing can take back, and an attack comes first: a sacrifice, whatever
  // comes back later.
  assert.equal(
    offered(
      "6k1/8/4p3/3n4/8/4QN2/8/3R2K1 w - - 0 1",
      "d1d5 e6d5 e3e6 g8h8 f3g5",
    ),
    true,
  );
  // With a bishop that could take back on d5 it costs one point, not two.
  assert.equal(
    offered(
      "6k1/8/4p3/3n4/8/1B2Q3/8/3R2K1 w - - 0 1",
      "d1d5 e6d5 e3d4 g8h8 b3d5",
    ),
    false,
  );
  // A rook that is defended is not on offer, also when the engine's line
  // waits two checks before it takes back.
  assert.equal(
    offered(
      "r3k2r/ppp2ppp/4p3/5N2/8/5Q2/PqP2PPP/R2R2K1 w kq - 0 16",
      "a1b1 b2b1 f5g7 e8f8 g7e6",
    ),
    false,
  );
  const f = facts(position("4k3/8/8/8/8/8/4n3/3R3K w - - 0 1"), ["d1e1"]);
  assert.match(f.tags.join(), /Pin/);
  const row = {
    refined: true,
    actual: { pv: ["e2e4"] },
    best: { pv: ["e2e4"] },
    second: {},
    gap: 0.05,
    a: 0.99,
    b: 1,
    loss: 0,
  } as Row;
  assert.notEqual(
    classify(row, undefined, false, 1500, defaults, true),
    "Brilliant",
  );
  assert.equal(
    classify(
      { ...row, loss: 0.07, threat: row.best },
      undefined,
      false,
      1500,
      defaults,
      false,
    ),
    "Tricky",
  );
  assert.equal(
    classify(
      { ...row, a: 0.4, b: 0.9, loss: 0.5 },
      { ...row, b: 0.5, loss: 0.4 },
      false,
      1500,
      defaults,
      false,
    ),
    "Miss",
  );
});
test("Brilliant and Great follow the published wording", () => {
  const row = {
    refined: true,
    phase: "Middlegame",
    actual: { pv: ["e2e4"] },
    best: { pv: ["e2e4"] },
    second: {},
    gap: 0.2,
    a: 0.6,
    b: 0.6,
    loss: 0,
  } as Row;
  const label = (r: Partial<Row>, sac = false, prev?: Partial<Row>) =>
    classify(
      { ...row, ...r } as Row,
      prev && ({ ...row, ...prev } as Row),
      false,
      1500,
      defaults,
      sac,
    );
  // The only good move is Great. With another good move it is Best.
  assert.equal(label({}), "Great");
  assert.equal(label({ gap: 0.05 }), "Best");
  assert.equal(label({ a: 0.9, b: 0.9 }), "Best");
  // A move anyone finds is no find, and neither is a recapture.
  assert.equal(label({ easy: true }), "Best");
  assert.equal(label({ routine: true }), "Best");
  // Making the opponent pay for a mistake: not won before it, won after.
  const pays = { a: 0.9, b: 0.9, gap: 0.15 };
  assert.equal(label(pays, false, { b: 0.5, loss: 0.3 }), "Great");
  assert.equal(label(pays, false, { b: 0.2, loss: 0.3 }), "Best");
  assert.equal(label(pays, false, { b: 0.5, loss: 0.02 }), "Best");
  assert.equal(
    label({ ...pays, easy: true }, false, { b: 0.5, loss: 0.3 }),
    "Best",
  );
  // A sound sacrifice is Brilliant, also as one of several good moves and
  // when it is nearly the best one.
  assert.equal(label({ gap: 0 }, true), "Brilliant");
  assert.equal(
    label(
      { actual: { pv: ["g1f3"] } as Row["actual"], loss: 0.015, a: 0.585 },
      true,
    ),
    "Brilliant",
  );
  assert.notEqual(
    label(
      { actual: { pv: ["g1f3"] } as Row["actual"], loss: 0.04, a: 0.56 },
      true,
    ),
    "Brilliant",
  );
  // Not from a position that was won anyway, and not into a bad one.
  assert.notEqual(label({ a: 0.97, b: 0.97, gap: 0.03 }, true), "Brilliant");
  assert.notEqual(label({ a: 0.4, b: 0.4 }, true), "Brilliant");
  // In the endgame it has to be the only good move.
  assert.notEqual(label({ phase: "Endgame", gap: 0.03 }, true), "Brilliant");
  assert.equal(label({ phase: "Endgame", gap: 0.2 }, true), "Brilliant");
});
test("moves anyone finds", () => {
  // A queen that nobody defends, and a rook taken by a knight.
  assert.ok(obvious(position("4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1"), "d1d5"));
  assert.ok(obvious(position("4k3/8/2p5/3r4/8/4N3/8/4K3 w - - 0 1"), "e3d5"));
  // A knight for a defended knight is a trade, and a quiet move is neither.
  assert.ok(!obvious(position("4k3/8/2p5/3n4/8/4N3/8/4K3 w - - 0 1"), "e3d5"));
  assert.ok(!obvious(position("4k3/8/2p5/3n4/8/4N3/8/4K3 w - - 0 1"), "e3g4"));
  // Promoting to a queen, and the one way out of a check.
  assert.ok(obvious(position("8/4P1k1/8/8/8/8/8/4K3 w - - 0 1"), "e7e8q"));
  assert.ok(!obvious(position("8/4P1k1/8/8/8/8/8/4K3 w - - 0 1"), "e7e8n"));
  assert.ok(obvious(position("6k1/8/8/8/8/8/6PP/3r2K1 w - - 0 1"), "g1f2"));
  // A check with five answers still asks for a choice.
  assert.ok(
    !obvious(position("4k3/8/8/8/1b6/8/PPP1PPPP/RNBQKBNR w KQ - 0 1"), "c2c3"),
  );
});
