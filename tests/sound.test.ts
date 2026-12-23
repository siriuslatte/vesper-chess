import test from "node:test";
import assert from "node:assert/strict";
import { makePiece } from "chessops/fen";
import { INITIAL_FEN, play, position, replay } from "../src/game";
import { heard, listener, lowTime, soundOf } from "../src/hear";
import { clocks } from "../src/match";
import { planned } from "../src/premove";
import { readVolume } from "../src/sound";
import { sounds, tone } from "../src/tones";
const loudest = (x: Float32Array) =>
  x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
/** Share of the energy above a pitch, by a plain Fourier sum. */
function bright(x: Float32Array, rate: number, above: number) {
  let all = 0,
    high = 0;
  for (let hz = 60; hz < 9000; hz += 40) {
    let re = 0,
      im = 0;
    for (let i = 0; i < x.length; i++) {
      const w = (2 * Math.PI * hz * i) / rate;
      re += x[i] * Math.cos(w);
      im += x[i] * Math.sin(w);
    }
    const e = re * re + im * im;
    all += e;
    if (hz > above) high += e;
  }
  return high / all;
}
test("every sound is short, quiet and begins and ends in silence", () => {
  for (const kind of sounds)
    for (const rate of [44100, 48000, 96000])
      for (const seed of [1, 2, 77, 1234567]) {
        const x = tone(kind, seed, rate),
          what = kind + " " + seed + " at " + rate,
          top = loudest(x);
        assert.ok(x.every(Number.isFinite), what);
        assert.ok(top > 0.15 && top < 0.7, what + " peaks at " + top);
        const seconds = x.length / rate;
        assert.ok(
          seconds > 0.08 && seconds < (kind === "end" ? 1.8 : 0.9),
          what + " lasts " + seconds,
        );
        // A jump at either end would be a click.
        const edge = Math.round(rate / 10000);
        assert.ok(
          loudest(x.slice(0, edge)) < top * 0.05,
          what + " starts hard",
        );
        assert.ok(loudest(x.slice(-edge)) < 0.001, what + " ends hard");
        assert.equal(Math.abs(x.at(-1)!), 0, what);
        // Nor does it drift off to one side.
        const mean = x.reduce((s, v) => s + v, 0) / x.length;
        assert.ok(Math.abs(mean) < 0.001, what);
      }
});
test("a knock is wood, not a beep: low, and gone in a moment", () => {
  for (const kind of ["move", "capture", "castle"] as const) {
    const x = tone(kind, 5),
      from = kind === "move" ? 0.07 : 0.2;
    assert.ok(loudest(x.slice(from * 48000)) < loudest(x) * 0.1, kind);
  }
  for (const kind of sounds)
    assert.ok(bright(tone(kind, 9, 24000), 24000, 4000) < 0.05, kind);
});
test("no two knocks are the same, and one seed always gives the same", () => {
  assert.deepEqual(tone("move", 3), tone("move", 3));
  assert.notDeepEqual(tone("move", 3), tone("move", 4));
});
const squares = (p: ReturnType<typeof position>) =>
  new Map([...p.board].map(([n, k]) => [n, makePiece(k)]));
/** What a move sounds like, then the way back and a jump over it. */
function listen(fen: string, move: string) {
  const p = position(fen),
    before = squares(p);
  play(p, move);
  const now = squares(p);
  assert.deepEqual(
    heard(now, before, undefined, false),
    { kind: "move", soft: true },
    "A step back is soft",
  );
  return heard(before, now, move, p.isCheck());
}
test("a step forward sounds like its move", () => {
  assert.deepEqual(listen(INITIAL_FEN, "e2e4"), { kind: "move" });
  assert.deepEqual(
    listen(
      "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
      "e4d5",
    ),
    { kind: "capture" },
  );
  // En passant: the pawn that goes stood on another square.
  assert.deepEqual(
    listen(
      "rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3",
      "e5f6",
    ),
    { kind: "capture" },
  );
  const castle = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
  assert.deepEqual(listen(castle, "e1g1"), { kind: "castle" });
  assert.deepEqual(listen(castle, "e1c1"), { kind: "castle" });
  assert.deepEqual(listen("8/P6k/8/8/8/8/8/K7 w - - 0 1", "a7a8n"), {
    kind: "promote",
  });
  assert.deepEqual(listen("7k/8/8/8/8/8/8/K6R b - - 0 1", "h8g8"), {
    kind: "move",
  });
  assert.deepEqual(listen("6k1/8/8/8/8/8/8/K6R w - - 0 1", "h1g1"), {
    kind: "check",
  });
});
test("a jump and a step back are one soft knock", () => {
  const p = position(INITIAL_FEN),
    all = [squares(p)],
    line = ["e2e4", "e7e5", "g1f3", "b8c6"];
  for (const m of line) {
    play(p, m);
    all.push(squares(p));
  }
  const soft = { kind: "move", soft: true };
  assert.deepEqual(heard(all[0], all[4], line[3]), soft);
  assert.deepEqual(heard(all[4], all[0], undefined), soft);
  // One step back shows the move before, which is not the one that changed.
  assert.deepEqual(heard(all[4], all[3], line[2]), soft);
  assert.deepEqual(heard(all[2], all[4], line[3]), soft);
});
test("a clock is low under ten seconds, in bullet under a tenth", () => {
  const low = Object.fromEntries(clocks.map((c, i) => [c.name, lowTime(i)]));
  assert.equal(low["No timer"], 0);
  assert.equal(low["1 min"], 6000);
  assert.equal(low["2 + 1"], 12000);
  assert.equal(low["3 + 2"], 10000);
  assert.equal(low["60 min"], 10000);
});
test("the volume is on by default and survives being switched off", () => {
  assert.deepEqual(readVolume(null), { on: true, level: 70 });
  assert.deepEqual(readVolume("35"), { on: true, level: 35 });
  assert.deepEqual(readVolume("off"), { on: false, level: 70 });
  assert.deepEqual(readVolume("off 20"), { on: false, level: 20 });
  assert.deepEqual(readVolume("999"), { on: true, level: 100 });
  assert.deepEqual(readVolume("junk"), { on: true, level: 70 });
});
test("a premove sounds like the move it is", () => {
  const p = position("r3k2r/8/8/3p4/4P3/8/8/R3K2R w KQkq - 0 1");
  assert.equal(soundOf(p, "e4d5"), "capture");
  assert.equal(soundOf(p, "e1g1"), "castle");
  assert.equal(soundOf(p, "e4e5"), "move");
  assert.equal(soundOf(p, "a1a8"), "check");
  // The position itself stays as it was.
  assert.equal(p.turn, "white");
});
test("a premove does not hide the sound of the opponent's move", () => {
  /** Plays the moves with premoves on the board, as a bot game shows them. */
  const follow = (
    moves: string,
    ...shown: [ahead: string[], more: string][]
  ) => {
    const all = moves.split(" "),
      listen = listener();
    return shown.map(([ahead, more]) => {
      if (more) all.push(more);
      const { p } = replay({ fen: INITIAL_FEN, moves: all });
      return listen(planned(p, ahead).board, p.board, all.at(-1), p.isCheck());
    });
  };
  const soft = { kind: "move", soft: true };
  // A recapture is lined up, and it comes.
  assert.deepEqual(
    follow(
      "e2e4 e7e5 d2d4 a7a6 c2c3 b7b6 a2a3",
      [[], ""],
      [["c3d4"], ""],
      [["c3d4"], "e5d4"],
      // The board shows this one already.
      [[], "c3d4"],
      [[], "f8b4"],
    ),
    [undefined, soft, { kind: "capture" }, undefined, { kind: "check" }],
  );
  // The very piece that was lined up is taken.
  assert.deepEqual(
    follow(
      "e2e4 e7e5 d2d4 a7a6 a2a3",
      [["d4e5"], ""],
      [["d4e5"], "e5d4"],
      [[], ""],
    ),
    [undefined, { kind: "capture" }, soft],
  );
  // Without premoves it is what the board shows.
  const p = position(INITIAL_FEN),
    listen = listener();
  assert.equal(listen(p.board, p.board), undefined);
  play(p, "e2e4");
  assert.deepEqual(listen(p.board, p.board, "e2e4"), { kind: "move" });
});
