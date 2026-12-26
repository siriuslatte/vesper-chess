import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, existsSync } from "node:fs";
import { Pool, pathsAt, parallel } from "../src/engine";
import { parseGames, INITIAL_FEN, mainTrace } from "../src/game";
import { review } from "../src/review";
import { defaults, type Config, type Query } from "../src/shared";
const paths = pathsAt(resolve("engines"));
const c: Config = { ...defaults, threads: 1, preset: "Balanced" };
const q: Query = {
  root: { fen: INITIAL_FEN, moves: [] },
  engine: "sf",
  budget: 18000,
  pv: 2,
};
const tactic = '[FEN "2kr3r/pp1n1ppp/2p5/5q2/2B2B2/5Q2/8/6K1 w - - 0 1"]\n\n';
test("real NNUE review, sound and unsound queen offers, only defense, missed mate and blunder", async () => {
  const pool = new Pool(paths, "");
  const run = (raw: string) =>
    review(
      parseGames(raw)[0],
      new Set(),
      c,
      (x) => pool.search(x, c),
      () => {},
    );
  try {
    const rows = await run(tactic + "1. Qxc6+ bxc6 2. Ba6# 1-0");
    assert.equal(rows[0].label, "Brilliant");
    assert.equal(rows[0].best.mate, 2);
    assert.equal(rows[1].forced, true);
    assert.equal(rows[2].actual.mate, 1);
    // A move that was looked at twice keeps the scores of its first look.
    assert.ok(rows[0].refined && rows[0].first?.best.mate === 2);
    assert.ok(rows.every((r) => r.refined === !!r.first));
    // Morphy's finish, reviewed from the move before the queen offer.
    const opera = await run(
      '[FEN "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16"]\n\n16. Qb8+ Nxb8 17. Rd8# 1-0',
    );
    assert.equal(opera[0].label, "Brilliant");
    assert.equal(opera[2].label, "Best");
    // Letting a mate go is a Miss, even when it gives the queen away.
    const [bad] = await run(tactic + "1. Qd5 *");
    assert.equal(bad.label, "Miss");
    assert.ok(bad.tags.some((t) => t.startsWith("Missed mate")));
    const fools = await run("1. f3 e5 2. g4 Qh4# 0-1");
    assert.equal(fools[2].label, "Blunder");
    assert.equal(fools[3].white, false);
    assert.equal(fools[3].actual.mate, 1);
    assert.equal(fools[2].actual.mate, -1);
    for (const raw of [
      '[FEN "8/8/8/8/8/k7/4p3/6K1 b - - 0 20"]\n\n20...e1=Q *',
      "1. e4 a6 2. e5 d5 3. exd6 *",
      "1. e4 e5 2. Nf3 Nf6 3. Bc4 Bc5 4. O-O *",
    ]) {
      const r = await run(raw);
      assert.equal(
        r.at(-1)?.actual.pv[0],
        mainTrace(parseGames(raw)[0]).root.moves.at(-1),
      );
    }
  } finally {
    pool.close();
  }
});
test("a review survives a game with too few pieces left to mate", async () => {
  const pool = new Pool(paths, ""),
    quick: Config = { ...c, preset: "Quick" },
    bishop = '[FEN "5b2/8/8/8/1PK5/8/5k2/8 b - - 0 60"]\n\n60... Bxb4 ';
  try {
    for (const [raw, moves] of [
      // The last pawn falls, and the king could take back.
      ['[FEN "8/8/8/5K2/8/8/pk6/2N5 w - - 0 60"]\n\n60. Nxa2 1/2-1/2', 1],
      [bishop + "1/2-1/2", 1],
      // The players went on all the same.
      [bishop + "61. Kxb4 Ke3 1/2-1/2", 3],
    ] as const) {
      const rows = await review(
        parseGames(raw)[0],
        new Set(),
        quick,
        (x) => pool.search(x, quick),
        () => {},
        (engine, id, work) => pool.chain(engine, id, work, quick),
      );
      assert.equal(rows.length, moves);
      assert.ok(rows.every((r) => r.label && r.label !== "Brilliant"));
    }
    // Without a legal move there is nothing to look at.
    for (const [fen, end] of [
      ["7k/5Q2/6K1/8/8/8/8/8 b - - 0 60", /Stalemate/],
      ["R6k/8/6K1/8/8/8/8/8 b - - 0 60", /Checkmate/],
    ] as const)
      await assert.rejects(
        pool.search({ ...q, root: { fen, moves: [] }, continuation: true }, c),
        end,
      );
  } finally {
    pool.close();
  }
});
test("abort, restart after death, disk cache, history keys and constrained search", async () => {
  const dir = mkdtempSync(tmpdir() + "\\vesper-test-");
  let pool = new Pool(paths, dir);
  try {
    assert.equal((await pool.search(q, c)).cached, false);
    const control = new AbortController();
    const running = pool.search(
      { ...q, budget: 5000000 },
      c,
      false,
      control.signal,
    );
    setTimeout(() => control.abort(), 25);
    await assert.rejects(running, /Canceled/);
    assert.equal((await pool.search(q, c)).cached, true);
    pool.close();
    pool = new Pool(paths, dir);
    assert.ok((await pool.search(q, c)).cached);
    const alt = await pool.search({ ...q, only: "a2a3" }, c);
    assert.equal(alt.cached, false);
    assert.equal(alt.lines[0].pv[0], "a2a3");
    const cycle = ["g1f3", "g8f6", "f3g1", "f6g8"];
    assert.equal(
      (await pool.search({ ...q, root: { ...q.root, moves: cycle } }, c))
        .cached,
      false,
    );
    await assert.rejects(
      pool.search(
        { ...q, root: { ...q.root, moves: [...cycle, ...cycle] } },
        c,
      ),
      /Threefold/,
    );
  } finally {
    pool.close();
  }
});
test("engine processes go when nobody needs them, and come back", async () => {
  const pool = new Pool(paths, "", 300);
  try {
    const first = await pool.search(q, c);
    assert.equal(pool.running, 1);
    await new Promise((ok) => setTimeout(ok, 1500));
    assert.equal(pool.running, 0);
    const second = await pool.search(q, c);
    assert.deepEqual(second.lines, first.lines);
    assert.deepEqual(second.info, first.info);
  } finally {
    pool.close();
  }
});
test("reviews repeat exactly with any number of parallel searches", async () => {
  const raw =
    "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 *";
  const runs = [];
  for (const threads of [1, 4, 4]) {
    const cfg: Config = { ...defaults, preset: "Balanced", threads };
    const pool = new Pool(paths, "");
    try {
      // Unrelated earlier work must not influence the scores either.
      if (threads === 1) await pool.search({ ...q, budget: 60000 }, cfg);
      runs.push(
        (
          await review(
            parseGames(raw)[0],
            new Set(),
            cfg,
            (x) => pool.search(x, cfg),
            () => {},
            (engine, id, work) => pool.chain(engine, id, work, cfg),
          )
        ).map((r) => [r.label, r.loss, r.best, r.actual]),
      );
    } finally {
      pool.close();
    }
  }
  assert.deepEqual(runs[1], runs[0]);
  assert.deepEqual(runs[2], runs[0]);
});
test("a chain remembers, repeats exactly, and comes back from the disk", async () => {
  const dir = mkdtempSync(tmpdir() + "\\vesper-chain-"),
    root = (n: number) => ({
      fen: INITIAL_FEN,
      moves: ["e2e4", "e7e5", "g1f3", "b8c6"].slice(0, n),
    });
  // From the last position to the first, as a review goes.
  const run = (pool: Pool) =>
    pool.chain(
      "sf",
      "test",
      async (ask) => {
        const out = [];
        for (const n of [4, 3, 2, 3])
          out.push(await ask({ ...q, root: root(n) }));
        return out;
      },
      c,
    );
  let pool = new Pool(paths, dir);
  try {
    const first = await run(pool);
    // The same question twice in a chain is searched once.
    assert.deepEqual(
      first.map((x) => x.cached),
      [false, false, false, true],
    );
    // The first search of a chain is like any other, the next ones know more.
    const alone = await pool.search({ ...q, root: root(4) }, c);
    assert.deepEqual(first[0].lines, alone.lines);
    assert.notDeepEqual(
      first[1].lines,
      (await pool.search({ ...q, root: root(3) }, c)).lines,
    );
    const kept = await run(pool);
    assert.ok(kept.every((x) => x.cached));
    assert.deepEqual(
      kept.map((x) => x.lines),
      first.map((x) => x.lines),
    );
    pool.close();
    pool = new Pool(paths, "");
    assert.deepEqual(
      (await run(pool)).map((x) => x.lines),
      first.map((x) => x.lines),
    );
  } finally {
    pool.close();
  }
});
test("what the player waits for does not queue behind a review", async () => {
  const pool = new Pool(paths, ""),
    long = new AbortController();
  try {
    const review = pool.chain(
      "sf",
      "long",
      (ask) => ask({ ...q, budget: 500000000 }),
      c,
      { signal: long.signal },
    );
    review.catch(() => {});
    assert.ok((await pool.search(q, c, true)).lines.length);
    long.abort();
    await assert.rejects(review, /Canceled/);
  } finally {
    pool.close();
  }
});
test("a small PC runs fewer searches side by side, and refuses none", () => {
  assert.equal(parallel(8, 12), 8);
  assert.equal(parallel(1, 12), 1);
  // The trainers ask for four. A PC with two processors gives them two.
  assert.equal(parallel(4, 2), 2);
  assert.equal(parallel(8, 1), 1);
  assert.equal(parallel(4, 0), 1);
});
test("a canceled parallel review stops and the next one still works", async () => {
  const pool = new Pool(paths, "");
  const game = parseGames("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *")[0];
  const cfg: Config = { ...defaults, threads: 4 };
  const control = new AbortController();
  try {
    const run = review(
      game,
      new Set(),
      cfg,
      (x) => pool.search(x, cfg, false, control.signal),
      () => {},
    );
    setTimeout(() => control.abort(), 400);
    await assert.rejects(run, /Canceled/);
    const quick: Config = { ...cfg, preset: "Quick" };
    const rows = await review(
      game,
      new Set(),
      quick,
      (x) => pool.search(x, quick),
      () => {},
    );
    assert.equal(rows.length, 6);
  } finally {
    pool.close();
  }
});
test("missing GPU executable or network leaves CPU available", async () => {
  const bad = { ...paths, net: "missing.pb", lc: "missing.exe" };
  const pool = new Pool(bad, "");
  try {
    await assert.rejects(pool.search({ ...q, engine: "lc" }, c), /Missing Lc0/);
    bad.lc = paths.sf;
    await assert.rejects(
      pool.search({ ...q, engine: "lc" }, c),
      /Network file missing/,
    );
    assert.ok((await pool.search(q, c)).info.name.startsWith("Stockfish"));
  } finally {
    pool.close();
  }
});
test(
  "real Lc0 GPU, constrained root and hybrid verification",
  { skip: !existsSync(paths.lc) },
  async () => {
    const pool = new Pool(paths, "");
    try {
      const cfg: Config = { ...defaults, preset: "Quick", mode: "hybrid" };
      await pool.search({ ...q, engine: "lc", budget: 1536 }, cfg);
      const constrained = await pool.search(
        { ...q, engine: "lc", budget: 384, only: "f2f3" },
        cfg,
      );
      assert.equal(constrained.lines[0].pv[0], "f2f3");
      assert.ok(constrained.lines[0].nodes >= 384);
      assert.ok(constrained.lines[0].pv.length > 1);
      const rows = await review(
        parseGames("1. f3 e5 2. g4 Qh4# 0-1")[0],
        new Set(),
        cfg,
        (x) => pool.search(x, cfg),
        () => {},
      );
      assert.ok(
        rows.every(
          (r) =>
            r.engine === "lc" &&
            r.info.device &&
            r.info.backend === "cuda-fp16",
        ),
      );
      assert.equal(rows[2].actual.pv[0], "g2g4");
      assert.equal(rows[2].verification?.engine, "sf");
    } finally {
      pool.close();
    }
  },
);
test("Brilliant verifies a legal accepted line even when an equal defense declines", async () => {
  const fen = "2krn2r/pp1n1ppp/2p5/5q2/2B2B2/5Q2/8/6K1 w - - 0 1";
  const game = parseGames('[FEN "' + fen + '"]\n\n1. Qxc6+ *')[0];
  const pool = new Pool(paths, "");
  try {
    // Either reply leads to mate in one. Select the engine-verified blocking
    // defense in this tie to exercise the separate acceptance search.
    const block = (
      await pool.search(
        { ...q, root: { fen, moves: ["f3c6"] }, pv: 1, only: "e8c7" },
        c,
      )
    ).lines[0];
    assert.equal(block.mate, -1);
    let checked = false;
    const [row] = await review(
      game,
      new Set(),
      c,
      async (x) => {
        const search = await pool.search(x, c);
        if (x.only === "b7c6") checked = true;
        if (!x.root.moves.length && search.lines[0].mate === 2)
          search.lines[0].pv = ["f3c6", ...block.pv];
        return search;
      },
      () => {},
    );
    assert.ok(checked);
    assert.equal(row.label, "Brilliant");
    assert.deepEqual(row.acceptance, ["f3c6", "b7c6", "c4a6"]);
  } finally {
    pool.close();
  }
});
