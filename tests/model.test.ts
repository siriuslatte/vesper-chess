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
  play,
} from "../src/game";
import {
  quality,
  accuracy,
  ep,
  average,
  facts,
  obvious,
  review,
} from "../src/review";
import { along, defaults, display, type Ask, type Info } from "../src/shared";
import { measure } from "../src/accuracy";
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
test("accuracy falls as moves get worse", () => {
  // One side loses `drops` centipawns per move, the other answers perfectly.
  const game = (...drops: number[]) =>
    drops.flatMap((d, n) => [
      { i: 2 * n, white: true, best: { cp: 0 }, actual: { cp: -d } },
      { i: 2 * n + 1, white: false, best: { cp: d }, actual: { cp: d } },
    ]);
  const white = (r: { white: boolean }) => r.white;
  assert.ok(accuracy(game(0, 0, 0, 0, 0, 0), white) > 95);
  assert.equal(average([], white), "—");
  let last = 101;
  for (const d of [0, 60, 110, 180, 300, 900]) {
    const x = accuracy(game(0, d, 0, d, 20, d), white);
    assert.ok(x <= last, d + " " + x);
    last = x;
  }
  assert.ok(last < 35, String(last));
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
  // The deeper look counts three quarters.
  assert.ok(Math.abs(both - (0.75 * a + 0.25 * b)) < 1e-9, String(both));
  // A review with one look reads as before.
  assert.equal(accuracy(deep, white), a);
});
test("tell sacrifices from trades, check line-supported tactical facts", () => {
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
  // A rook for a defended knight, whether or not a bishop wins the pawn back.
  for (const [fen, line] of [
    ["6k1/8/4p3/3n4/8/8/6B1/3R2K1", "d1d5 e6d5 g2d5 g8h8 d5e4"],
    ["6k1/8/4p3/3n4/8/4QN2/8/3R2K1", "d1d5 e6d5 e3e6 g8h8 f3g5"],
  ])
    assert.equal(offered(fen + " w - - 0 1", line), true, fen);
  // A rook for a defended rook is a trade.
  assert.equal(
    offered("6k1/8/4p3/3r4/8/8/6B1/3R2K1 w - - 0 1", "d1d5 e6d5 g2d5"),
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
});
test("moves anyone finds", () => {
  // A queen that nobody defends, and a rook taken by a knight.
  assert.ok(obvious(position("4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1"), "d1d5"));
  assert.ok(obvious(position("4k3/8/2p5/3r4/8/4N3/8/4K3 w - - 0 1"), "e3d5"));
  // A knight for a defended knight is a trade, and a quiet move is neither.
  assert.ok(!obvious(position("4k3/8/2p5/3n4/8/4N3/8/4K3 w - - 0 1"), "e3d5"));
  assert.ok(!obvious(position("4k3/8/2p5/3n4/8/4N3/8/4K3 w - - 0 1"), "e3g4"));
  // Promoting to a queen.
  assert.ok(obvious(position("8/4P1k1/8/8/8/8/8/4K3 w - - 0 1"), "e7e8q"));
  assert.ok(!obvious(position("8/4P1k1/8/8/8/8/8/4K3 w - - 0 1"), "e7e8n"));
  // One of a few ways out of a check can still be hard to find.
  assert.ok(!obvious(position("6k1/8/8/8/8/8/6PP/3r2K1 w - - 0 1"), "g1f2"));
});
test("a game drawn by repetition is reviewed to its last move", async () => {
  // An engine that answers at once, and refuses a finished game like ours.
  const ask: Ask = async (q) => {
    const at = q.root.moves.reduce(
        (all, m) => {
          const next = all.at(-1)!.clone();
          play(next, m);
          return [...all, next];
        },
        [position(q.root.fen)],
      ),
      end = terminal(at.at(-1)!, at);
    if (end && !q.continuation) throw Error("Position ended: " + end);
    const lines = (q.only ? [q.only] : legal(at.at(-1)!).slice(0, q.pv)).map(
      (m) => ({ pv: [m], cp: 10, depth: 9, tb: 0, nodes: 1000 }),
    );
    return { lines, cached: false, info: {} as Info };
  };
  const g = parseGames(
    "1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2",
  )[0];
  const rows = await review(
    g,
    new Set(),
    { ...defaults, preset: "Max" },
    ask,
    () => {},
  );
  assert.equal(rows.length, 8);
  assert.ok(rows.every((r) => r.refined && r.label));
});
test("a mate comes closer with every move on the board", () => {
  const line = { depth: 9, nodes: 1, tb: 0, pv: [] as string[] },
    left = (mate: number, n?: number) => along({ ...line, mate }, n).mate;
  // The first move is the mover's own, so the mover's mate counts it.
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((n) => left(3, n)),
    [3, 2, 2, 1, 1],
  );
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((n) => left(-3, n)),
    [-3, -3, -2, -2, -1],
  );
  assert.equal(left(6), 5);
  assert.equal(left(-2), -2);
  // The mate itself is told by the board.
  assert.equal(left(1), 1);
  assert.equal(along({ ...line, cp: 40 }).cp, 40);
});
test("what a move costs counts the best answer", () => {
  const cost = (fen: string, line: string) =>
    facts(position(fen), line.split(" ")).cost;
  // The knight goes where a pawn takes it.
  assert.equal(cost("6k1/8/2p5/8/8/2N5/8/6K1 w - - 0 1", "c3d5 c6d5"), 3);
  // An even trade of knights costs nothing.
  assert.equal(cost("6k1/8/2p5/3n4/8/2N5/8/6K1 w - - 0 1", "c3d5 c6d5"), 0);
  // The answer takes something else and nothing takes back.
  assert.equal(cost("3r2k1/8/8/8/8/8/3B4/6K1 w - - 0 1", "g1h1 d8d2"), 3);
});
test("the app computes the accuracy the network was trained to give", () => {
  const known = JSON.parse(
    readFileSync("tests/fixtures/accuracy.json", "utf8"),
  );
  assert.ok(known.length > 5);
  for (const g of known)
    assert.ok(
      Math.abs(measure(g.moves) - g.accuracy) < 0.05,
      measure(g.moves) + " is not " + g.accuracy,
    );
});
