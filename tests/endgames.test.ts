import test from "node:test";
import assert from "node:assert/strict";
import {
  best,
  ended,
  holds,
  kinds,
  lessons,
  levels,
  path,
  reply,
  scripted,
  tally,
  upNext,
  type Lesson,
} from "../src/endings";
import { legal, makeFen, play, position, sans } from "../src/game";
import { master } from "../src/progress";
import type { Book } from "../src/training";
const DAY = 86400000,
  NOW = 1_800_000_000_000;
const lesson = (id: string) => lessons.find((l) => l.id === id)!;
const known = (due = NOW + DAY) => ({ box: 2, due, runs: 1, clean: 1 });
/** Every position of a lesson along these moves. */
function along(l: Lesson, moves: string[]) {
  const p = position(l.fen),
    out = [p.clone()];
  for (const m of moves) {
    assert.ok(legal(p).includes(m), l.id + ": " + m);
    play(p, m);
    out.push(p.clone());
  }
  return out;
}
test("lessons are distinct, small enough for the tablebase and well spread", () => {
  assert.equal(master.endgames, lessons.length);
  for (const key of ["id", "title", "fen", "idea"] as const)
    assert.equal(new Set(lessons.map((l) => l[key])).size, lessons.length, key);
  for (const l of lessons) {
    assert.match(l.id, /^[a-z-]+$/);
    assert.ok(l.idea.length < 220, l.id);
    // The breakthrough takes eight, and Stockfish judges it.
    if (l.id !== "breakthrough")
      assert.ok(position(l.fen).board.occupied.size() <= 7, l.id);
    assert.ok(!(l.mate && l.queen), l.id);
  }
  for (let level = 1; level < levels.length; level++)
    assert.ok(lessons.filter((l) => l.level === level).length >= 8);
});
test("lessons a student has finished keep their names", () => {
  const old =
    "queen rooks rook bishops bishop-knight square catch front opposition hold rook-pawn reti breakthrough lucena philidor vancura queen-pawn bishop-pawn queen-rook wrong-bishop safe-corner";
  for (const id of old.split(" ")) assert.ok(lesson(id), id);
});
test("the way through starts with every first step", () => {
  assert.deepEqual([...path].map((l) => l.id).sort(), [
    ...lessons.map((l) => l.id).sort(),
  ]);
  const steps = path.map((l) => l.level);
  assert.deepEqual(
    steps,
    [...steps].sort((a, b) => a - b),
  );
  // Always the next one along the path, until all of them are learned.
  const book: Book = {},
    seen: string[] = [];
  for (let l = upNext(book, "", NOW); l; l = upNext(book, l.id, NOW)) {
    seen.push(l.id);
    book[l.id] = known();
  }
  assert.deepEqual(
    seen,
    path.map((l) => l.id),
  );
  // One that is due again comes before a new one.
  assert.equal(upNext({ square: known(NOW - 1) }, "", NOW)!.id, "square");
  // A student of the first version goes on with what is new to them.
  const before = Object.fromEntries(
    ["queen", "rooks", "rook", "square", "catch", "rook-pawn"].map((id) => [
      id,
      known(),
    ]),
  );
  assert.equal(upNext(before, "", NOW)!.id, "not-queen");
});
test("lessons are counted by kind and level", () => {
  const book: Book = {
    square: known(),
    lucena: known(),
    // Played with a slip, so not learned yet.
    catch: { box: 1, due: NOW, runs: 2, clean: 0 },
  };
  const all = tally(book);
  assert.deepEqual(
    all.map((x) => x.kind),
    kinds,
  );
  assert.equal(
    all.reduce((n, x) => n + x.all, 0),
    lessons.length,
  );
  const of = (kind: string, level = 0) =>
    tally(book, level).find((x) => x.kind === kind)!;
  assert.equal(of("Pawn endings").known, 1);
  assert.equal(of("Rook endings").known, 1);
  assert.deepEqual(of("Rook endings", 1), {
    kind: "Rook endings",
    all: 0,
    known: 0,
  });
  assert.equal(of("Pawn endings", 1).known, 1);
  assert.equal(of("Pawn endings", 2).known, 0);
});
test("the other side keeps to a study's line until the student leaves it", () => {
  const studies = lessons.filter((l) => l.line);
  assert.ok(studies.length >= 3);
  for (const l of studies) {
    const all = along(l, l.line!);
    // The line shows the point and leaves the end to the student.
    assert.equal(all.at(-1)!.turn, l.side, l.id);
    all.forEach((p, i) =>
      assert.equal(ended(l, p, all.slice(0, i + 1), i), undefined, l.id),
    );
    assert.equal(scripted(l, []), l.line![0]);
    assert.equal(scripted(l, l.line!), undefined);
  }
  const l = lesson("skewer");
  assert.equal(scripted(l, ["a8h8"]), "a2a7");
  assert.equal(scripted(l, ["a8b8"]), undefined);
  assert.equal(scripted(l, ["a8h8", "a2a1"]), undefined);
  assert.equal(scripted(lesson("square"), []), undefined);
  // Saavedra: a queen is stalemate one move later, a rook wins.
  const s = lesson("saavedra"),
    before = along(s, s.line!.slice(0, 10)).at(-1)!;
  const queen = before.clone();
  play(queen, "c7c8q");
  play(queen, "d4c4");
  play(queen, "c8c4");
  assert.ok(queen.isStalemate());
  const rook = along(s, [...s.line!, "c2b3"]).at(-1)!;
  assert.deepEqual(sans(rook, ["a4b4"]), ["Rb4+"]);
});
test("a piece that can be taken decides nothing", () => {
  // The rooks come off, and the pawn still has to be brought home.
  const l = lesson("trade"),
    swap = along(l, ["e1e8"]);
  assert.equal(ended(l, swap.at(-1)!, swap, 1), undefined);
  const done = position("4Q3/8/3K4/8/8/k7/8/8 b - - 0 9");
  assert.equal(ended(l, done, [done], 9), "done");
  // The same with a new queen the bishop can still catch.
  const c = lesson("centurini"),
    caught = position("1QK5/8/2k5/8/8/8/7b/8 b - - 0 9"),
    free = position("1QK5/8/2k5/8/8/8/8/6b1 b - - 0 9");
  assert.equal(ended(c, caught, [caught], 9), undefined);
  assert.equal(ended(c, free, [free], 9), "done");
  // One of two may be taken, the other still wins.
  const two = position("4QQ2/3k4/8/8/8/8/8/K7 b - - 0 9");
  assert.equal(ended(l, two, [two], 9), "done");
});
test("without the tablebase a narrow win still counts as one", () => {
  const line = (cp: number) => ({
      pv: ["e2e4"],
      cp,
      depth: 20,
      tb: 0,
      nodes: 1,
    }),
    study = lesson("saavedra"),
    bishops = lesson("opposite");
  // Scores Stockfish gives here: the only win, and a king move that draws.
  assert.ok(!holds(study, line(257), line(0)));
  // Two winning king moves, one of them a little behind.
  assert.ok(holds(study, line(342), line(258)));
  // The bishop has to stay on the right diagonal.
  assert.ok(!holds(bishops, line(-44), line(-253)));
  assert.ok(holds(lesson("knight-tempo"), line(0), line(-100)));
});
test("a recorded lesson runs to its end along the tablebase", async () => {
  const { default: tables } = await import("./fixtures/tablebase.json", {
    with: { type: "json" },
  });
  const l = lesson("skewer"),
    all = along(l, tables.skewer);
  assert.equal(ended(l, all.at(-1)!, all, 3), "done");
  assert.equal(ended(l, all.at(-3)!, all.slice(0, -2), 2), undefined);
  // The longest resistance would only check, which hides the skewer.
  const turn = { win: "loss", loss: "win", draw: "draw" } as const;
  type Found = {
    category: keyof typeof turn;
    dtm: number;
    moves: {
      uci: string;
      san: string;
      category: keyof typeof turn;
      dtm: number;
      dtz: number;
    }[];
  };
  const at = (i: number) => {
    const t = (tables.positions as unknown as Record<string, Found>)[
      makeFen(all[i].toSetup())
    ];
    return {
      verdict: t.category,
      dtm: t.dtm,
      moves: t.moves.map((m) => ({ ...m, verdict: turn[m.category] })),
    };
  };
  assert.equal(best(l, at(0)), tables.skewer[0]);
  assert.notEqual(reply(at(1)), tables.skewer[1]);
});
