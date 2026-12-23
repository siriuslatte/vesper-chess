// Premoves, draw offers and games that go on from a position.
import assert from "node:assert/strict";
import test from "node:test";
import { makeBoardFen } from "chessops/fen";
import { parseSquare } from "chessops/util";
import { decline, greet, linesFor, react, remember } from "../src/banter";
import {
  INITIAL_FEN,
  legal,
  mainTrace,
  parseGames,
  replay,
  sq,
} from "../src/game";
import { mine } from "../src/games";
import {
  advance,
  agree,
  begun,
  clocks,
  matchFrom,
  matchPgn,
  newMatch,
  readMatch,
  sheet,
  takeBack,
  timeLeft,
  turn,
  viewMatch,
  type Match,
} from "../src/match";
import { ownRows, slips, takenUp } from "../src/mistakes";
import { cost, planned, premoves } from "../src/premove";
import { played } from "../src/progress";
import { rivalById, rivals } from "../src/rivals";
import { describe } from "../src/shelf";
import type { Study } from "../src/store";
import { answer, mayOffer, pause } from "../src/truce";
import { season, STUDENT } from "./season";

const at = (fen: string, moves: string[] = []) => replay({ fen, moves }).p;
const from = (fen: string, square: string, color: "white" | "black") =>
  premoves(planned(at(fen), []), color)
    .filter((m) => m.startsWith(square))
    .map((m) => m.slice(2))
    .sort();
const has = (list: string[], ...squares: string[]) => {
  for (const s of squares) assert.ok(list.includes(s), s + " in " + list);
};

test("a premove follows how the piece moves, not what is legal now", () => {
  const p = INITIAL_FEN;
  // A pawn may go on or hope for something to take, from its first rank two.
  assert.deepEqual(from(p, "e2", "white"), ["d3", "e3", "e4", "f3"]);
  assert.deepEqual(from(p, "a7", "black"), ["a5", "a6", "b6"]);
  // A recapture lands on a piece of one's own, and lines may still open.
  has(from(p, "b1", "white"), "a3", "c3", "d2");
  has(from(p, "f1", "white"), "e2", "g2", "b5", "a6");
  has(from(p, "a1", "white"), "a2", "a7", "h1");
  assert.ok(!from(p, "a1", "white").includes("b2"));
  // Only the player's own pieces.
  assert.ok(
    premoves(planned(at(p), []), "black").every((m) => /^[a-h][78]/.test(m)),
  );
  // A pawn that has moved goes one square, and queens on the last rank.
  const race = "4k3/P7/8/8/4P3/8/8/4K3 b - - 0 1";
  assert.deepEqual(from(race, "e4", "white"), ["d5", "e5", "f5"]);
  assert.deepEqual(from(race, "a7", "white"), ["a8q", "b8q"]);
});

test("every legal move after any reply could have been lined up", () => {
  // The rule above must never refuse a move that turns out to be possible.
  const spots = [
    [INITIAL_FEN, "e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3"],
    [INITIAL_FEN, "e2e4 a7a6 e4e5"],
    ["r3k2r/pPp2ppp/2n5/3pP3/8/5N2/PP3PPP/R3K2R b KQkq - 0 12", ""],
    ["r3k2r/ppp2ppp/8/8/3p4/8/PPP1PPPP/R3K2R w KQkq - 0 12", ""],
  ];
  for (const [fen, line] of spots) {
    const p = at(fen, line ? line.split(" ") : []),
      me = p.turn === "white" ? "black" : "white",
      lined = new Set(premoves(planned(p, []), me));
    for (const reply of legal(p)) {
      const next = at(fen, [...(line ? line.split(" ") : []), reply]);
      for (const m of legal(next))
        // Of the four promotions only the queen can be lined up.
        if (!/[rbn]$/.test(m)) assert.ok(lined.has(m), reply + " " + m);
    }
  }
});

test("moves lined up in a row build on each other", () => {
  const p = at(INITIAL_FEN, ["e2e4"]),
    grid = (...moves: string[]) => makeBoardFen(planned(p, moves).board);
  // Black lines up a knight move, and then moves the same knight again.
  assert.equal(
    grid("g8f6", "f6e4"),
    "rnbqkb1r/pppppppp/8/8/4n3/8/PPPP1PPP/RNBQKBNR",
  );
  const then = premoves(planned(p, ["g8f6"]), "black");
  assert.ok(then.includes("f6g4") && !then.some((m) => m.startsWith("g8")));
  // Castling takes the rook along, and is gone once the king has moved.
  const open = at("r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1");
  const short = planned(open, ["e8g8"]);
  assert.equal(
    makeBoardFen(short.board),
    "r4rk1/pppppppp/8/8/8/8/PPPPPPPP/R3K2R",
  );
  assert.equal(
    makeBoardFen(planned(open, ["e8c8"]).board),
    "2kr3r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R",
  );
  const kings = (...moves: string[]) =>
    premoves(planned(open, moves), "black").filter((m) => /^e8[cg]8/.test(m));
  assert.deepEqual(kings().sort(), ["e8c8", "e8g8"]);
  assert.deepEqual(kings("h8g8"), ["e8c8"]);
  assert.deepEqual(kings("e8f8", "f8e8"), []);
  // A pawn that arrives is a queen from then on.
  const queen = planned(at("4k3/P7/8/8/8/8/8/4K3 b - - 0 1"), ["a7a8q"]);
  assert.equal(queen.board.getRole(parseSquare("a8")!), "queen");
  // The position itself is left as it was.
  assert.equal(p.board.get(parseSquare("g8")!)?.role, "knight");
});

test("a premove costs a tenth of a second", () => {
  let m = newMatch("fox", "White", 1);
  m = advance(advance(m, "e2e4", 1000), "e7e5", 500);
  m = advance(m, "g1f3", cost);
  assert.equal(m.times[2], 181000 - 100 + 2000);
});

/** A level middlegame with everything on the board, and a rook endgame. */
const quiet =
    "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 d2d3 d7d6 c2c3 g8f6 b1d2 a7a6 c4b3 c5a7 h2h3 h7h6 d2f1 c8e6 f1g3 d8d7 e1g1 e8g8 f1e1 a8e8 c1e3 a7e3 e1e3 e6b3 a2b3 d6d5".split(
      " ",
    ),
  rooks = "4r1k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 4 30",
  level = (bot: string, moves = quiet) =>
    moves.reduce(
      (m, u) => advance(m, u, 0),
      newMatch(bot, "White", 0),
    ) as Match,
  ending = (bot: string, fen = rooks) =>
    matchFrom({ fen, moves: [] }, bot, "White");

test("an opponent takes a draw when it is worse, and never when it is better", () => {
  for (const b of rivals)
    for (const m of [
      level(b.id),
      ending(b.id),
      level(b.id, quiet.slice(0, 12)),
    ]) {
      for (const view of [100, 250, 900, 1490])
        assert.equal(answer(b, m, view), "refuse", b.name + " at " + view);
      for (const view of [-300, -900, -1490])
        assert.equal(answer(b, m, view), "agree", b.name + " at " + view);
    }
  // The stronger it is, the smaller the edge it plays on for.
  assert.equal(answer(rivalById("wolf"), ending("wolf"), 60), "refuse");
  assert.notEqual(answer(rivalById("otter"), ending("otter"), 60), "refuse");
});
test("a level game is a draw once it is simple, and character says when", () => {
  const word = (bot: string, m: Match, view = 0) =>
    answer(rivalById(bot), m, view);
  for (const b of rivals) {
    // A rook each and three pawns.
    assert.equal(word(b.id, ending(b.id)), "agree", b.name);
    // Everything still on the board.
    assert.equal(word(b.id, level(b.id)), "playOn", b.name);
    assert.equal(word(b.id, level(b.id, quiet.slice(0, 12))), "tooSoon");
    // It has not looked yet.
    assert.notEqual(answer(b, level(b.id)), "agree");
  }
  // Two rooks each: enough for the attacker, not for the keeper.
  const four = "r4rk1/5ppp/8/8/8/8/5PPP/R4RK1 w - - 4 30";
  assert.equal(word("bear", ending("bear", four)), "agree");
  assert.equal(word("lynx", ending("lynx", four)), "playOn");
  // A little worse is enough for the keeper. The attacker fights on.
  assert.equal(word("bear", level("bear"), -50), "agree");
  assert.equal(word("lynx", level("lynx"), -150), "playOn");
  // Fifteen moves without a capture or a pawn move, or back and forth.
  assert.equal(
    word("lynx", ending("lynx", four.replace(" 4 ", " 30 "))),
    "agree",
  );
  const again = "g1h1 g8h8 h1g1 h8g8".split(" ");
  assert.equal(
    word(
      "lynx",
      again.reduce((m, u) => advance(m, u, 0), ending("lynx", four)),
    ),
    "agree",
  );
});
test("asking again does not help", () => {
  const b = rivalById("cat");
  let m = level("cat");
  // The same offer gets the same answer, however often it is made.
  for (let i = 0; i < 50; i++)
    assert.equal(answer(b, { ...m, id: "x" + i }, 400), "refuse");
  assert.ok(mayOffer(m));
  m = { ...m, refused: m.moves.length };
  assert.ok(!mayOffer(m));
  // Taking moves back does not make the wait any shorter.
  assert.ok(!mayOffer(takeBack(m)));
  const go = "f3h2 g8h8 h2f3 h8g8 g3h5 g8h7 h5g3 h7h8 f3h2 h8g8".split(" ");
  for (const [i, u] of go.entries()) {
    m = advance(m, u, 0);
    assert.equal(mayOffer(m), i + 1 >= pause, String(i));
  }
  // Nothing to offer before the first move and after the last.
  assert.ok(!mayOffer(newMatch("cat", "White", 0)));
  assert.ok(!mayOffer(ending("cat")));
  assert.ok(!mayOffer(agree(level("cat"))));
});
test("an agreed draw ends the game, and the answer comes in its own voice", () => {
  const b = rivalById("wolf"),
    m = level("wolf"),
    done = agree(m);
  assert.deepEqual(done.end, { reason: "Draw agreed", result: "1/2-1/2" });
  assert.equal(agree(done), done);
  assert.throws(() => advance(done, "g3h5", 0));
  const g = parseGames(matchPgn(done))[0];
  assert.equal(g.headers.get("Result"), "1/2-1/2");
  assert.equal(g.headers.get("VesperFinish"), "Draw agreed");
  assert.ok(linesFor(b, "agree").includes(react(b, m, done, remember(m))!));
  const memory = remember(m);
  for (const word of ["refuse", "playOn", "tooSoon"] as const)
    assert.ok(linesFor(b, word).includes(decline(b, word, m, memory)!));
  // Four refusals in a row, and it still finds words.
  for (let i = 0; i < 3; i++)
    assert.ok(decline(b, "refuse", { ...m, id: "n" + i }, memory));
});

test("a game goes on from a position with the moves that led there", () => {
  const root = { fen: INITIAL_FEN, moves: ["e2e4", "e7e5", "g1f3"] },
    m = matchFrom(root, "fox", "White", 1);
  assert.equal(m.from, 3);
  assert.equal(m.fen, undefined);
  assert.equal(turn(m), "Black");
  assert.ok(!begun(m));
  // Nobody has used any time yet.
  assert.equal(timeLeft(m, "White", 0), 180000);
  assert.equal(timeLeft(m, "Black", 0), 180000);
  // The moves before the game cannot be taken back.
  assert.equal(takeBack(m), m);
  const one = advance(m, "b8c6", 0);
  assert.equal(takeBack(one), one);
  const two = advance(one, "f1c4", 0);
  assert.deepEqual(takeBack(two).moves, one.moves);
  // The usual start is an ordinary game.
  const plain = matchFrom({ fen: INITIAL_FEN, moves: [] }, "fox", "White");
  assert.equal(plain.from, undefined);
  // It greets the player for the occasion, and as usual after a break.
  const b = rivalById("fox");
  const memory = remember(m);
  assert.ok(linesFor(b, "here").includes(greet(b, m, memory)));
  // The greeting stays up while the opponent makes the first move.
  assert.equal(
    react(b, m, one, memory, { title: () => "Open Game" }),
    undefined,
  );
  assert.ok(linesFor(b, "resume").includes(greet(b, two, remember(two))));
});
test("repetition counts the moves from before the game", () => {
  const dance = "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1".split(" "),
    m = matchFrom({ fen: INITIAL_FEN, moves: dance }, "bear", "Black");
  assert.equal(advance(m, "f6g8", 0).end?.reason, "Threefold repetition");
});
test("a game can begin with Black to move on a board of its own", () => {
  const fen = "4k2r/8/8/8/8/8/8/R3K3 b Qk - 3 40";
  let m = matchFrom({ fen, moves: [] }, "bear", "White");
  assert.equal(m.from, 0);
  assert.equal(turn(m), "Black");
  assert.equal(takeBack(m), m);
  m = advance(m, "e8g8", 0);
  assert.equal(turn(m), "White");
  assert.equal(takeBack(m), m);
  m = advance(advance(m, "e1c1", 0), "g8f7", 0);
  assert.equal(takeBack(m).moves.length, 1);
  assert.deepEqual(
    sheet(m).map((r) => [r.n, r.white?.san, r.black?.san]),
    [
      [40, undefined, "O-O"],
      [41, "O-O-O", "Kf7"],
    ],
  );
  const pgn = matchPgn(agree(m)),
    t = mainTrace(parseGames(pgn)[0]);
  assert.match(pgn, /\n\n40\.\.\. O-O 41\. O-O-O Kf7 1\/2-1\/2$/);
  assert.equal(t.root.fen, fen);
  assert.deepEqual(t.root.moves, m.moves);
  assert.equal(sq(viewMatch(m).p.board.kingOf("white")!), "c1");
});
test("a saved game goes on, also one from before all of this", () => {
  const old = {
    id: "old",
    bot: "fox",
    side: "White",
    clock: 0,
    date: "2026.01.01",
    moves: ["e2e4", "e7e5"],
    times: [0, 0],
  };
  assert.deepEqual(readMatch(JSON.stringify(old)), old);
  const root = { fen: "4k2r/8/8/8/8/8/8/R3K3 b Qk - 3 40", moves: ["e8g8"] },
    m = matchFrom(root, "bear", "White");
  assert.deepEqual(readMatch(JSON.stringify(m)), m);
  for (const bad of [
    null,
    "",
    "{",
    "[]",
    JSON.stringify({ ...old, bot: "nobody" }),
    JSON.stringify({ ...old, moves: ["e2e4", "e2e4"] }),
    JSON.stringify({ ...old, end: { reason: "x", result: "1-0" } }),
    JSON.stringify({ ...m, fen: "nonsense" }),
    JSON.stringify({ ...m, from: 9 }),
    JSON.stringify({ ...m, from: -1 }),
    JSON.stringify({ ...m, clock: clocks.length }),
  ])
    assert.equal(readMatch(bad), undefined, String(bad));
});

test("moves from before the game are not counted as the student's", () => {
  const book = "",
    all = season();
  const [s] = all.filter((x) => slips([x], STUDENT).length > 2),
    list = slips([s], STUDENT),
    middle = list[1].i;
  // The same game as one the student took up in the middle.
  const up = (n?: number): Study => ({
    ...s,
    id: "taken-" + n,
    own: undefined,
    source: undefined,
    match: { bot: "fox", side: s.own!, result: "1-0", from: n },
  });
  assert.ok(!takenUp(s) && !takenUp(up()) && takenUp(up(0)));
  // Mistakes after that point are worth practicing, the ones before are not.
  assert.equal(slips([up()], STUDENT).length, list.length);
  assert.deepEqual(
    slips([up(middle)], STUDENT).map((x) => x.i),
    list.filter((x) => x.i >= middle).map((x) => x.i),
  );
  // Its result, its opening and its accuracy stay out of the statistics.
  assert.equal(played([up()], STUDENT).length, 1);
  assert.equal(mine([up()], STUDENT, book).length, 1);
  for (const n of [0, middle]) {
    assert.equal(played([up(n)], STUDENT).length, 0);
    assert.equal(mine([up(n)], STUDENT, book).length, 0);
  }
  // The card in the library speaks of the moves played in this game.
  const rows = s.report!.rows,
    whole = describe(up(), book, STUDENT).accuracy!,
    part = describe(up(middle), book, STUDENT).accuracy!;
  assert.equal(ownRows(up(middle), rows).length, rows.length - middle);
  assert.equal(ownRows(up(), rows), rows);
  assert.notDeepEqual(part, whole);
  assert.equal(
    describe(up(rows.length - 1), book, STUDENT).accuracy,
    undefined,
  );
});
