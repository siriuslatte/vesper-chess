import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { parseSan } from "chessops/san";
import { pathsAt, Pool } from "../src/engine";
import { BotSession, repertoire, chooseReply, habit } from "../src/bot-engine";
import {
  advance,
  clocks,
  flag,
  matchFrom,
  matchPgn,
  newMatch,
  resign,
  speeds,
  takeBack,
  thinkingTime,
  timeLeft,
  turn,
  viewMatch,
} from "../src/match";
import { rivals, rivalById, poolRating } from "../src/rivals";
import { answer } from "../src/truce";
import { defaults } from "../src/shared";
import {
  position,
  INITIAL_FEN,
  parseGames,
  mainTrace,
  replay,
  legal,
} from "../src/game";

const load = (f: string) => JSON.parse(readFileSync("assets/" + f, "utf8"));
const model = load("players.json"),
  replies = load("replies.json");
test("individual repertoires are legal and style breaks close ties", () => {
  assert.equal(new Set(rivals.map((b) => b.elo)).size, rivals.length);
  assert.throws(() => rivalById("missing"));
  const p = position(INITIAL_FEN);
  for (const b of rivals) {
    for (const line of b.lines) {
      const board = p.clone();
      for (const san of line.split(" ")) {
        const move = parseSan(board, san);
        assert.ok(move, b.name + " " + san);
        board.play(move);
      }
    }
  }
  assert.equal(
    repertoire(
      rivalById("fox"),
      ["e2e4", "e7e5"],
      replay({ fen: INITIAL_FEN, moves: ["e2e4", "e7e5"] }).p,
    ),
    "f2f4",
  );
  // A quiet position: style may tip a close choice.
  const scored = legal(p).map((m) => ({ m, glance: 0, look: 0, deep: 0 }));
  const share = (id: string, test: (m: string) => boolean) => {
    let n = 0;
    for (let i = 0; i < 400; i++)
      n += +test(
        chooseReply(rivalById(id), p, "", scored, model, () => (i + 0.5) / 400),
      );
    return n / 400;
  };
  const knights = (m: string) => /^[bg]1/.test(m);
  assert.ok(share("raccoon", knights) > share("rabbit", knights));
});
test("bots misjudge less as their rating rises and finish won games", () => {
  const p = position(INITIAL_FEN);
  // One good move, one small error and one that loses a piece at once.
  const scored = [
    { m: "e2e4", glance: 30, look: 30, deep: 30 },
    { m: "a2a3", glance: 0, look: -40, deep: -70 },
    { m: "g2g4", glance: -100, look: -300, deep: -320 },
  ];
  const picks = (elo: number) => {
    const count: Record<string, number> = { e2e4: 0, a2a3: 0, g2g4: 0 };
    for (let i = 0; i < 1000; i++)
      count[
        chooseReply(
          { ...rivals[9], elo },
          p,
          "",
          scored,
          model,
          () => (i + 0.5) / 1000,
        )
      ]++;
    return count;
  };
  const errors = rivals.map((b) => picks(b.elo).g2g4);
  for (let i = 1; i < errors.length; i++) assert.ok(errors[i] <= errors[i - 1]);
  assert.ok(errors[0] > errors[9]);
  for (let i = 1; i < rivals.length; i++)
    assert.ok(poolRating(rivals[i].elo) > poolRating(rivals[i - 1].elo));
  const won = [
    { m: "e2e4", glance: 900, look: 1480, deep: 1480 },
    { m: "a2a3", glance: 900, look: 900, deep: 900 },
  ];
  assert.equal(
    chooseReply(rivals[0], p, "", won, model, () => 0.9),
    "e2e4",
  );
});
test("opening habits follow real games and stay legal", () => {
  const p = position(INITIAL_FEN);
  for (const b of rivals)
    for (let i = 0; i < 20; i++) {
      const m = habit(b, p, 0, replies, () => (i + 0.5) / 20);
      assert.ok(m && legal(p).includes(m));
    }
  assert.equal(habit(rivals[0], p, 30, replies), undefined);
});
test("clock increment, pause, takeback for either color, timeout and resignation", () => {
  const start = newMatch("fox", "Black", 1);
  const a = advance(start, "e2e4", 3000);
  assert.equal(a.times[0], 179000);
  assert.equal(takeBack(a), a);
  const b = advance(a, "e7e5", 6000);
  assert.deepEqual(takeBack(b), a);
  const c = advance(b, "f2f4", 5000);
  assert.deepEqual(takeBack(c), a);
  assert.equal(turn(c), "Black");
  assert.equal(timeLeft(c, "White", 5000), 176000);
  assert.equal(timeLeft(c, "Black", 5000), 171000);
  assert.equal(timeLeft({ ...c, remaining: 12000 }, "Black", 5000), 7000);
  assert.equal(flag(c).end?.result, "1-0");
  assert.equal(advance(c, "e5f4", 176001).end?.reason, "Time out");
  const final = resign(c);
  assert.equal(final.end?.result, "1-0");
  assert.equal(takeBack(final), final);
  const game = parseGames(matchPgn(final))[0];
  assert.equal(game.headers.get("WhiteElo"), "1500");
  assert.equal(game.headers.get("Black"), "You");
  assert.deepEqual(mainTrace(game).root.moves, c.moves);
  assert.match([...game.moves.mainline()][0].comments![0], /\[%clk 0:02:59\]/);
});
test("checkmate and threefold repetition end bot games with correct exported results", () => {
  const run = (moves: string[]) =>
    moves.reduce((m, u) => advance(m, u, 500), newMatch("otter", "White", 0));
  const mate = run(["f2f3", "e7e5", "g2g4", "d8h4"]);
  assert.equal(mate.end?.result, "0-1");
  assert.equal(mate.end?.reason, "Checkmate");
  assert.equal(viewMatch(mate).notation.at(-1), "Qh4#");
  assert.throws(() => advance(mate, "g1h3", 1));
  const cycle = ["g1f3", "g8f6", "f3g1", "f6g8"];
  const draw = run([...cycle, ...cycle]);
  assert.equal(draw.end?.reason, "Threefold repetition");
  assert.equal(parseGames(matchPgn(draw))[0].headers.get("Result"), "1/2-1/2");
});
test("real Stockfish opponents, rejection, cancellation and full-strength review isolation", async () => {
  const paths = pathsAt(resolve("engines")),
    bot = new BotSession(paths, model, replies),
    reviewer = new Pool(paths, "");
  const moves = ["a2a3", "e7e5", "g1f3"];
  const { p } = replay({ fen: INITIAL_FEN, moves });
  try {
    await assert.rejects(bot.turn("cat", ["a1a8"]), /Illegal/);
    await assert.rejects(
      bot.turn("cat", ["f2f3", "e7e5", "g2g4", "d8h4"]),
      /over/,
    );
    for (const b of rivals)
      assert.ok(legal(p).includes(await bot.turn(b.id, moves)));
    // A game that did not begin the usual way: Black moves first, a rook up.
    const root = { fen: "4k2r/8/8/8/8/8/8/4K3 b k - 0 40", moves: ["e8g8"] };
    const { move, mood } = await bot.think(
      "bear",
      root.moves,
      undefined,
      200,
      root.fen,
    );
    assert.ok(legal(replay(root).p).includes(move));
    assert.ok(mood!.top < -300, "it sees that it is lost: " + mood!.top);
    const lost = matchFrom(root, "bear", "Black");
    assert.equal(answer(rivalById("bear"), lost, mood!.top), "agree");
    // A knight up it hears nothing of a draw.
    const up = {
      fen: "r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2P1PN2/PP3PPP/R2Q1RK1 b - - 0 14",
      moves: [],
    };
    const ahead = await bot.think("bear", [], undefined, 400, up.fen);
    assert.equal(
      answer(
        rivalById("bear"),
        matchFrom(up, "bear", "White"),
        ahead.mood!.top,
      ),
      "refuse",
    );
    await assert.rejects(bot.think("bear", [], undefined, 200, "x"), /FEN/);
    const task = bot.turn("wolf", moves);
    bot.close();
    await assert.rejects(task, /canceled|disconnected/i);
    assert.ok(legal(p).includes(await bot.turn("fox", moves)));
    const result = await reviewer.search(
      {
        engine: "sf",
        root: { fen: INITIAL_FEN, moves: ["f2f3", "e7e5", "g2g4"] },
        pv: 2,
        budget: 18000,
      },
      defaults,
    );
    assert.equal(result.lines[0].pv[0], "d8h4");
    assert.equal(result.lines[0].mate, 1);
  } finally {
    bot.close();
    reviewer.close();
  }
});
test("every clock can be chosen, and a saved game keeps its own", () => {
  // Games saved before the other clocks were added still find theirs.
  assert.deepEqual(
    clocks.slice(0, 5).map((c) => [c.seconds, c.plus]),
    [
      [0, 0],
      [180, 2],
      [300, 0],
      [600, 0],
      [900, 10],
    ],
  );
  const shown = speeds.flatMap((s) => [...s.clocks]);
  assert.deepEqual(
    [...shown].sort((a, b) => a - b),
    clocks.map((_, i) => i).slice(1),
  );
  assert.equal(new Set(clocks.map((c) => c.name)).size, clocks.length);
  const fastest = (name: string) =>
    Math.max(
      ...speeds
        .find((s) => s.name === name)!
        .clocks.map((i) => clocks[i].seconds + 40 * clocks[i].plus),
    );
  assert.ok(fastest("Bullet") < 180 && fastest("Blitz") < 600);
});
test("an opponent paces itself by its clock", () => {
  const bullet = clocks.findIndex((c) => c.seconds === 60 && !c.plus),
    plusOne = clocks.findIndex((c) => c.seconds === 60 && c.plus === 1);
  assert.equal(thinkingTime(0, 0), 1100);
  assert.equal(thinkingTime(3, 600000), 1100);
  // Sixty moves in a minute without an increment never use up the clock.
  let left = 60000,
    longest = 0;
  for (let i = 0; i < 60; i++) {
    const t = thinkingTime(bullet, left);
    longest = Math.max(longest, t);
    left -= t;
  }
  assert.ok(left > 5000 && longest <= 1100, left + " ms left");
  // With an increment it never spends more than it gets back for long.
  assert.ok(thinkingTime(plusOne, 2000) <= 1000);
  assert.ok(thinkingTime(bullet, 500) >= 60);
});
