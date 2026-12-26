import test from "node:test";
import assert from "node:assert/strict";
import { material } from "../src/explain";
import { play, position } from "../src/game";
import { isOwn, over, ownEndgames, type Own } from "../src/own-endgames";
import { lessons } from "../src/endings";
import type { Report } from "../src/review";
import type { Line } from "../src/shared";
import { season, STUDENT } from "./season";
const games = season();
test("a won endgame that slipped comes back to be won", () => {
  const list = ownEndgames(games, STUDENT);
  assert.ok(list.length >= 1);
  for (const l of list) {
    const s = games.find((x) => x.id === l.study)!,
      row = s.report!.rows.find((r) => r.i === l.ply)!,
      p = position(l.fen);
    assert.ok(isOwn(l));
    assert.equal(p.turn, l.side);
    assert.equal(row.phase, "Endgame");
    assert.equal(row.white, l.side === "white");
    if (l.goal === "win") assert.ok((row.best.cp ?? 9999) >= 300);
    assert.equal(l.lead, material(p, l.side));
    // Nothing is over before it began.
    assert.equal(over(l, p, [p], 0), undefined);
  }
  assert.equal(new Set(list.map((l) => l.study)).size, list.length);
  assert.ok(!lessons.some(isOwn));
  assert.deepEqual(ownEndgames([], STUDENT), []);
  // Whose game it was has to be known.
  const unknown = games.filter((s) => !s.own && !s.match);
  assert.deepEqual(ownEndgames(unknown, ""), []);
});
const line = (cp: number): Line => ({
  pv: ["d6d5"],
  cp,
  depth: 20,
  tb: 0,
  nodes: 1,
});
/** The same game with other scores in its endgame. */
function changed(edit: (r: Report) => void, end?: string) {
  const s = structuredClone(games.find((x) => x.id === "season-24")!);
  if (end) s.pgn = s.pgn.replaceAll("1/2-1/2", end);
  edit(s.report!);
  return ownEndgames([s], STUDENT);
}
test("drawn endgames that were lost, and won ones that never ended", () => {
  const level = line(0),
    [held] = changed((r) => {
      for (const x of r.rows)
        if (x.phase === "Endgame") x.best = x.actual = level;
      const row = r.rows.find(
        (x) =>
          x.phase === "Endgame" &&
          !x.white &&
          !x.forced &&
          x.refined &&
          !x.uncertain,
      )!;
      row.actual = line(-600);
    });
  assert.equal(held.goal, "draw");
  assert.match(held.idea, /draw/);
  const win = line(500),
    all = (r: Report) => {
      for (const x of r.rows)
        if (x.phase === "Endgame") x.best = x.actual = win;
    };
  assert.match(changed(all)[0].idea, /but the game was drawn/);
  assert.match(changed(all, "1-0")[0].idea, /but the game was lost/);
  // Won in the end: nothing to do again.
  assert.deepEqual(changed(all, "0-1"), []);
});
test("a win counts once the lead is large and nothing hangs", () => {
  const own = (fen: string): Own => ({
    id: "own:x:40",
    group: "Your games",
    title: "Against Birch",
    level: 2,
    fen,
    side: "white",
    goal: "win",
    idea: "",
    study: "x",
    ply: 40,
    lead: material(position(fen), "white"),
  });
  const after = (fen: string, m: string) => {
    const l = own(fen),
      p = position(fen),
      start = p.clone();
    play(p, m);
    return over(l, p, [start, p], 1);
  };
  // A new queen, with a black pawn left.
  assert.equal(after("8/P5k1/8/8/8/6p1/8/6K1 w - - 0 1", "a7a8q"), "done");
  // The same queen where a rook can take it.
  assert.equal(after("r7/1P4k1/8/8/8/8/6P1/6K1 w - - 0 1", "b7b8q"), undefined);
  // One more pawn is not yet a won game.
  assert.equal(
    after("8/5k2/8/3p4/8/2N5/5PP1/6K1 w - - 0 1", "c3d5"),
    undefined,
  );
  // Stalemate throws it away.
  assert.equal(after("7k/8/6K1/8/8/8/8/5Q2 w - - 0 1", "f1f7"), "failed");
});
