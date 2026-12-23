import test from "node:test";
import assert from "node:assert/strict";
import { INITIAL_FEN, position } from "../src/game";
import { slips } from "../src/mistakes";
import { advice, played, type Played } from "../src/progress";
import type { Row } from "../src/review";
import { fresh, themeOf } from "../src/tactics";
import {
  cases,
  cause,
  examples,
  gain,
  invite,
  practice,
  training,
  trick,
  weaknesses,
} from "../src/weakness";
import { season, STUDENT } from "./season";
type Extra = Partial<Row> & { bestMate?: number; actualMate?: number };
const line = (moves: string, mate?: number) => ({
  pv: moves.split(" "),
  cp: 0,
  mate,
  depth: 20,
  tb: 0,
  nodes: 1,
});
/** A costly move: what was best, and what was played with what follows. */
const costly = (
  best: string,
  actual: string,
  { bestMate, actualMate, ...more }: Extra = {},
): Row => ({
  i: 0,
  white: true,
  engine: "sf",
  budget: 1,
  label: "Blunder",
  best: line(best, bestMate),
  actual: line(actual, actualMate),
  loss: 0.3,
  b: 0.55,
  a: 0.25,
  gap: 0,
  forced: false,
  uncertain: false,
  refined: true,
  phase: "Middlegame",
  tags: [],
  marks: [],
  info: { name: "", device: "", backend: "", network: "", id: "" },
  ...more,
});
const found = (fen: string, best: string, actual: string, more?: Extra) =>
  cause(position(fen), costly(best, actual, more));
/** Only the kind and the marked squares, in the order of the alphabet. */
const short = (...args: Parameters<typeof found>) => {
  const f = found(...args);
  return f && [f.kind, ...[...f.marks].sort()].join(" ");
};

test("a piece put where it is taken for nothing hangs", () => {
  const pawn = "4k3/8/3p4/8/8/5N2/8/4K3 w - - 0 1";
  assert.equal(short(pawn, "f3d4 e8e7 d4f5", "f3e5 d6e5 e1e2"), "hung e5");
  // A knight that takes back makes it an even trade.
  const even = "4k3/8/2n5/8/3P4/5N2/8/4K3 w - - 0 1";
  assert.equal(short(even, "e1e2 e8e7", "f3e5 c6e5 d4e5"), undefined);
  // Only a pawn is lost.
  const small = "4k3/8/3p4/8/8/8/4P3/4K3 w - - 0 1";
  assert.equal(short(small, "e2e3 e8e7", "e2e4 d6d5 e4d5 e8e7"), undefined);
});
test("a piece that falls whatever is played was not lost by this move", () => {
  // Both knights are attacked by a pawn. One of them is gone in any case.
  const fork = "4k3/8/8/4p3/3N1N2/8/8/4K3 w - - 0 1";
  assert.equal(short(fork, "d4c6 e5f4 e1e2", "e1e2 e5d4 f4d3"), undefined);
});
test("a rook for a guarded knight is a losing trade", () => {
  const bad = "4k3/8/3p4/4n3/8/8/8/4RK2 w - - 0 1";
  assert.equal(short(bad, "f1g2 e8d7 e1e3", "e1e5 d6e5 f1e2"), "trade e5");
  const fair = "4k3/8/3p4/4n3/8/6B1/8/5K2 w - - 0 1";
  assert.equal(short(fair, "f1g2 e8d7 g3f4", "g3e5 d6e5 f1e2"), undefined);
});
test("a quick mate is allowed or missed, a far one is neither", () => {
  const fool = "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2";
  const mated = found(fool, "e2e4 b8c6", "g2g4 d8h4", { actualMate: -1 });
  assert.deepEqual(
    [mated?.kind, mated?.theme, mated?.marks],
    ["mated", "mateIn1", ["e1"]],
  );
  // The engine sees a mate, but not in the few moves it shows.
  assert.equal(
    short(fool, "e2e4 b8c6", "a2a3 b8c6", { actualMate: -9 }),
    undefined,
  );
  const back = "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1";
  const more = { bestMate: 1, b: 1, a: 0.8, phase: "Endgame" };
  assert.equal(short(back, "e1e8", "h2h3 g7g6", more), "mate g8");
  // Another road to mate is no missed mate.
  assert.notEqual(
    found(back, "e1e8", "e1e7 h7h6 e7e8", { ...more, actualMate: 2 })?.kind,
    "mate",
  );
});
test("a free piece is missed only when it was really free", () => {
  const free = "4k3/8/8/3n4/8/1B6/7P/4K3 w - - 0 1";
  assert.equal(short(free, "b3d5 e8e7 e1e2", "h2h3 d5f6 e1e2"), "free d5");
  const guarded = "4k3/8/4p3/3n4/8/1B6/7P/4K3 w - - 0 1";
  assert.equal(short(guarded, "b3d5 e6d5 e1e2", "h2h3 d5f6 e1e2"), undefined);
  // The rook is guarded. It wins something, but nothing is free here.
  const rook = "4k3/2p5/3r4/8/2N5/8/7P/4K3 w - - 0 1";
  assert.equal(short(rook, "c4d6 c7d6 e1e2", "h2h3 d6d8 e1e2"), undefined);
  // Taken with the other piece, and one move later.
  const twice = "4k3/8/8/3n4/8/1BN5/7P/4K3 w - - 0 1";
  assert.equal(short(twice, "b3d5 e8e7", "c3d5 e8d7"), undefined);
  assert.equal(short(free, "b3d5 e8e7 e1e2", "h2h3 e8e7 b3d5 e7f8"), undefined);
});
test("forks, missed and walked into", () => {
  const royal = "r3k3/8/8/1N6/8/8/7P/4K3 w - - 0 1";
  assert.equal(
    short(royal, "b5c7 e8d7 c7a8 d7c6", "h2h3 a8a1 e1e2"),
    "fork a8 e8",
  );
  // The same check, but the king takes the knight.
  const covered = position("r2k4/8/8/1N6/8/8/7P/4K3 w - - 0 1");
  assert.equal(trick(covered, ["b5c7", "d8c7", "h2h3"]), undefined);
  // Two pieces attacked, both guarded and no better than the knight.
  const calm = position("4k3/2p1p3/1n3b2/8/8/2N5/8/4K3 w - - 0 1");
  assert.equal(trick(calm, ["c3d5", "e8d7", "d5b6"]), undefined);
  const walked = "4k3/8/8/8/1n6/8/7P/R3K3 w - - 0 1";
  assert.equal(
    short(walked, "e1d2 e8e7 a1a4", "h2h3 b4c2 e1d2 c2a1"),
    "forked a1 e1",
  );
});
test("pins, missed and walked into", () => {
  const pin = "4k3/8/8/4n3/8/8/7P/3R2K1 w - - 0 1";
  assert.equal(
    short(pin, "d1e1 e8d7 e1e5 d7d6", "h2h3 e5f7 d1e1"),
    "pin e5 e8",
  );
  // The king is not behind the knight.
  const beside = position("6k1/8/8/4n3/8/8/7P/3R2K1 w - - 0 1");
  assert.equal(trick(beside, ["d1e1", "g8f7", "e1e5"]), undefined);
  const walked = "3r2k1/8/8/8/4N3/8/7P/4K3 w - - 0 1";
  assert.equal(
    short(walked, "e1f2 g8f7 f2f3", "h2h3 d8e8 e1d2 e8e4 d2d3"),
    "pinned e1 e4",
  );
  // The queen goes to the very square on which the bishop pins it.
  const queen =
    "1r2k1nr/2qb2pp/5p2/p1bPp3/4P3/4Q3/PP3PPP/R1B1KBNR w KQk - 2 12";
  assert.equal(
    short(
      queen,
      "e3d3 f6f5 e4f5 g8f6",
      "e3c3 c5b4 g1e2 b4c3 e2c3 g8e7 a2a3 c7d6",
    ),
    "pinned c3 e1",
  );
  // The knight on e4 was pinned already, and only then attacked once more.
  const before = "4r1k1/8/8/8/4N3/7n/7P/4K3 w - - 0 1";
  assert.equal(short(before, "e1f1 g8f7", "e1e2 h3g5 e2e3 g5e4"), undefined);
});
test("skewers, missed and walked into", () => {
  const skewer = "4r3/8/8/4k3/8/8/7P/3R2K1 w - - 0 1";
  assert.equal(
    short(skewer, "d1e1 e5d6 e1e8 d6d7", "h2h3 e8e6 g1f2"),
    "skewer e5 e8",
  );
  // The king goes back to guard the rook, and rooks come off.
  const held = position("4r3/8/4k3/8/8/8/7P/3R2K1 w - - 0 1");
  assert.equal(trick(held, ["d1e1", "e6d7", "e1e8"]), undefined);
  const walked = "3r2k1/8/8/4K3/8/8/7P/4R3 w - - 0 1";
  assert.equal(
    short(walked, "e1e3 g8f7 h2h3", "h2h3 d8e8 e5d4 e8e1 d4d3"),
    "skewered e1 e5",
  );
});
test("discovered attacks, missed and walked into", () => {
  const open = "3q2k1/5ppp/8/8/8/3B4/5PPP/3R2K1 w - - 0 1";
  assert.equal(
    short(open, "d3h7 g8h7 d1d8 h7g6", "h2h3 d8f6 d3e4"),
    "discovery d8",
  );
  // The queen leaves in time, and the bishop has only won a pawn.
  assert.equal(trick(position(open), ["d3c4", "d8f6", "c4f7"]), undefined);
  const walked = "3r2k1/5ppp/3b4/8/8/8/P2Q1PPP/6K1 w - - 0 1";
  assert.equal(
    short(walked, "d2e2 g7g6 h2h3", "a2a3 d6h2 g1h2 d8d2"),
    "hit d2",
  );
});
test("a pawn move next to the king that lets a check in", () => {
  const king = "3q1rk1/pppppppp/8/8/8/8/PPPPPPPP/3Q1RK1 w - - 0 1";
  assert.equal(short(king, "d2d3 d7d6", "f2f4 e7e5 f4e5 d8h4"), undefined);
  const shield = "3q1rk1/ppp2ppp/8/8/8/8/PPP2PPP/3Q1RK1 w - - 0 1";
  assert.equal(
    short(shield, "d1e2 f8e8", "f2f4 d8d4 d1d4 g7g6"),
    // The queen on d4 gives check on the line the pawn stood on.
    "king g1",
  );
  // Taken with check, on the file it stood on. That is a pawn, not a shield.
  const lone = "8/7k/3q4/8/8/8/3Q2P1/6K1 w - - 0 1";
  assert.equal(short(lone, "d2e2 h7h6", "g2g3 d6g3 d2g2 g3d3"), undefined);
  // The check comes from the same square, but the pawn that moved was far off.
  const other = "3q1rk1/ppp2ppp/8/8/8/8/PPP3PP/3Q1RK1 w - - 0 1";
  assert.equal(short(other, "d1e2 f8e8", "a2a3 d8d4 d1d4 g7g6"), undefined);
});
test("what is left is named by where it went wrong", () => {
  const pawns = "4k3/8/8/4p3/4P3/8/8/4K3 w - - 0 1";
  const slip = found(pawns, "e1e2 e8e7", "e1d1 e8d7", { phase: "Endgame" });
  assert.deepEqual([slip?.kind, slip?.theme], ["endgame", "pawnEndgame"]);
  assert.equal(
    found(INITIAL_FEN, "e2e4 e7e5", "f2f3 e7e5", { phase: "Opening" })?.kind,
    "opening",
  );
  const more = "r2q1rk1/ppp2ppp/8/8/8/8/PPP2PPP/R2Q1RK1 w - - 0 15";
  const quiet = (b: number, a: number) =>
    found(more, "d1e2 a7a6", "a2a3 a7a6", { b, a })?.kind;
  assert.equal(quiet(0.92, 0.5), "won");
  assert.equal(quiet(0.92, 0.75), undefined);
  assert.equal(quiet(0.6, 0.4), undefined);
});
test("a line that never gets quiet proves nothing", () => {
  const p = position("4k3/8/3p4/4n3/8/8/8/4RK2 w - - 0 1");
  assert.equal(gain(p, ["e1e5", "d6e5"]), -2);
  assert.equal(gain(p, ["e1e5"]), undefined);
});

/** A game in which the piece on f3 is given away, or in which nothing is. */
const hang = (id: string, bad: boolean, loss = 0.3): Played => ({
  id,
  date: 0,
  white: true,
  fen: "4k3/8/3p4/8/8/5N2/8/4K3 w - - 0 1",
  accuracy: 80,
  rows: bad ? [costly("f3d4 e8e7 d4f5", "f3e5 d6e5 e1e2", { loss })] : [],
});
const list = (pattern: string) =>
  [...pattern].map((c, i) => hang("g" + i, c === "x"));
test("a problem takes three cases in two games", () => {
  assert.deepEqual(weaknesses([]), []);
  assert.deepEqual(weaknesses(list("xx")), []);
  assert.deepEqual(weaknesses(list("x-x")), []);
  const [w, ...rest] = weaknesses(list("x-xx"));
  assert.equal(rest.length, 0);
  assert.equal(w.name, "Hanging pieces");
  assert.deepEqual(w.counts, [1, 0, 1, 1]);
  // The latest first, and those are what is practiced.
  assert.deepEqual(practice(w), {
    room: "puzzles",
    mode: "mistakes",
    only: ["g3:0", "g2:0", "g0:0"],
  });
});
test("one session is as long as the button says", () => {
  const [w] = weaknesses(list("x".repeat(20))),
    many = { ...w, cases: [...w.cases, ...w.cases, ...w.cases] };
  assert.equal(invite(w), "Practice these 20");
  assert.equal(invite(many), "Practice these 40");
  assert.equal((practice(many) as { only: string[] }).only.length, 40);
});
test("the other side of the same game has findings of its own", () => {
  const mine = hang("g", true);
  assert.deepEqual(cases({ ...mine, white: false }), []);
  assert.equal(cases(mine).length, 1);
  assert.deepEqual(cases({ ...mine, white: false }), []);
});
test("better and worse compare ten games with the ten before", () => {
  const trend = (pattern: string) => weaknesses(list(pattern))[0]?.trend;
  assert.equal(trend("xxxxxx----" + "x---------"), "better");
  assert.equal(trend("x---------" + "xxxxxx----"), "worse");
  // Four against three is chance, and so is anything from too few games.
  assert.equal(trend("xxxx------" + "xxx-------"), undefined);
  assert.equal(trend("-----" + "xxxxxx"), undefined);
});
test("the kind that costs the most points comes first", () => {
  const royal = "r3k3/8/8/1N6/8/8/7P/4K3 w - - 0 1";
  const miss = (id: string): Played => ({
    ...hang(id, false),
    fen: royal,
    rows: [costly("b5c7 e8d7 c7a8 d7c6", "h2h3 a8a1 e1e2", { loss: 0.5 })],
  });
  const games = [...list("xxxx"), miss("a"), miss("b"), miss("c")];
  assert.deepEqual(
    weaknesses(games).map((w) => w.kind),
    ["fork", "hung"],
  );
  assert.deepEqual(training(weaknesses(games)[0]).go, {
    room: "puzzles",
    theme: "fork",
  });
});

test("the sample student hangs pieces", () => {
  const items = season(),
    games = played(items, STUDENT),
    all = weaknesses(games),
    known = new Set(slips(items, STUDENT).map((s) => s.id));
  assert.equal(all[0].kind, "hung");
  assert.equal(all[0].cases.length, 8);
  assert.equal(all[0].counts.length, 20);
  for (const w of all) {
    assert.ok(themeOf(w.theme), w.theme);
    assert.ok(training(w).name);
    // Every case can be practiced, and has squares to look at.
    for (const c of w.cases) {
      assert.ok(known.has(c.id), c.id);
      assert.ok(c.marks.length, c.id);
    }
    const shown = examples(w);
    assert.equal(shown.length, 3);
    if (w.counts.filter(Boolean).length > 2)
      assert.equal(new Set(shown.map((c) => c.game)).size, 3);
  }
  const tip = advice(games, fresh(), slips(items, STUDENT).length);
  assert.equal(tip.title, "Hanging pieces");
  assert.equal(
    tip.text,
    "You left a piece hanging 8 times in your last 20 games.",
  );
  assert.deepEqual(tip.go, practice(all[0]));
});
test("findings that were checked on the board by hand", () => {
  const games = played(season(), STUDENT);
  const of = (id: string, i: number) =>
    cases(games.find((g) => g.id === "season-" + id)!).find((c) => c.i === i);
  // Bxg6+ takes a pawn with check and hits the knight on h5 as well.
  assert.equal(of("18", 21)?.kind, "forked");
  // The queen that could be taken was taken, one move later.
  assert.notEqual(of("28", 18)?.kind, "free");
  // A knight on h7 with only the king to answer for it.
  assert.equal(of("25", 14)?.kind, "hung");
});
test("rows that do not fit the board end the search quietly", () => {
  const g = hang("broken", true);
  assert.equal(
    cases({ ...g, fen: "not a position", rows: [...g.rows] }).length,
    0,
  );
});
