import { test } from "node:test";
import assert from "node:assert/strict";
import { makeSquare } from "chessops/util";
import {
  again,
  answered,
  badgeOf,
  classics,
  full,
  judge,
  length,
  look,
  master,
  moments,
  plyOf,
  points,
  readShelf,
  reason,
  record,
  remember,
  share,
  state,
  total,
  unroll,
  upNext,
  type Classic,
  type Shelf,
  type Turn,
} from "../src/classics";
import { legal, play } from "../src/game";
import { facts, given, type Row } from "../src/review";
import type { Line, Query } from "../src/shared";
const game = (id: string) => classics.find((c) => c.id === id)!;
const line = (cp: number, ...pv: string[]): Line =>
  ({ cp, pv, depth: 12, tb: 0, nodes: 150000 }) as Line;
/** An engine that knows a score for a few moves, the best one first. */
const engine =
  (scores: Record<string, number>, asked: Query[] = []) =>
  async (q: Query) => {
    asked.push(q);
    const all = Object.entries(scores).map(([m, cp]) => line(cp, m)),
      lines = q.only
        ? all.filter((l) => l.pv[0] === q.only)
        : all.slice(0, q.pv);
    return { lines, info: {} } as never;
  };
const found = (c: Classic, i: number): Turn => ({
  move: unroll(c).ucis[plyOf(c, i)],
  points: full,
  label: "Best",
  loss: 0,
});
test("Every game is legal, decisive and long enough", () => {
  assert.ok(classics.length >= 40);
  assert.equal(new Set(classics.map((c) => c.id)).size, classics.length);
  for (const c of classics) {
    const { at, ucis } = unroll(c),
      moves = Math.ceil(ucis.length / 2),
      black = +(c.winner === "black");
    assert.ok(moves >= 20 && moves <= 60, c.id + " has " + moves + " moves");
    assert.ok(c.white && c.black && c.event && c.opening, c.id);
    assert.ok(c.year >= 1850 && c.year <= 2026, c.id);
    // The student begins after the opening, with a move of the winner.
    assert.equal(c.from % 2, black, c.id);
    assert.ok(c.from >= 6 && length(c) >= 12, c.id);
    assert.equal(c.key % 2, black, c.id);
    assert.ok(c.key >= c.from && c.key < ucis.length, c.id);
    // Whoever is mated has lost.
    if (at.at(-1)!.isCheckmate())
      assert.notEqual(at.at(-1)!.turn, c.winner, c.id);
  }
});
test("The shelf has both sides, many players, women among them", () => {
  const black = classics.filter((c) => c.winner === "black").length;
  assert.ok(black >= 15 && classics.length - black >= 15);
  const winners = new Map<string, number>();
  for (const c of classics)
    winners.set(c[c.winner], (winners.get(c[c.winner]) || 0) + 1);
  assert.ok(winners.size >= 25);
  assert.ok(Math.max(...winners.values()) <= 3);
  for (const name of [
    "Vera Menchik",
    "Nona Gaprindashvili",
    "Maia Chiburdanidze",
    "Judit Polgár",
    "Hou Yifan",
  ])
    assert.ok(winners.has(name), name);
  // Every time has its games, and they stand in the order of their years.
  const years = classics.map((c) => c.year);
  assert.deepEqual(
    years,
    years.toSorted((a, b) => a - b),
  );
  for (const [from, to] of [
    [1851, 1899],
    [1900, 1945],
    [1946, 1989],
    [1990, 2026],
  ])
    assert.ok(years.filter((y) => y >= from && y <= to).length >= 6, "" + from);
  // Rows of six and rows of four are full.
  assert.equal(classics.length % 12, 0);
});
test("The famous moves stand where the shelf shows them", () => {
  for (const [id, san] of [
    ["immortal", "Qf6+"],
    ["byrne-fischer", "Be6"],
    ["levitsky-marshall", "Qg3"],
    ["petrosian-spassky", "Qh8+"],
    ["kasparov-topalov", "Rxd4"],
    ["topalov-shirov", "Bh3"],
  ])
    assert.equal(unroll(game(id)).sans[game(id).key], san);
  assert.equal(master(game("bai-ding")), "Ding");
  assert.equal(master(game("byrne-fischer")), "Fischer");
});
test("Points follow the master first and the check second", () => {
  const theirs = { a: 0.7 };
  assert.equal(points(true, { loss: 0.3, a: 0.4 }, theirs), 10);
  assert.equal(points(false, { loss: 0.02, a: 0.68 }, theirs), 8);
  // Better than a master's slip is as good as it, whatever it loses.
  assert.equal(points(false, { loss: 0.08, a: 0.72 }, theirs), 8);
  assert.equal(points(false, { loss: 0.04, a: 0.66 }, theirs), 5);
  assert.equal(points(false, { loss: 0.1, a: 0.6 }, theirs), 2);
  assert.equal(points(false, { loss: 0.11, a: 0.59 }, theirs), 0);
});
test("A guess is judged next to the move of the game", async () => {
  const c = game("byrne-fischer"),
    { at, ucis } = unroll(c),
    real = ucis[c.key],
    others = legal(at[c.key]).filter((m) => m !== real),
    asked: Query[] = [];
  const ask = remember(
    engine({ [real]: 300, [others[0]]: 290, [others[1]]: -900 }, asked),
  );
  await look(c, c.key, real, ask);
  const before = asked.length,
    hit = await judge(c, c.key, real, ask);
  // The check was already done while the student was thinking.
  assert.equal(asked.length, before);
  assert.equal(hit.turn.points, 10);
  assert.equal(hit.turn.loss, 0);
  assert.equal((await judge(c, c.key, others[0], ask)).turn.points, 8);
  const miss = await judge(c, c.key, others[1], ask);
  assert.equal(miss.turn.points, 0);
  assert.equal(miss.turn.label, "Blunder");
  assert.deepEqual((await judge(c, c.key, "", ask)).turn, {
    move: "",
    points: 0,
    label: "",
    loss: 0,
  });
  // As good as a slip of the master, so it is not called a mistake.
  const [best, mine] = others,
    slip = remember(engine({ [best]: 500, [mine]: 100, [real]: -100 })),
    better = await judge(c, c.key, mine, slip);
  assert.ok(better.turn.loss > 0.05);
  assert.equal(better.turn.points, 8);
  assert.equal(better.turn.label, "");
  assert.notEqual((await judge(c, c.key, real, slip)).turn.label, "");
});
test("A move of the master wears no badge that blames it", () => {
  const badge = (label: string, loss: number) =>
    badgeOf({ label, loss } as Row);
  assert.equal(badge("Great", 0), "Great");
  assert.equal(badge("Good", 0.04), "Good");
  assert.equal(badge("Inaccuracy", 0.04), undefined);
  assert.equal(badge("Good", 0.06), undefined);
});
test("A question is asked again only after it failed", async () => {
  let calls = 0;
  const ask = remember(async () => {
    if (++calls === 1) throw Error("busy");
    return { lines: [], info: {} } as never;
  });
  const q = { root: { fen: "", moves: [] }, pv: 2 } as unknown as Query;
  await assert.rejects(ask(q));
  await ask(q);
  await ask(q);
  assert.equal(calls, 2);
});
test("An answer belongs to the position it was asked about", async () => {
  let calls = 0;
  const ask = remember(async () => {
    calls++;
    return { lines: [], info: {} } as never;
  });
  // The queen can be taken after the master's move and after the guess.
  for (const move of ["b1c3", "g1f3", "b1c3"])
    await ask({
      root: { fen: "", moves: [move] },
      pv: 1,
      only: "g4d1",
    } as unknown as Query);
  assert.equal(calls, 2);
});
test("The coach names the piece a master offers", async () => {
  let offers = 0;
  for (const c of classics) {
    const { at, ucis } = unroll(c);
    for (let i = 0; i < length(c); i++) {
      const ply = plyOf(c, i),
        move = ucis[ply],
        p = at[ply];
      if (!facts(p, [move]).sac) continue;
      const after = p.clone();
      play(after, move);
      const pieces = new Map(
          [...after.board].map(([s, x]) => [makeSquare(s) as string, x]),
        ),
        // The other side leaves everything alone.
        declines = legal(after).find((m) => !pieces.has(m.slice(2, 4)))!,
        other = legal(p).find((m) => m !== move)!;
      const row = await look(c, ply, move, async (q) => {
        const lines = q.only
          ? [line(-60, q.only)]
          : [line(60, move, declines), line(-300, other)];
        return { lines, info: {} } as never;
      });
      const where = c.id + " " + ply;
      // A piece that was there to be taken before is not offered again.
      if (!facts(p, [move], at[ply - 1]).sac) {
        assert.notEqual(row.label, "Brilliant", where);
        continue;
      }
      if (row.label !== "Brilliant") continue;
      offers++;
      const on = given(row)!,
        piece = pieces.get(on);
      assert.equal(piece?.color, p.turn, where);
      assert.equal(row.acceptance?.[0], move, where);
      for (const text of [reason(c, row, true), reason(c, row, false)]) {
        assert.match(
          text,
          on === move.slice(2, 4)
            ? RegExp(" sacrifices? (your|the) " + piece!.role)
            : RegExp(" leaves? (your|the) " + piece!.role + " on " + on),
          where,
        );
        assert.ok(text.length < 110, text);
      }
    }
  }
  assert.ok(offers >= 50, offers + " offers");
});
test("The coach names the master, or says you", async () => {
  const say = async (id: string, san: string, best = san) => {
    const c = game(id),
      { at, sans, ucis } = unroll(c),
      ply = sans.indexOf(san),
      // Another move, much worse, or much better than the one of the game.
      other = legal(at[ply]).find((m) => m !== ucis[ply])!;
    const ask = engine(
        best === san
          ? { [ucis[ply]]: 40, [other]: 20 }
          : { [other]: 500, [ucis[ply]]: -100 },
      ),
      row = await look(c, ply, ucis[ply], ask);
    return [reason(c, row, true), reason(c, row, false)];
  };
  assert.deepEqual(await say("immortal", "Bxb5"), [
    "You win a pawn.",
    "Anderssen wins a pawn.",
  ]);
  assert.deepEqual(await say("tal-smyslov", "O-O-O"), [
    "You castle.",
    "Tal castles.",
  ]);
  // More is said than that a pawn is under attack.
  assert.deepEqual(await say("tal-smyslov", "d4"), [
    "You take space in the center.",
    "Tal takes space in the center.",
  ]);
  assert.deepEqual(await say("pillsbury-gunsberg", "Kc4"), ["", ""]);
  // Two pieces of one kind are told apart, or only one is named.
  assert.deepEqual(await say("gaprindashvili-andersson", "Nb6"), [
    "You attack the knight and save your knight.",
    "Gaprindashvili attacks the knight.",
  ]);
  // Nothing to show on the board, so nothing is said.
  assert.deepEqual(await say("karpov-kasparov", "Qf6"), ["", ""]);
  // Where the check disagrees, the words stay with the board.
  assert.deepEqual(await say("tal-smyslov", "O-O-O", "other"), [
    "You castle.",
    "Tal castles.",
  ]);
});
test("Every sentence of the coach is one short sentence", async () => {
  for (const c of classics) {
    const { ucis } = unroll(c);
    for (let i = 0; i < length(c); i += 3) {
      const ply = plyOf(c, i),
        row = await look(c, ply, ucis[ply], engine({ [ucis[ply]]: 60 }));
      for (const text of [reason(c, row, true), reason(c, row, false)]) {
        assert.ok(text.length < 110, text);
        assert.doesNotMatch(text, /\{|\}|undefined|\.\s\S/, text);
      }
    }
  }
});
test("A game is left, resumed, finished and played again", () => {
  const c = game("rbyrne-fischer");
  let shelf: Shelf = {};
  assert.equal(state(c, shelf[c.id]), "new");
  assert.equal(upNext(shelf), classics[0]);
  for (let i = 0; i < 5; i++) shelf = answered(shelf, c, found(c, i));
  shelf = readShelf(JSON.stringify(shelf));
  assert.equal(shelf[c.id].turns.length, 5);
  assert.equal(state(c, shelf[c.id]), "open");
  assert.equal(shelf[c.id].best, undefined);
  assert.equal(upNext(shelf), c);
  for (let i = 5; i < length(c); i++)
    shelf = answered(shelf, c, { ...found(c, i), points: i % 2 ? 0 : 10 });
  shelf = readShelf(JSON.stringify(shelf));
  assert.equal(state(c, shelf[c.id]), "done");
  const best = shelf[c.id].best!;
  assert.equal(best.of, length(c) * 10);
  assert.deepEqual(best, total(c, shelf[c.id].turns));
  assert.deepEqual(record(shelf), { games: 1, average: share(best) });
  // A worse second try does not replace the first.
  shelf = again(shelf, c);
  assert.equal(state(c, shelf[c.id]), "new");
  for (let i = 0; i < length(c); i++)
    shelf = answered(shelf, c, { move: "", points: 0, label: "", loss: 0 });
  assert.deepEqual(shelf[c.id].best, best);
  assert.equal(shelf[c.id].plays, 2);
  assert.notEqual(upNext(shelf, c.id), c);
});
test("Damaged or foreign saves do no harm", () => {
  for (const text of [null, "", "nonsense", "[]", "7", "null"])
    assert.deepEqual(readShelf(text), {});
  const c = classics[0],
    saved = {
      gone: { turns: [], plays: 3 },
      [c.id]: {
        plays: "many",
        turns: [found(c, 0), { move: "a1a8" }, found(c, 1)],
        best: { points: 4 },
      },
    };
  const shelf = readShelf(JSON.stringify(saved));
  assert.deepEqual(Object.keys(shelf), [c.id]);
  assert.deepEqual(shelf[c.id], { plays: 0, turns: [found(c, 0)] });
  assert.deepEqual(record({}), { games: 0, average: undefined });
});
test("The best and the worst moment", () => {
  const c = game("byrne-fischer"),
    key = (c.key - c.from) / 2,
    turns = Array.from({ length: length(c) }, (_, i) => found(c, i));
  assert.equal(moments(c, turns).best, key);
  assert.equal(moments(c, turns).worst, undefined);
  turns[2] = { ...turns[2], label: "Brilliant" };
  assert.equal(moments(c, turns).best, 2);
  const other = (i: number) =>
    legal(unroll(c).at[plyOf(c, i)]).find((m) => m !== found(c, i).move)!;
  turns[4] = { move: other(4), points: 0, label: "Blunder", loss: 0.4 };
  turns[6] = { move: other(6), points: 0, label: "Mistake", loss: 0.15 };
  turns[8] = { move: "", points: 0, label: "", loss: 0 };
  assert.equal(moments(c, turns).worst, 4);
  assert.equal(total(c, turns).found, turns.length - 3);
});
