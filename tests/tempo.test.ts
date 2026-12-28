import assert from "node:assert/strict";
import test from "node:test";
import { advance, clocks, newMatch, type Match } from "../src/match";
import { mirrorAt, rivalById, rivals } from "../src/rivals";
import { LONGEST, tempo } from "../src/tempo";

const game = (moves: string[], clock = 0): Match =>
  moves.reduce((m, u) => advance(m, u, 0), newMatch("koala", "White", clock));
const koala = rivalById("koala"),
  flat = { top: 10, picked: 10 },
  half = () => 0.5;
test("nobody waits longer than two seconds for a move", () => {
  const m = game(["e2e4"]);
  for (const b of [...rivals, mirrorAt(1000)])
    for (const r of [0, 0.5, 0.999])
      for (const mood of [undefined, flat, { top: -900, picked: -900 }]) {
        const t = tempo(b, m, "e7e5", 1e9, mood, flat, () => r);
        assert.ok(t >= 60 && t <= LONGEST, b.name + " " + t);
      }
});
test("it answers from memory fast and takes its time when the game turns", () => {
  const quiet = game(["e2e4", "e7e5", "g1f3"]),
    book = tempo(koala, quiet, "b8c6", 0, undefined, undefined, half),
    usual = tempo(koala, quiet, "b8c6", 0, flat, flat, half),
    turned = tempo(
      koala,
      quiet,
      "b8c6",
      0,
      { top: 200, picked: 200 },
      flat,
      half,
    );
  assert.ok(book < usual && usual < turned, [book, usual, turned].join(" "));
  // Taking back on the same square needs no thought.
  const taken = game(["e2e4", "d7d5", "e4d5"]);
  assert.ok(tempo(koala, taken, "d8d5", 0, flat, flat, half) < usual);
  // Saffron sprints, Indigo does not.
  assert.ok(
    tempo(rivalById("cat"), quiet, "b8c6", 0, flat, flat, half) < usual,
  );
});
test("it hurries when its clock runs low", () => {
  const five = clocks.findIndex((c) => c.name === "5 min"),
    m = game(["e2e4", "e7e5", "g1f3"], five),
    at = (left: number) => tempo(koala, m, "b8c6", left, flat, flat, half);
  assert.ok(at(20000) < at(280000));
  assert.ok(at(3000) <= 60);
  assert.ok(at(12000) <= 200);
});
