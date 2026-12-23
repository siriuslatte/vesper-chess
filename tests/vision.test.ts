import test from "node:test";
import assert from "node:assert/strict";
import { knightAttacks } from "chessops/attacks";
import { parseSquare } from "chessops/util";
import { legal, play, position, sq } from "../src/game";
import { dice } from "../src/tones";
import {
  guard,
  heat,
  hop,
  hopsTo,
  invent,
  isLight,
  levels,
  nextLevel,
  nextSquare,
  points,
  questions,
  readSight,
  scored,
  seek,
  slowest,
  story,
  timed,
  trip,
  type Run,
} from "../src/vision";
const at = (s: string) => parseSquare(s)!;
test("what was saved comes back, and damage does no harm", () => {
  const empty = readSight(null);
  assert.deepEqual(empty, {
    best: {},
    recent: {},
    level: 3,
    look: "white",
    squares: {},
  });
  for (const text of ["", "{", "[]", "null", "7", '{"squares":5,"recent":3}'])
    assert.deepEqual(readSight(text), empty, text);
  const s = timed(
    scored(scored(empty, "squares", 18), "squares", 12),
    "c4",
    2100,
  );
  assert.deepEqual(readSight(JSON.stringify(s)), s);
  assert.equal(s.best.squares, 18);
  assert.deepEqual(s.recent.squares, [18, 12]);
  assert.deepEqual(
    readSight(
      '{"level":99,"look":"up","best":{"colors":-4,"knight":"x"},"squares":{"z9":[1,2],"a1":[0,5],"b2":[3,1500]}}',
    ),
    { ...empty, level: levels.high, squares: { b2: [3, 1500] } },
  );
});
test("only the latest twenty rounds are kept", () => {
  let s = readSight(null);
  for (let i = 1; i <= 25; i++) s = scored(s, "colors", i);
  assert.equal(s.recent.colors!.length, 20);
  assert.equal(s.recent.colors![0], 6);
  assert.equal(s.best.colors, 25);
});
test("a guess costs a point, and nobody starts from below zero", () => {
  const wrong = [false, false, false];
  assert.equal(points([], true), 0);
  assert.equal(points([true, true, false, true], true), 2);
  assert.equal(points([true, true, false, true], false), 3);
  // Three misses first do not have to be made good.
  assert.equal(points([...wrong, true, true], true), 2);
  assert.equal(points(wrong, true), 0);
});
test("the map warms up where the student searches", () => {
  let s = readSight(null);
  assert.deepEqual(heat(s), {}, "Nothing to compare yet");
  for (const k of ["a1", "b1", "c1", "d1", "e1", "f1", "g1"])
    s = timed(s, k, 1000);
  assert.deepEqual(heat(s), {});
  s = timed(s, "h8", 4000);
  assert.equal(heat(s).h8, 1);
  assert.equal(heat(s).a1, 0.5);
  assert.deepEqual(slowest(s), [], "One look is not enough for a number");
  s = timed(timed(s, "h8", 2000), "a1", 800);
  assert.deepEqual(slowest(s), [
    { square: "h8", ms: 3000 },
    { square: "a1", ms: 900 },
  ]);
  // The slow square comes up more often than a quick one.
  const chance = dice(4),
    seen: Record<string, number> = {};
  for (let i = 0; i < 6000; i++) {
    const k = nextSquare(s, ["b1"], chance);
    seen[k] = (seen[k] || 0) + 1;
  }
  assert.equal(seen.b1, undefined, "Never the same square twice in a row");
  assert.equal(Object.keys(seen).length, 63);
  assert.ok(seen.h8 > seen.a1 * 1.5);
});
test("a1 is dark and its neighbors are light", () => {
  assert.equal(isLight("a1"), false);
  assert.equal(isLight("h1"), true);
  assert.equal(isLight("e4"), true);
  assert.equal(isLight("d4"), false);
  assert.equal([..."abcdefgh"].filter((f) => isLight(f + 3)).length, 4);
});
test("the knight counts its hops and keeps off the pawns", () => {
  const corner = { from: 0, to: at("h8"), pawns: [], color: "white", hops: 6 };
  assert.equal(hopsTo(corner as never).get(0), 6);
  const t = {
    from: at("b1"),
    to: at("d5"),
    pawns: [at("d4")],
    color: "white" as const,
    hops: 2,
  };
  assert.equal(guard(t, at("c3")), at("d4"), "A black pawn hits downward");
  assert.equal(guard(t, at("c5")), undefined);
  assert.deepEqual(hop(t, at("b1"), at("c3")), {
    result: "taken",
    pawn: at("d4"),
  });
  assert.equal(hop(t, at("b1"), at("b3")).result, "no");
  assert.equal(hop(t, at("b1"), at("a3")).result, "closer");
  assert.equal(hop(t, at("c7"), at("d5")).result, "there");
  assert.equal(hop(t, at("c7"), at("a8")).result, "detour");
  // Seen from the other side the pawns are white and hit upward.
  assert.equal(guard({ ...t, color: "black" }, at("c5")), at("d4"));
});
test("every trip has the length it says, and there is always a way", () => {
  const chance = dice(11);
  for (let done = 0; done < 220; done++) {
    const t = trip(done % 30, done % 2 ? "white" : "black", chance),
      far = hopsTo(t);
    assert.equal(far.get(t.from), t.hops);
    assert.ok(t.hops >= 2 && t.hops <= 4);
    if (done % 30 < 6) assert.equal(t.pawns.length, 0);
    let n = t.from;
    for (let i = 0; i < t.hops; i++) {
      const next = [...knightAttacks(n)].find((m) =>
        ["closer", "there"].includes(hop(t, n, m).result),
      );
      assert.ok(next !== undefined, "Stuck on " + sq(n));
      n = next;
    }
    assert.equal(n, t.to);
  }
});
/** Plays the moves again and looks at the answer with other eyes. */
function verify(run: Run, ask: ReturnType<typeof questions>[number]) {
  const p = run.history[0].clone();
  run.ucis.forEach((m, i) => assert.equal(play(p, m), run.sans[i]));
  const me = p.turn,
    foe = me === "white" ? "black" : "white",
    moves = legal(p),
    after = (m: string) => {
      const q = p.clone();
      play(q, m);
      return q;
    };
  const name = ask.text.match(/(white|black) (\w+)/),
    piece = p.board.get(at(ask.answer.slice(0, 2)));
  assert.ok(piece, "Something stands on the square of the answer");
  if (ask.kind === "find") {
    assert.deepEqual([piece.color, piece.role], name!.slice(1));
    assert.equal(p.board.pieces(piece.color, piece.role).size(), 1);
  } else if (ask.kind === "take") {
    assert.equal(piece.color, foe);
    const taken = moves.filter((m) => {
      const q = after(m);
      return q.board[foe].size() < p.board[foe].size();
    });
    assert.ok(taken.length);
    for (const m of taken) assert.equal(m.slice(2, 4), ask.answer);
  } else if (ask.kind === "check") {
    assert.ok(p.isCheck());
    assert.equal(p.ctx().checkers.singleSquare(), at(ask.answer));
  } else if (ask.kind === "hit") {
    assert.notEqual(piece.color, name![1]);
    // Take the attacker away and nothing attacks the piece any more.
    const target = p.board
        .pieces(name![1] as "white", name![2] as "queen")
        .singleSquare()!,
      board = p.board.clone();
    const hits = (b: typeof board) =>
      p.kingAttackers(target, piece.color, b.occupied).intersect(b.occupied);
    assert.deepEqual([...hits(board)], [at(ask.answer)]);
  } else {
    assert.equal(piece.color, me);
    const good = moves.filter((m) =>
      ask.kind === "mate" ? after(m).isCheckmate() : after(m).isCheck(),
    );
    assert.deepEqual(good, [ask.answer]);
  }
}
test("games to follow are real, and every question has one right answer", () => {
  const chance = dice(2026),
    kinds = new Set<string>();
  for (const level of [2, 3, 5, 9, 14, levels.high])
    for (let i = 0; i < 6; i++) {
      const s = story(level, chance, [...kinds].slice(-2));
      assert.equal(s.sans.length, level);
      assert.equal(s.history.length, level + 1);
      if (level < 4) assert.ok(s.history[0].board.occupied.size() <= 9);
      // The square that was named last would only have to be read.
      if (level > 2)
        assert.notEqual(s.ask.answer, s.ucis.at(-1)!.slice(2, 4), s.ask.text);
      verify(s, s.ask);
      kinds.add(s.ask.kind);
    }
  assert.ok(kinds.size >= 5, "Different kinds of questions: " + [...kinds]);
});
test("looking for a game takes breaks and finds the same one", () => {
  const job = seek(3, dice(8)),
    all = [];
  do all.push(job.next());
  while (!all.at(-1)!.done);
  assert.deepEqual(all.at(-1)!.value, story(3, dice(8)));
  assert.ok(all.length > 1, "It stopped for breath");
});
test("all questions that could be asked are right, not only the chosen", () => {
  const chance = dice(7);
  for (let i = 0; i < 3; i++) {
    const g = invent(chance);
    for (let n = 4; n < g.history.length; n += 3) {
      const run = {
        history: g.history.slice(n - 4, n + 1),
        ucis: g.ucis.slice(n - 4, n),
        sans: g.sans.slice(n - 4, n),
      };
      for (const ask of questions(run)) verify(run, ask);
    }
  }
});
test("the question is about what happened, not about the last word", () => {
  const p = position("4k3/8/8/8/8/8/4P3/Q3K2r w - - 0 1");
  // The king is in check from the rook, which has not moved.
  const [check] = questions({ history: [p], ucis: [], sans: [] }).filter(
    (a) => a.kind === "check",
  );
  assert.deepEqual(check, {
    kind: "check",
    answer: "h1",
    text: "White is in check. Where from?",
  });
});
test("games get longer with success and shorter without it", () => {
  assert.equal(nextLevel(3, true), 4);
  assert.equal(nextLevel(3, false), 2);
  assert.equal(nextLevel(levels.low, false), levels.low);
  assert.equal(nextLevel(levels.high, true), levels.high);
});
