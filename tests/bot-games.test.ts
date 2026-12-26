// Premoves, draw offers and games that go on from a position.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test, { mock } from "node:test";
import { makeBoardFen } from "chessops/fen";
import { parseSquare } from "chessops/util";
import { onDraw, greet, linesFor, react, remember } from "../src/banter";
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
  flag,
  matchAfter,
  matchFrom,
  matchPgn,
  newMatch,
  readMatch,
  sheet,
  stopwatch,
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
import {
  answer,
  mayOffer,
  offered,
  pause,
  proposes,
  surrenders,
} from "../src/truce";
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
    assert.ok(linesFor(b, word).includes(onDraw(b, word, m, memory)!));
  // Four refusals in a row, and it still finds words.
  for (let i = 0; i < 3; i++)
    assert.ok(onDraw(b, "refuse", { ...m, id: "n" + i }, memory));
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
test("an opening handed to a bot is not a game before the player moves", () => {
  const line = "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6".split(" "),
    b = rivalById("fox"),
    m = matchAfter(line, "fox", "White"),
    memory = remember(m);
  assert.deepEqual(m.moves, line);
  // It can be left without a result, and the bot knows that it is new.
  assert.ok(!begun(m) && !mayOffer(m));
  assert.equal(takeBack(m), m);
  assert.ok(linesFor(b, "here").includes(greet(b, m, memory)));
  // The moves of the line stay on the board.
  const one = advance(m, "f1e2", 0);
  assert.ok(begun(one));
  assert.deepEqual(takeBack(one).moves, line);
  const saved = JSON.stringify(one);
  assert.equal(JSON.stringify(readMatch(saved)), saved);
  // When the bot begins, the player has not moved yet either.
  const black = matchAfter(line, "fox", "Black"),
    reply = advance(black, "f1e2", 0);
  assert.equal(takeBack(reply), reply);
  assert.equal(react(b, black, reply, remember(black)), undefined);
  // It counts like any other game, so it is not marked as taken up.
  assert.equal(one.from, undefined);
  assert.equal(readMatch(JSON.stringify({ ...one, book: 12 })), undefined);
  // Without moves it is an ordinary game, and a line can end with mate.
  const plain = matchAfter([], "fox", "White");
  assert.ok(linesFor(b, "hello").includes(greet(b, plain, remember(plain))));
  const mate = matchAfter("f2f3 e7e5 g2g4 d8h4".split(" "), "fox", "White");
  assert.equal(mate.end?.reason, "Checkmate");
  // One that an older version saved goes on as it did.
  const old = readMatch(JSON.stringify({ ...m, book: undefined }))!;
  assert.ok(begun(old));
  assert.equal(takeBack(old).moves.length, line.length - 2);
  assert.equal(advance(old, "f1e2", 0).moves.length, line.length + 1);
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

test("time asleep is nobody's, time in the background is the player's", () => {
  let now = 5000;
  const { elapsed, restart } = stopwatch(() => now);
  /** Time goes by, and the clock is read that often. */
  const pass = (ms: number, every: number) => {
    for (let t = 0; t < ms; t += every) {
      now += every;
      elapsed();
    }
    return elapsed();
  };
  let m = newMatch("fox", "White", 3);
  m = advance(advance(m, "e2e4", 2000), "e7e5", 1000);
  assert.equal(pass(5000, 100), 5000);
  // Timers of a hidden window slow down to one in a second and in a minute.
  assert.equal(pass(60000, 1000), 65000);
  assert.equal(pass(240000, 60000), 305000);
  // An hour with the lid closed.
  assert.equal(pass(3600000, 3600000), 305000);
  assert.equal(timeLeft(m, "White", elapsed()), 293000);
  // The move after it is on the clock again, right from the start.
  assert.equal(pass(1000, 100), 306000);
  now += 3600000;
  restart();
  assert.equal(elapsed(), 0);
  assert.equal(pass(2000, 100), 2000);
  // A long think in a hidden window still loses on time.
  restart();
  const left = timeLeft(m, "White", pass(600000, 60000));
  assert.equal(left, 0);
  assert.equal(flag(m).end?.reason, "Time out");
});

/** Runs something as if the PC stood in Chicago on the evening of the 23rd. */
async function evening(run: () => void | Promise<void>) {
  const home = process.env.TZ;
  process.env.TZ = "America/Chicago";
  mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 24, 1, 30) });
  try {
    await run();
  } finally {
    mock.timers.reset();
    if (home === undefined) delete process.env.TZ;
    else process.env.TZ = home;
  }
}
test("a game has the date of the day where the player is", () =>
  evening(() => {
    const m = newMatch("fox", "White", 0);
    assert.equal(m.date, "2026.12.23");
    assert.match(matchPgn(m), /\[Date "2026\.12\.23"\]/);
  }));
test("the library shows the day a game was played, whatever its tag says", () =>
  evening(async () => {
    // Styles and pictures are for the browser.
    const hooks = registerHooks({
      load: (url, context, next) =>
        /\.(css|png)(\?|$)/.test(url)
          ? {
              format: "module",
              source: "export default ''",
              shortCircuit: true,
            }
          : next(url, context),
    });
    try {
      const { createElement } = await import("react"),
        { renderToStaticMarkup } = await import("react-dom/server"),
        { Library } = await import("../src/library"),
        { dateOf } = await import("../src/panels");
      const pgn = '[Date "2026.12.24"]\n[Result "1-0"]\n\n1. e4 1-0',
        card = (more: Partial<Study>) => {
          const s: Study = {
            id: JSON.stringify(more),
            pgn,
            original: pgn,
            saved: [],
            attempts: [],
            date: Date.now(),
            ...more,
          };
          const day = renderToStaticMarkup(
            createElement(Library, {
              items: [s],
              book: "",
              theme: { images: {} } as never,
              me: "",
              queue: { left: 0, on: false },
              open() {},
              add() {},
              change() {},
              erase() {},
            }),
          ).match(/moves · (\w+ \d+)/)?.[1];
          // The review of the game says the same.
          assert.equal(dateOf(parseGames(pgn)[0], s), day + ", 2026");
          return day;
        };
      // An older version gave its bot games the day in Greenwich.
      const match = { bot: "fox", side: "White", result: "1-0" } as const;
      assert.equal(card({ match }), "Dec 23");
      assert.equal(card({ source: { site: "lichess", id: "x" } }), "Dec 23");
      // A pasted game was played on the day it states.
      assert.equal(card({}), "Dec 24");
    } finally {
      hooks.deregister();
    }
  }));

/** The last turns of an opponent, all seen the same way. */
const views = (m: Match, cp: number, turns = 9) =>
  new Map(
    Array.from({ length: turns }, (_, i) => [
      m.moves.length - 2 * i,
      { top: cp, picked: cp },
    ]),
  );
test("a lost opponent resigns when its level and character say so", () => {
  // Black, to move, has a king against a queen.
  const lost = {
    ...matchFrom(
      { fen: "6k1/5ppp/8/8/8/8/4QPPP/6K1 b - - 0 40", moves: [] },
      "bear",
      "White",
    ),
    from: undefined,
  };
  const gives = (id: string, cp: number, turns?: number, m: Match = lost) =>
    surrenders(rivalById(id), m, views(m, cp, turns));
  // Beginners play until mate, and nobody gives up a game that is only worse.
  for (const b of rivals) assert.equal(gives(b.id, -1200), b.elo >= 1000);
  for (const b of rivals) assert.ok(!gives(b.id, -300));
  // It has to have looked lost for a while, longer for a daredevil.
  assert.ok(!gives("koala", -1200, 2) && gives("koala", -1200, 3));
  assert.ok(!gives("fox", -1200, 4) && gives("fox", -1200, 6));
  // A position somebody wants to practice is played to the end.
  assert.ok(!gives("koala", -1200, 9, { ...lost, from: 0 }));
  // It does not resign when the student is about to lose on time.
  const blitz = clocks.findIndex((c) => c.name === "5 min");
  const timed = (left: number) =>
    advance(
      {
        ...matchFrom(
          { fen: "6k1/5ppp/8/8/8/8/4QPPP/6K1 w - - 0 40", moves: [] },
          "koala",
          "White",
          blitz,
        ),
        from: undefined,
      },
      "e2e3",
      300000 - left,
    );
  assert.ok(gives("koala", -1200, 9, timed(200000)));
  assert.ok(!gives("koala", -1200, 9, timed(9000)));
  // Without a piece less on the board only a mate it sees is reason enough.
  const even = game4("koala");
  assert.ok(!gives("koala", -900, 9, even) && gives("koala", -1490, 9, even));
});
const game4 = (bot: string): Match =>
  ["e2e4", "e7e5", "g1f3"].reduce(
    (m, u) => advance(m, u, 0),
    newMatch(bot, "White", 0),
  );
test("an opponent offers a draw late in a level game, and not again and again", () => {
  // A rook and two pawns each. The kings walk in circles of four and of five
  // squares, so no position comes back a third time.
  const fen = "7r/p2k3p/8/8/8/8/P2K3P/R7 w - - 0 30",
    round = (squares: string[], i: number) =>
      squares[i % squares.length] + squares[(i + 1) % squares.length];
  let m: Match = {
    ...matchFrom({ fen, moves: [] }, "koala", "White"),
    from: undefined,
  };
  for (let i = 0; i < 61; i++)
    m = advance(
      m,
      i % 2
        ? round(["d7", "e7", "e8", "d8", "c8"], i >> 1)
        : round(["d2", "e2", "e1", "d1"], i >> 1),
      0,
    );
  assert.equal(m.end, undefined);
  const koala = rivalById("koala"),
    asks = (x: Match, cp = 0, b = koala) => proposes(b, x, views(x, cp));
  assert.ok(asks(m));
  assert.ok(!asks(m, 200) && !asks(m, -200));
  assert.ok(!asks(m, 0, rivalById("otter")), "beginners never think of it");
  assert.ok(!asks({ ...m, asked: 40 }) && asks({ ...m, asked: 20 }));
  assert.ok(!asks({ ...m, refused: 55 }));
  assert.ok(!asks({ ...m, moves: m.moves.slice(0, 41) }));
  // The offer stands until the student moves, and goes with a move taken back.
  const open = { ...advance(m, legal(viewMatch(m).p)[0], 0) };
  const standing = { ...open, asked: open.moves.length };
  assert.ok(offered(standing));
  assert.ok(!offered(advance(standing, legal(viewMatch(open).p)[0], 0)));
  assert.equal(takeBack(standing).asked, undefined);
});
