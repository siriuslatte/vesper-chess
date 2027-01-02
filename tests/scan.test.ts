import test from "node:test";
import assert from "node:assert/strict";
import { exchange, loose, worth } from "../src/explain";
import { position } from "../src/game";
import { sideOf } from "../src/mistakes";
import type { Puzzle } from "../src/online";
import {
  cases,
  finished,
  fits,
  hanging,
  LENGTH,
  readScan,
  session,
  shown,
  spots,
  verdict,
  why,
} from "../src/scan";
import { after } from "../src/sense";
import { season, STUDENT } from "./season";
/** Always the same dice, so that a failure can be repeated. */
function dice(seed = 7) {
  let x = seed;
  return () => (x = (x * 16807) % 2147483647) / 2147483647;
}
const games = season();
test("every piece that hangs is found, and nothing else is claimed", () => {
  const of = (fen: string) => hanging(position(fen));
  // A free knight. With a guard it is safe from the rook.
  assert.deepEqual(of("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1"), [35]);
  assert.deepEqual(of("4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1"), []);
  // A pawn that falls as well makes the question unclear.
  assert.equal(of("4k3/p7/8/3n4/8/8/8/R2RK3 w - - 0 1"), undefined);
  // So does a check, in which not everything can be taken.
  assert.equal(of("4k3/8/8/3n4/8/8/4r3/3RK3 w - - 0 1"), undefined);
});
test("a round takes its positions from the student's own games", () => {
  const list = spots(games, STUDENT, [], dice());
  assert.equal(list.length, 40);
  assert.ok(list.every((x) => x.study));
  assert.equal(new Set(list.map((x) => x.id)).size, 40);
  for (const x of list) {
    assert.ok(x.hangs.length >= 1 && x.hangs.length <= 4);
    assert.ok(!x.p.isCheck());
    assert.equal(
      x.side,
      sideOf(
        games.find((s) => s.id === x.study)!,
        STUDENT,
      ),
    );
    const all = [...loose(x.p, "white"), ...loose(x.p, "black")];
    assert.deepEqual([...x.hangs].sort(), all.map((l) => l.s).sort());
  }
  // Three of one game at the most.
  for (const s of games)
    assert.ok(list.filter((x) => x.study === s.id).length <= 3);
});
test("without enough games the famous ones fill the round", () => {
  const none = spots([], "", [], dice());
  assert.ok(none.length >= 30, String(none.length));
  assert.ok(none.every((x) => !x.study));
  const some = spots(games.slice(0, 2), STUDENT, [], dice());
  assert.ok(some[0].study);
  assert.ok(some.length >= 30 && some.some((x) => !x.study));
  // What was shown lately comes last, or not at all.
  const first = spots(games.slice(0, 2), STUDENT, [], dice()),
    seen = first.slice(0, 6).map((x) => x.id),
    then = spots(games.slice(0, 2), STUDENT, seen, dice(3));
  assert.ok(!then.slice(0, 10).some((x) => seen.includes(x.id)));
});
test("the coach says why a piece hangs, and why another does not", () => {
  const free = position("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1");
  assert.equal(
    why(free, 35, "white"),
    "Their knight on d5 has no guard, and your rook on d1 attacks it.",
  );
  assert.equal(why(free, 3, "white"), "Nothing attacks your rook on d1.");
  assert.equal(
    why(position("4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1"), 35, "white"),
    "Their knight on d5 is guarded well enough.",
  );
  for (const x of spots(games, STUDENT, [], dice(5)))
    for (const s of x.hangs) {
      const text = why(x.p, s, x.side),
        foe = x.p.board.getColor(s) === "white" ? "black" : "white",
        hits = x.p.kingAttackers(s, foe, x.p.board.occupied),
        guards = x.p.kingAttackers(
          s,
          x.p.board.getColor(s)!,
          x.p.board.occupied,
        );
      assert.ok(hits.nonEmpty());
      assert.match(text, /^(Your|Their) \w+ on [a-h][1-8] .+\.$/);
      if (/has no guard/.test(text)) assert.ok(guards.isEmpty(), text);
      if (/worth more/.test(text))
        assert.ok(
          [...hits].some(
            (h) => worth[x.p.board.getRole(h)!] < worth[x.p.board.getRole(s)!],
          ),
          text,
        );
    }
});
test("quiet positions are quiet, and tactics win something", () => {
  const all = cases(games, STUDENT),
    quiet = all.filter((x) => !x.tactic),
    sharp = all.filter((x) => x.tactic);
  assert.ok(quiet.length > 20 && sharp.length > 5);
  for (const x of all) {
    const p = after(position(x.puzzle.fen), x.puzzle.moves[0]),
      row = games
        .find((s) => s.id === x.study)!
        .report!.rows.find((r) => r.i === x.ply)!;
    assert.equal(row.best.pv[0], x.puzzle.moves[1]);
    if (x.tactic) {
      assert.ok(row.gap >= 0.15);
      continue;
    }
    assert.ok(!p.isCheck());
    assert.ok(row.best.mate === undefined && Math.abs(row.best.cp!) <= 150);
    // Nothing that could simply be taken.
    for (const s of p.board[p.turn === "white" ? "black" : "white"])
      if (p.board.getRole(s) !== "king") assert.ok(exchange(p, s) < 2);
    assert.match(
      verdict(x),
      /^Nothing to win here\. .+ are about equally good\.$/,
    );
  }
  for (const x of sharp) assert.match(verdict(x), /^[A-Z].+\.$/i);
});
test("the coach does not say the same twice", () => {
  const said = (fen: string, moves: string[], themes: string[] = []) =>
    verdict({
      id: "x",
      puzzle: { id: "x", fen, moves, rating: 1000, themes },
      tactic: true,
      set: true,
    });
  assert.equal(
    said("1r4k1/5ppp/8/8/8/8/5PPP/4R1K1 b - - 0 1", ["b8b2", "e1e8"]),
    "Re8# delivers checkmate.",
  );
  const pawn = said(
    "6k1/2p2ppp/8/8/5B2/8/5PPP/6K1 b - - 0 1",
    ["g7g6", "f4c7"],
    ["hangingPiece"],
  );
  assert.match(pawn, /^Bxc7 wins a pawn\. Hanging piece: /);
});
const set: Puzzle[] = Array.from({ length: 9 }, (_, i) => ({
  id: "set" + i,
  fen: "2q5/kp4p1/p6p/P1b5/3n2P1/8/3BQP1P/R5K1 w - - 0 29",
  moves: ["e2c4", "d4f3", "g1g2", "f3d2"],
  rating: 1200,
  themes: ["fork"],
}));
test("a session mixes both kinds so that nobody can guess", () => {
  const own = cases(games, STUDENT),
    shares = new Set<number>();
  for (let i = 1; i < 30; i++) {
    const list = session(own, set, [], dice(i * 97))!;
    assert.equal(list.length, LENGTH);
    assert.equal(new Set(list.map((x) => x.id)).size, LENGTH);
    const quiet = list.filter((x) => !x.tactic).length;
    assert.ok(quiet >= 4 && quiet <= 6);
    shares.add(quiet);
  }
  assert.ok(shares.size > 1);
  assert.equal(session([], set), undefined);
  // Without internet and without a stock the own tactics have to do.
  assert.ok(session(own, [], [], dice()));
  assert.ok(!fits({ ...set[0], themes: ["equality"] }));
});
test("results are kept, and a damaged save is an empty one", () => {
  let k = readScan(null);
  k = finished(finished(k, "hangs", 12), "hangs", 9);
  k = shown(shown(shown(k, "a"), "b"), "a");
  assert.deepEqual(k, {
    best: { hangs: 12 },
    recent: { hangs: [12, 9] },
    seen: ["b", "a"],
  });
  assert.deepEqual(readScan(JSON.stringify(k)), k);
  const empty = { best: {}, recent: {}, seen: [] };
  assert.deepEqual(readScan("{"), empty);
  assert.deepEqual(
    readScan('{"best":{"hangs":-1},"recent":{"tactic":3},"seen":[1]}'),
    empty,
  );
});
