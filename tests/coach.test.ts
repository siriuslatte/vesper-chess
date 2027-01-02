// The coach: what it sees on the board, how it says it, and the story it tells
// of a whole game. No engine is needed, the lines come from kept reviews.
import test from "node:test";
import assert from "node:assert/strict";
import { courses } from "../src/courses";
import { facts } from "../src/games";
import { INITIAL_FEN, mainTrace, parseGames, position } from "../src/game";
import { brief, boardNote, handOver, noteAt, outlook } from "../src/lessons";
import { numberAt, pairs, written } from "../src/notation";
import { fits, plansOf } from "../src/plans";
import { recap, tell } from "../src/recap";
import {
  ahead,
  at,
  backRank,
  bag,
  needed,
  outpost,
  pins,
  raid,
  swapped,
  threatOf,
  trapped,
  weak,
} from "../src/sense";
import { because, plain, talk } from "../src/talk";
import { walk } from "../src/training";
import { season } from "./season";
const sq = (s: string) => at(s);
/** Every move of the season as the student hears it. */
const games = season().map((s) => {
  const { history, nodes } = mainTrace(parseGames(s.pgn)[0]),
    rows = s.report!.rows,
    sans = nodes.map((x) => x.data.san),
    you = (s as { own?: string }).own === "White" ? "white" : "black";
  return { id: s.id, history, rows, sans, you } as const;
});
const spoken = games.flatMap(({ id, history, rows, sans, you }) =>
  rows.map((r, i) => ({
    id: id + "/" + i,
    r,
    mine: r.white === (you === "white"),
    ...talk({ p: history[i], r, prev: sans[i - 1], you, rows, history }),
  })),
);
test("moves are written the way a score sheet has them", () => {
  const start = position(INITIAL_FEN);
  assert.deepEqual(pairs(start, 3), [
    { n: 1, white: 0, black: 1 },
    { n: 2, white: 2 },
  ]);
  // A game that begins with Black leaves White's place empty.
  const late = position(
    "rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq - 0 7",
  );
  assert.deepEqual(pairs(late, 2), [
    { n: 7, black: 0 },
    { n: 8, white: 1 },
  ]);
  assert.deepEqual(
    [0, 1, 2].map((i) => numberAt(start, i)),
    ["1.", "", "2."],
  );
  assert.equal(numberAt(late, 0), "7...");
  assert.equal(written(start, ["d4", "d6", "e4"]), "1. d4 d6 2. e4");
  assert.equal(written(start, ["d4", "d6", "e4"], 1), "1... d6 2. e4");
  assert.deepEqual(pairs(start, 0), []);
});
test("the coach sees threats, pins, traps and weak pieces", () => {
  // The queen on h5 and the bishop on c4 look at f7.
  const mate = position(
    "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3",
  );
  assert.equal(threatOf(mate, "white")?.san, "Qxf7#");
  // One rook check, one block, and mate on the back rank.
  assert.deepEqual(
    raid(position("3r2k1/5ppp/8/8/8/8/5PPP/B5K1 b - - 0 1"), "black").length,
    0,
  );
  const pinned = position(
    "rnbqk1nr/pppp1ppp/8/4p3/1b1P4/2N5/PPP1PPPP/R1BQKBNR w KQkq - 0 3",
  );
  assert.deepEqual(
    pins(pinned, "white").map((x) => [x.role, x.to]),
    [["knight", "king"]],
  );
  // A bishop that went for the pawn and is locked in.
  const box = position("6k1/B1p2p2/1p4pp/8/8/8/5PPP/6K1 w - - 0 1");
  assert.equal(outpost(box, sq("a7"), "white"), false);
  assert.ok(weak(position("4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1"), sq("d5")));
  assert.ok(!weak(position("4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1"), sq("d5")));
  // The pawn is the only thing that keeps the knight.
  const kept = position("4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1");
  assert.ok(needed(kept, sq("e6"), sq("d5")));
  assert.ok(backRank(position("6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"), "black"));
  assert.equal(
    backRank(position("6k1/5pp1/7p/8/8/8/8/R5K1 w - - 0 1"), "black"),
    false,
  );
  assert.equal(trapped(position(INITIAL_FEN)), undefined);
});
test("material is counted when it changes hands", () => {
  const before = position("4k3/8/8/3r4/8/2N5/8/4K3 w - - 0 1"),
    then = position("4k3/8/8/3N4/8/8/8/4K3 b - - 0 1");
  const x = swapped(before, then, "white");
  assert.deepEqual(x.got, ["rook"]);
  assert.deepEqual(x.gave, []);
  assert.equal(swapped(before, then, "black").net, -x.net);
  assert.match(bag(["rook", "pawn", "pawn"]), /rook.*two pawns/);
  assert.match(ahead(then, "white"), /knight/);
  assert.equal(ahead(position(INITIAL_FEN), "white"), "");
});
test("every move of the season gets a proper sentence", () => {
  for (const x of spoken) {
    const all = [plain(x.why), x.better && plain(x.better), x.tip]
      .filter(Boolean)
      .join(" ");
    assert.ok(plain(x.why).length > 8, x.id + " says nothing");
    // No placeholder and no hole is left in the text.
    assert.doesNotMatch(
      all,
      /undefined|null|NaN|[{}[\]]|\s\s|\.\.(?!\.)\s/,
      x.id,
    );
    assert.match(plain(x.why), /[.!?]$/, x.id);
    assert.doesNotMatch(all, /(’ve| and| but)[.]/, x.id + ": " + all);
    assert.doesNotMatch(all, /[.!?] [a-z](?![1-8x])/, x.id + ": " + all);
    // The student is "you", the opponent is "they".
    assert.doesNotMatch(all, /\b(White|Black)\b/, x.id + ": " + all);
    // Nobody is told the same sentence twice.
    const parts = all.split(/(?<=[a-z]\.) /);
    assert.equal(new Set(parts).size, parts.length, x.id + ": " + all);
  }
});
test("a slip is explained and the better move is named", () => {
  const slips = spoken.filter(
    (x) => x.mine && /Mistake|Miss|Blunder/.test(x.r.label),
  );
  assert.ok(slips.length > 60);
  const long = slips.map(
    (x) => plain(x.why).length + plain(x.better || "").length,
  );
  assert.ok(
    long.reduce((a, b) => a + b, 0) / long.length > 170,
    "the coach got short again",
  );
  for (const x of slips) assert.ok(x.better, x.id + " names no better move");
  // Under a title with the better move the reason comes first.
  const short = slips.filter((x) => because(x.better!) !== x.better);
  assert.ok(short.length > slips.length / 2, short.length + " of them");
  for (const x of slips) {
    const text = because(x.better!);
    assert.ok(x.better!.endsWith(text.slice(1)), x.id);
    assert.match(plain(text), /^([A-Z]|[a-h](x[a-h])?[1-8]).+[.!?]$/, x.id);
  }
  assert.equal(
    because("[[b0|Bg5]] was stronger: it wins a pawn. You’d be fine."),
    "It wins a pawn. You’d be fine.",
  );
  assert.equal(because("[[b0|Bg5]] was better."), "[[b0|Bg5]] was better.");
  // Praise is for good moves only.
  for (const x of spoken)
    if (/Blunder|Mistake/.test(x.r.label))
      assert.doesNotMatch(plain(x.why), /well done|that takes courage/i, x.id);
});
test("who watches without a side hears of White and Black", () => {
  const { history, rows, sans } = games[0];
  rows.forEach((r, i) => {
    const t = talk({ p: history[i], r, prev: sans[i - 1], rows, history });
    assert.doesNotMatch(
      plain(t.why + " " + (t.better || "")),
      /\b(you|your|they|their)\b/i,
    );
  });
});
test("a game is told in a few sentences, in the order it happened", () => {
  assert.equal(
    tell(
      [
        { weight: 1, text: "small" },
        { weight: 9, text: "first" },
        { weight: 5, text: "then this!" },
      ],
      2,
    ),
    "First. Then this!",
  );
  for (const { id, history, rows, sans, you } of games) {
    const story = recap({
      rows,
      history,
      sans,
      you,
      result: "1-0",
      opening: "Italian Game",
    });
    assert.ok(story.title && story.parts.length, id);
    const text = tell(story.parts);
    assert.doesNotMatch(text, /undefined|\[\[|[{}]/, id);
    assert.match(text, /^[A-Z1-9].*[.!?]$/, id);
  }
  // A game without a slip has a story too.
  const quiet = games[0].rows.slice(0, 4).map((r) => ({ ...r, loss: 0 }));
  assert.equal(
    recap({
      rows: quiet as (typeof games)[0]["rows"],
      history: games[0].history,
      sans: games[0].sans,
    }).title,
    "A steady game",
  );
  // One brilliant move and no slip: there is no turning point to tell of.
  const bright = quiet.map((r, i) =>
    i === 2 ? { ...r, label: "Brilliant" as const } : r,
  );
  for (const you of [undefined, "white"] as const) {
    const story = recap({
      rows: bright as (typeof games)[0]["rows"],
      history: games[0].history,
      sans: games[0].sans,
      you,
      result: "1-0",
    });
    assert.match(story.title, /^Best moment: 2\. /);
    assert.doesNotMatch(
      tell(story.parts),
      /swing|turned|decided|was the move|^$/,
    );
  }
});
test("plans belong to the board they are written for", () => {
  const p = walk(["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5"]).history.at(-1)!;
  assert.ok(fits(p, "white", "Bc4/b3 pf7 !O"));
  assert.ok(!fits(p, "white", "-Bc4"));
  assert.ok(!fits(p, "black", "Bc4"));
  assert.ok(fits(p, "black", "bc4 pf7") === false);
  assert.ok(plansOf(p, "white").length);
  // Every condition in the courses can be read, for both sides of the board.
  for (const c of courses)
    for (const x of [...c.plans, c.watch])
      assert.doesNotThrow(() => fits(p, c.side, x.when), c.name);
  for (const c of courses) {
    const end = walk(c.root.split(" ")).history.at(-1)!,
      { plans, watch } = outlook(end, c.side, c);
    assert.ok(plans.length >= 2, c.name);
    assert.ok(watch, c.name);
    assert.match(handOver(end, c.side, c)!, /plan/);
  }
});
test("opening notes follow the position, not the move order", () => {
  const direct = walk(["d4", "d5", "c4", "e6", "Nc3", "Nf6"]),
    around = walk(["c4", "e6", "Nc3", "d5", "d4", "Nf6"]);
  const note = noteAt(direct.history.at(-1)!, "Nf6", "white");
  assert.ok(note);
  assert.equal(noteAt(around.history.at(-1)!, "Nf6", "white"), note);
  assert.equal(
    noteAt(position("4k3/8/8/8/8/8/8/4K3 w - - 0 1"), "Ke2"),
    undefined,
  );
  // Where nothing is written the board speaks.
  const said = boardNote(position(INITIAL_FEN), ["g1f3"], undefined, "white");
  assert.match(said, /knight/);
  assert.equal(brief("One. Two is longer. Three.", 8), "One.");
  assert.equal(
    brief("A first sentence that is too long. Two.", 5),
    "A first sentence that is too long.",
  );
});
test("the details of a game read like words", () => {
  const [g] = parseGames(
    '[Event "Live"]\n[WhiteElo "1500"]\n[BlackElo "?"]\n[Result "1/2-1/2"]\n[TimeControl "180+2"]\n[Date "2026.??.??"]\n[UTCDate "2026.01.02"]\n\n1. e4 1/2-1/2',
  );
  const map = new Map(facts(g));
  assert.equal(map.get("White rating"), "1500");
  assert.equal(map.has("Black rating"), false);
  assert.equal(map.get("Time control"), "3 min + 2 s");
  assert.equal(map.get("Result"), "½–½");
  assert.equal(map.get("Date"), "2026");
  assert.equal(map.get("UTC date"), "Jan 2, 2026");
});
