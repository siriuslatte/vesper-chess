import assert from "node:assert/strict";
import test from "node:test";
import { parseSan } from "chessops/san";
import {
  greet,
  linesFor,
  notice,
  nudge,
  react,
  remember,
  type Past,
} from "../src/banter";
import { INITIAL_FEN, position, uci } from "../src/game";
import { common, kinds, own, type Kind } from "../src/lines";
import {
  advance,
  agree,
  newMatch,
  resign,
  takeBack,
  type Color,
  type Match,
} from "../src/match";
import { mirrorAt, rivalById, rivals } from "../src/rivals";

const start = (bot: string, side: Color, id = "game"): Match => ({
  ...newMatch(bot, side, 0),
  id,
});
const game = (bot: string, side: Color, moves: string[], id = "game") =>
  moves.reduce((m, u) => advance(m, u, 0), start(bot, side, id));
/** Plays the moves the way the app does. The opponent takes stock after each of its own. */
function follow(
  bot: string,
  side: Color,
  moves: string[],
  moods: Record<number, [number, number]> = {},
  title?: (sans: string[]) => string | undefined,
) {
  let m = start(bot, side);
  const memory = remember(m);
  for (const [k, [top, picked]] of Object.entries(moods))
    memory.moods.set(+k, { top, picked });
  let seen: ReturnType<typeof notice> = [];
  for (const u of moves) {
    m = advance(m, u, 0);
    if ((m.moves.length % 2 === 0) === (side === "White"))
      seen = notice(rivalById(bot), m, memory, { title });
  }
  return { m, memory, seen, kinds: seen.map((x) => x[0]) };
}
const said = (bot: string, kind: Kind) => linesFor(rivalById(bot), kind);
/** A line as it is written, before a piece or a name is filled in. */
const shape = (line: string) =>
  new RegExp(
    "^" +
      line.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\w+\}/g, ".+") +
      "$",
  );
const oneOf = (text: string | undefined, bot: string, kind: Kind) =>
  assert.ok(
    text && said(bot, kind).some((line) => shape(line).test(text)),
    `"${text}" is no ${kind} line of ${bot}`,
  );

test("every opponent has words for every occasion, and none are broken", () => {
  for (const b of rivals)
    for (const k of kinds) assert.ok(said(b.id, k).length, b.name + " " + k);
  assert.deepEqual(
    Object.keys(own).sort(),
    [...rivals.map((b) => b.id), "mirror"].sort(),
  );
  const fills: Partial<Record<Kind, string>> = {
    free: "{piece}",
    ouch: "{piece}",
    opening: "{opening}",
    favorite: "{opening}",
    gambit: "{opening}",
    moveUp: "{next}",
    sameOpening: "{opening}",
    youMated: "{n}",
    iMated: "{n}",
    youResigned: "{n}",
    streakYou: "{n}",
    streakMe: "{n}",
  };
  const all: string[] = [];
  for (const set of [common, ...Object.values(own)])
    for (const [k, lines] of Object.entries(set)) {
      assert.ok(kinds.includes(k as Kind), k);
      for (const t of lines) {
        all.push(t);
        assert.ok(t.length <= 80, "too long for the bubble: " + t);
        assert.ok(!/['"]|--|\s\s|^\s|\s$/.test(t), t);
        // Only the things that get filled in, and only where they do.
        for (const hole of t.match(/\{\w*\}?/g) || [])
          assert.equal(hole, fills[k as Kind], t);
      }
    }
  assert.equal(new Set(all).size, all.length, "a line is there twice");
  // An opening has to be named to be remarked on.
  for (const k of ["opening", "favorite", "gambit"] as const)
    for (const b of rivals)
      for (const t of said(b.id, k)) assert.match(t, /\{opening\}/);
});

test("a greeting in its own words, a different one after a break or an earlier game", () => {
  for (const b of rivals) {
    const m = start(b.id, "White", "first-" + b.id),
      hello = greet(b, m, remember(m));
    oneOf(hello, b.id, "hello");
    assert.ok(!common.hello.includes(hello), b.name + " introduces itself");
  }
  const bear = rivalById("bear"),
    paused = game("bear", "White", ["e2e4", "e7e5"]);
  assert.ok(common.resume.includes(greet(bear, paused, remember(paused))));
  const openers = (past: Past[]) =>
    Array.from({ length: 40 }, (_, i) => {
      const m = start("bear", "White", "again-" + i);
      return greet(bear, m, remember(m), past);
    });
  const after = (past: Past[], kind: Kind) =>
    openers(past).filter((t) => said("bear", kind).includes(t)).length;
  assert.ok(after(["lost", "won"], "revenge") > 10);
  assert.ok(after(["won", "lost"], "rematch") > 10);
  assert.equal(after(["won", "lost"], "revenge"), 0);
  assert.ok(after(["drawn"], "again") > 10);
});

test("it sees what is won, lost and traded on the board", () => {
  // The queen takes a guarded pawn and is taken.
  const queen = follow("bear", "White", [
    "e2e4",
    "e7e5",
    "d1h5",
    "b8c6",
    "h5f7",
    "e8f7",
  ]);
  assert.equal(queen.kinds[0], "queen");
  // A knight for a pawn is as good as free.
  const free = follow("bear", "White", [
    "e2e4",
    "e7e5",
    "g1f3",
    "d7d6",
    "f3e5",
    "d6e5",
  ]);
  assert.deepEqual(free.seen[0], ["free", 1, { piece: "knight" }]);
  // Pawn takes pawn, queen takes back.
  const swap = follow("bear", "White", ["e2e4", "d7d5", "e4d5", "d8d5"]);
  assert.match(swap.kinds[0], /^(trade|take)$/);
  assert.equal(swap.seen[0][1], 3);
  assert.ok(!swap.kinds.some((k) => /free|pawn|ouch/.test(k)));
  // Its knight walks into a pawn.
  const lost = ["e2e4", "b8c6", "d2d4", "c6b4", "c2c3", "b4d5", "e4d5", "e7e6"];
  assert.deepEqual(follow("bear", "White", lost).seen[0], [
    "ouch",
    1,
    { piece: "knight" },
  ]);
  // The queen falls to a discovered check.
  const fallen = follow("bear", "White", [
    "e2e4",
    "e7e5",
    "g1f3",
    "g8f6",
    "f3e5",
    "f6e4",
    "d1e2",
    "e4f6",
    "e5c6",
    "f8e7",
    "c6d8",
    "e8d8",
  ]);
  assert.equal(fallen.kinds[0], "myQueen");
});

test("a capture that can be taken back is only counted a move later", () => {
  // It takes a guarded knight with its bishop and says nothing about material.
  const lopez = ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5c6"];
  const first = follow("bear", "Black", lopez);
  assert.ok(!first.kinds.some((k) => /free|take|trade|pawn/.test(k)));
  assert.deepEqual(first.memory.owed?.piece, "knight");
  // The pawn takes back: an even trade.
  const even = follow("bear", "Black", [...lopez, "d7c6", "e1g1"]);
  assert.ok(even.kinds.includes("trade"));
  assert.ok(even.kinds.includes("castle"));
  assert.equal(even.memory.owed, undefined);
  // Nobody takes back, and the bishop steps away: that knight was free.
  const kept = follow("bear", "Black", [...lopez, "g8f6", "c6a4"]);
  assert.deepEqual(kept.seen[0], ["free", 1, { piece: "knight" }]);
});

test("checks, castling, forks and openings", () => {
  const check = follow("bear", "White", ["d2d4", "e7e5", "d4e5", "f8b4"]);
  assert.ok(check.kinds.includes("check"));
  assert.ok(check.kinds.includes("pawnDown"));
  assert.ok(
    follow("bear", "White", ["e2e4", "d7d5", "f1b5", "c7c6"]).kinds.includes(
      "checked",
    ),
  );
  assert.ok(
    follow("bear", "White", [
      "e2e4",
      "e7e5",
      "g1f3",
      "g8f6",
      "f1c4",
      "f8e7",
      "d2d3",
      "e8g8",
    ]).kinds.includes("castle"),
  );
  // The knight on c2 checks the king and attacks the rook, and nothing takes it.
  const fork = [
    "e2e4",
    "e7e5",
    "d1h5",
    "b8c6",
    "f1c4",
    "g7g6",
    "h5f3",
    "c6d4",
    "f3g3",
    "d4c2",
  ];
  assert.deepEqual(follow("raccoon", "White", fork).kinds.slice(0, 2), [
    "fork",
    "check",
  ]);
  // Here the queen simply takes the knight.
  const taken = ["e2e4", "b8c6", "g1f3", "c6b4", "f1c4", "b4c2"];
  assert.ok(!follow("raccoon", "White", taken).kinds.includes("fork"));

  const gambit = ["e2e4", "e7e5", "f2f4", "e5f4", "g1f3"],
    name = () => "King's Gambit Accepted: King's Knight's Gambit";
  // The daredevil plays this itself.
  const liked = follow("fox", "Black", gambit, {}, name).seen;
  assert.deepEqual(liked[0].slice(0, 2), ["favorite", 1]);
  assert.equal(liked[0][2]?.opening, "King's Gambit Accepted");
  assert.equal(follow("bear", "Black", gambit, {}, name).kinds[0], "gambit");
  const plain = follow("bear", "Black", gambit, {}, () => "Queen's Gambit");
  assert.equal(plain.kinds[0], "opening");
  // Names that say nothing are left alone.
  const dull = follow("bear", "Black", gambit, {}, () => "King's Pawn Game");
  assert.ok(!dull.kinds.includes("opening"));
});

test("it reacts to what its own search saw", () => {
  // Black to move after eight moves: its turns are 1, 3, 5 and 7.
  const lost = ["e2e4", "b8c6", "d2d4", "c6b4", "c2c3", "b4d5", "e4d5", "e7e6"];
  const felt = (last: [number, number], now: [number, number], bot = "wolf") =>
    follow(bot, "White", lost, { 5: last, 7: now }).kinds;
  // It expected to be fine and is not.
  assert.ok(felt([50, 40], [-300, -300]).includes("surprise"));
  // It knew its move was bad, and it was punished.
  assert.ok(felt([300, -100], [-110, -120]).includes("regret"));
  assert.ok(felt([300, -100], [-110, -120]).includes("ouch"));
  // Had it stood well after giving the knight, that was a sacrifice.
  assert.equal(felt([200, 190], [185, 180])[0], "planned");
  // Far ahead, a lost piece is a lost piece.
  assert.equal(felt([1200, 1200], [1200, 1200])[0], "ouch");
  // With a forced mate in hand it was a sacrifice, and the mate comes first.
  assert.deepEqual(felt([1480, 1480], [1490, 1490]).slice(0, 2), [
    "mate",
    "planned",
  ]);
  assert.ok(felt([-600, -600], [-1470, -1480]).includes("doomed"));

  // A quiet position, with nothing taken.
  const quiet = [
    "e2e4",
    "e7e5",
    "g1f3",
    "b8c6",
    "f1c4",
    "f8c5",
    "d2d3",
    "d7d6",
  ];
  const calm = (last: [number, number], now: [number, number], bot = "wolf") =>
    follow(bot, "White", quiet, { 5: last, 7: now }).kinds;
  assert.ok(calm([20, 10], [400, 400]).includes("gift"));
  // It does not thank the player for a chance it then lets go.
  assert.ok(!calm([20, 10], [400, 0]).includes("gift"));
  assert.ok(calm([300, -100], [250, 240]).includes("relief"));
  assert.deepEqual(calm([20, 10], [30, 20]), []);
  // The beginner misses most of this. The master misses none of it.
  const sees = (bot: string) =>
    Array.from({ length: 60 }, (_, i) => {
      let m = start(bot, "White", "notice-" + i);
      const memory = remember(m);
      memory.moods.set(5, { top: 20, picked: 10 });
      memory.moods.set(7, { top: 400, picked: 400 });
      for (const u of quiet) m = advance(m, u, 0);
      return notice(rivalById(bot), m, memory).some((x) => x[0] === "gift");
    }).filter(Boolean).length;
  assert.equal(sees("wolf"), 60);
  assert.ok(sees("otter") > 5 && sees("otter") < 30);
});

test("take-backs, the clock and the end of the game", () => {
  const bear = rivalById("bear");
  let m = game("bear", "White", ["e2e4", "e7e5", "g1f3", "b8c6"]);
  const memory = remember(m);
  memory.moods.set(3, { top: 10, picked: 10 });
  const back = (from: Match) => {
    const to = takeBack(from);
    return [to, react(bear, from, to, memory)] as const;
  };
  let line: string | undefined;
  [m, line] = back(m);
  oneOf(line, "bear", "takeback");
  // What it saw after that point never happened.
  assert.equal(memory.moods.size, 0);
  m = advance(advance(m, "g1f3", 0), "b8c6", 0);
  [m, line] = back(m);
  assert.equal(line, undefined);
  m = advance(advance(m, "g1f3", 0), "b8c6", 0);
  [m, line] = back(m);
  oneOf(line, "bear", "takebacks");
  // The player to move, the opponent waiting.
  oneOf(nudge(bear, m, memory, "slow"), "bear", "slow");
  oneOf(nudge(bear, m, memory, "slow"), "bear", "slow");
  assert.equal(nudge(bear, m, memory, "slow"), undefined);
  oneOf(nudge(bear, m, memory, "hurry"), "bear", "hurry");
  assert.equal(nudge(bear, m, memory, "hurry"), undefined);
  // Nothing while the player is on the move or the game is only paused.
  assert.equal(react(bear, m, advance(m, "g1f3", 0), memory), undefined);
  assert.equal(react(bear, m, { ...m, remaining: 5 }, memory), undefined);

  const done = resign(m);
  oneOf(react(bear, m, done, memory), "bear", "wonResign");
  assert.equal(react(bear, done, done, memory), undefined);

  // The player mates with Black.
  const fool = ["f2f3", "e7e5", "g2g4"],
    before = game("bear", "Black", fool),
    mated = advance(before, "d8h4", 0);
  const end = (past: Past[], id = "end") =>
    react(bear, { ...before, id }, { ...mated, id }, remember(before), {
      past,
    });
  oneOf(end([]), "bear", "lostFirst");
  oneOf(end(["won", "lost"]), "bear", "lost");
  const later = Array.from({ length: 30 }, (_, i) =>
    end(["won", "won"], "up-" + i),
  );
  // After a few wins it sends the player on to the next opponent, by name.
  const next = rivals[rivals.indexOf(bear) + 1].name;
  assert.ok(later.some((t) => t!.includes(next)));
  assert.ok(later.every((t) => t && !t.includes("{")));
  // The strongest opponent has nobody to send the player to.
  const top = rivals.at(-1)!;
  for (let i = 0; i < 20; i++) {
    const a = { ...before, bot: top.id, id: "top-" + i },
      z = { ...mated, bot: top.id, id: "top-" + i };
    oneOf(
      react(top, a, z, remember(a), { past: ["won", "won"] }),
      top.id,
      "lost",
    );
  }

  // Sam Loyd's stalemate in ten moves: Black has no move left.
  const loyd =
    "e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6".split(
      " ",
    );
  for (const [side, kind] of [
    ["White", "stalemateLucky"],
    ["Black", "stalemateSad"],
  ] as const) {
    const open = game("bear", side, loyd),
      shut = advance(open, "c8e6", 0);
    assert.equal(shut.end?.reason, "Stalemate");
    oneOf(react(bear, open, shut, remember(open)), "bear", kind);
  }
});

test("over a whole game it talks now and then, and does not repeat itself", () => {
  // A game an opponent played with White, as the app would follow it.
  const sans =
    "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Bc4 Nf6 O-O Qe7 Bg5 c6 f4 d5 exd5 Qc5 Re1+ Be6 Bxf6 gxf6 Rd1 Qxd4+ Rxd4 Bc5 c3 Bd7 Kf2 O-O dxc6 Bxc6 Na3 Rfd8 g3 Rxd4 cxd4 Bxd4+ Ke1 Bxb2 Bxf7+ Kxf7 f5 Bxa1 h3 Be4 Ke2 Bh1 Ke3 Rf8 Nb5 Be5 g4 Rg8 Kf2 Ke7 Nc3 Kf8 Na4 Kg7 Nc5 Bf4 Ne6+ Kh8 a3 Be3+ Kxe3 h6 Nc7 Bc6 Kd3 Bd7 Kd2 Ba4 Ne6 Bb3 Ke3 Re8 Kd4 Rxe6 fxe6 Bxe6 g5 fxg5 Ke4 Bf7 Ke5 Bd5 Kxd5 b5 Kd6 h5 Kc6 g4 h4 Kh7 Kd5 g3 Kc6 Kh6 Kd6 b4 axb4 g2 Kd5 Kg6 Ke6 Kg7 b5 Kh6 Ke7 g1=Q Kd7".split(
      " ",
    );
  const p = position(INITIAL_FEN),
    moves = sans.map((san) => {
      const move = uci(p, parseSan(p, san)!);
      p.play(parseSan(p, san)!);
      return move;
    });
  for (const b of rivals) {
    let m = start(b.id, "Black", "long-" + b.id);
    const memory = remember(m),
      heard = [greet(b, m, memory)];
    for (const u of moves) {
      const next = advance(m, u, 0),
        line = react(b, m, next, memory, {
          title: () => "Scotch Game",
        });
      if (line) {
        assert.ok(!/[{}]|undefined/.test(line), line);
        heard.push(line);
      }
      m = next;
    }
    // Often enough to feel alive, not after every move.
    assert.ok(
      heard.length >= 12 && heard.length <= 40,
      b.name + " " + heard.length,
    );
    assert.equal(new Set(heard).size, heard.length, b.name + " repeats itself");
    // Quiet stretches get a thought of its own.
    assert.ok(
      memory.said.some((t) => said(b.id, "idle").includes(t)),
      b.name + " never thinks aloud",
    );
    assert.ok(heard.some((t) => t.includes("Scotch Game")));
  }
});

test("it remembers how the last game went", () => {
  const bear = rivalById("bear"),
    all = (past: Past[], last?: Parameters<typeof greet>[4]) =>
      Array.from({ length: 40 }, (_, i) => {
        const m = start("bear", "White", "memory-" + i);
        return greet(bear, m, remember(m), past, last);
      });
  const mated = all(["won"], { result: "won", how: "Checkmate", moves: 31 });
  assert.ok(mated.some((t) => /31/.test(t)));
  assert.ok(mated.every((t) => !/[{}]|undefined/.test(t)));
  // It never claims a mate that was none.
  const quiet = all(["won"], { result: "won", how: "Time out", moves: 31 });
  assert.ok(quiet.every((t) => !/31|mate/i.test(t)));
  assert.ok(
    all(["lost"], { result: "lost", how: "Resignation", moves: 18 }).some((t) =>
      /18/.test(t),
    ),
  );
  const row = all(["lost", "won", "won", "won"]);
  assert.ok(row.some((t) => /three/i.test(t)));
  assert.ok(row.every((t) => /^[A-Z“]/.test(t)));
  // The same opening again is worth a word, once.
  const memory = remember(start("bear", "White")),
    m = game("bear", "White", ["e2e4", "e7e5", "g1f3", "b8c6"]),
    seen = (opening: string) =>
      notice(bear, m, memory, {
        title: () => "Scotch Game",
        last: { result: "won", how: "Checkmate", moves: 20, opening },
      }).map((x) => x[0]);
  assert.ok(seen("Scotch Game").includes("sameOpening"));
  assert.ok(!seen("Italian Game").includes("sameOpening"));
});
test("it resigns and agrees to its own draw in words that fit", () => {
  const bear = rivalById("bear"),
    m = game("bear", "White", ["e2e4", "e7e5"]);
  oneOf(
    react(bear, m, resign(m, "Black"), remember(m), { past: ["won"] }),
    "bear",
    "resigns",
  );
  const asked = { ...m, asked: m.moves.length };
  oneOf(react(bear, asked, agree(asked), remember(m)), "bear", "agreed");
  oneOf(react(bear, m, agree(m), remember(m)), "bear", "agree");
});
test("the opponent at the student's level has a voice and sends nobody away", () => {
  const echo = mirrorAt(1230),
    m = game(echo.id, "White", ["f2f3", "e7e5", "g2g4"]),
    first = start(echo.id, "White");
  assert.ok(
    linesFor(echo, "hello").includes(greet(echo, first, remember(first))),
  );
  for (let i = 0; i < 20; i++) {
    const a = { ...m, side: "Black" as const, id: "echo-" + i },
      z = advance(a, "d8h4", 0);
    assert.ok(z.end?.reason === "Checkmate");
    const text = react(echo, a, z, remember(a), { past: ["won", "won"] })!;
    assert.ok(linesFor(echo, "lost").includes(text), text);
  }
});
