// The same with the real engine: famous games, reviewed from a move earlier.
import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { Pool, pathsAt } from "../src/engine";
import { explain } from "../src/explain";
import { mainTrace, parseGames } from "../src/game";
import { given, review } from "../src/review";
import { defaults, type Config } from "../src/shared";
const c: Config = { ...defaults, threads: 1, preset: "Balanced" };
test("queens left to be taken in famous games are Brilliant", async () => {
  const pool = new Pool(pathsAt(resolve("engines")), "");
  try {
    for (const [fen, moves, square] of [
      // Byrne against Fischer, New York 1956.
      [
        "r3r1k1/pp3pbp/1qp3p1/2B5/2BP2b1/Q1n2N2/P4PPP/3RK2R w K - 2 17",
        "17. Kf1 Be6 18. Bxb6",
        "b6",
      ],
      // Rotlewi against Rubinstein, Lodz 1907.
      [
        "2rr2k1/1b3ppp/pb2p3/1p2P3/1P2BPnq/P1N5/1B2Q1PP/R4R1K w - - 5 22",
        "22. g3 Rxc3 23. gxh4",
        "h4",
      ],
    ]) {
      const game = parseGames('[FEN "' + fen + '"]\n\n' + moves + " *")[0];
      const rows = await review(
        game,
        new Set(),
        c,
        (x) => pool.search(x, c),
        () => {},
      );
      const row = rows[1];
      assert.equal(row.label, "Brilliant", moves);
      assert.equal(given(row), square);
      assert.ok(row.tags.includes("Sound sacrifice on " + square));
      assert.match(
        explain(mainTrace(game).history[1], row).why,
        new RegExp("queen on " + square + " to be taken"),
      );
      // The other side takes a queen, and that is no sacrifice.
      assert.ok(rows.every((r, i) => i === 1 || r.label !== "Brilliant"));
    }
  } finally {
    pool.close();
  }
});
