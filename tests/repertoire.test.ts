import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeFen } from "chessops/fen";
import { INITIAL_FEN, mainTrace, parseGames, replay } from "../src/game";
import { mine, type Mine } from "../src/games";
import { slips } from "../src/mistakes";
import {
  better,
  branchOf,
  depths,
  exits,
  families,
  follow,
  instead,
  known,
  looks,
  inLine,
  numbered,
  tally,
  weakSpots,
} from "../src/repertoire";
import { accuracy } from "../src/accuracy";
import type { Row } from "../src/review";
import { theory } from "../src/theory";
import { known as positions } from "../scripts/known";
import type { Study } from "../src/store";
import { catalog, walk, type Replies } from "../src/training";
import { season, STUDENT } from "./season";
const book = Array.from("abcde", (k) =>
    readFileSync("assets/" + k + ".tsv", "utf8").trim(),
  ).join("\n"),
  replies: Replies = JSON.parse(readFileSync("assets/replies.json", "utf8"));
const items = season(),
  games = mine(items, STUDENT, book),
  ids = new Set(slips(items, STUDENT).map((x) => x.id));
const epd = (ucis: string[]) =>
  replay({ fen: INITIAL_FEN, moves: ucis }).history.map((p) =>
    makeFen(p.toSetup(), { epd: true }),
  );
/** A finished game of the student without a review, from its moves. */
function game(id: string, sans: string, over: Partial<Study> = {}): Study {
  const pgn =
    '[White "Arden"]\n[Black "Birch"]\n[Result "1-0"]\n\n' + sans + " 1-0";
  return {
    id,
    pgn,
    original: pgn,
    saved: [],
    attempts: [],
    date: 1,
    own: "White",
    ...over,
  };
}
const read = (...list: Study[]) => mine(list, STUDENT, book);
test("positions along a game are the ones the chess rules give", () => {
  const lines = [
    ...games.map((g) => g.ucis),
    ...catalog(book)
      .filter((_, n) => n % 9 === 0)
      .map((o) => walk(o.sans).ucis),
    // Castling on both sides, taking in passing, promotion and lost rooks.
    walk("e4 e6 e5 d5 exd6 Nf6 dxc7 Be7 cxb8=N Rxb8 Nf3 O-O".split(" ")).ucis,
    walk("e4 d5 e5 f5 Bb5+ c6 Nf3 g6 O-O Bg7 d4 a6".split(" ")).ucis,
    walk("d4 d5 Nc3 Nc6 Bf4 Bf5 Qd2 Qd7 O-O-O O-O-O Kb1 Kb8 Nf3 Nf6".split(" "))
      .ucis,
    walk("b4 a5 b5 c5 bxc6 Rxa6 cxb7".split(" ")).ucis,
    walk("g3 b6 Bg2 Bb7 Bxb7 Nc6 Bxa8 Qxa8 Nf3 Nd4 O-O Nxf3+".split(" ")).ucis,
    // The pawn on d4 is pinned to its king, so it cannot take in passing.
    walk("e4 d5 e5 d4 Nf3 Kd7 Qe2 Ke6 a3 Kf5 h3 Ke4 c4".split(" ")).ucis,
  ];
  for (const ucis of lines) {
    const at = follow(ucis),
      want = epd(ucis);
    for (const [n, w] of want.entries()) assert.equal(at(n), w, ucis.join(" "));
  }
  // Only some positions are asked for, and the last one may come twice.
  const at = follow(games[0].ucis),
    want = epd(games[0].ucis);
  assert.deepEqual([at(3), at(8), at(8)], [want[3], want[8], want[8]]);
});
test("known moves of a game without a review are the ones a review would name", () => {
  let same = 0;
  for (const g of games) {
    const labelled = known(g, positions),
      found = known({ ...g, rows: [] }, positions),
      review = Math.max(
        0,
        ...[...theory(parseGames(g.s.pgn)[0], positions)].map((i) => i + 1),
      );
    // A review takes a costly move out of the book, never the other way.
    assert.ok(labelled <= found, g.opening);
    if (found === review) same++;
    // The rest came back to a known position by another order of moves.
    else assert.ok(found > review, g.opening);
  }
  assert.ok(same > 0.8 * games.length, same + " of " + games.length);
});
test("tells apart who left the known moves first", () => {
  const [mine1] = looks(
    read(game("a", "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. Na3 Nf6 5. d3")),
    "white",
    positions,
  );
  assert.equal(mine1.left, "you");
  assert.equal(mine1.known, 6);
  assert.equal(mine1.turn!.ply, 6);
  const [theirs] = looks(
    read(game("b", "1. e4 e5 2. Nf3 Nc6 3. Bc4 a5 4. O-O Nf6")),
    "white",
    positions,
  );
  assert.equal(theirs.left, "foe");
  assert.equal(theirs.known, 5);
  assert.equal(theirs.turn!.ply, 6);
  // A game that ends inside the known moves was left by nobody.
  const [short] = looks(read(game("c", "1. e4 e5 2. Nf3")), "white", positions);
  assert.equal(short.left, undefined);
  assert.equal(short.turn, undefined);
  // An opponent who leaves and never sees an answer gives no turn.
  const [gone] = looks(
    read(game("d", "1. e4 e5 2. Nf3 Nc6 3. Bc4 a5")),
    "white",
    positions,
  );
  assert.equal(gone.left, "foe");
  assert.equal(gone.turn, undefined);
});
test("the same position counts as one, whatever the order of the moves", () => {
  const list = looks(
      read(
        game("a", "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. Na3 Nf6", { date: 1 }),
        game("b", "1. e4 e5 2. Bc4 Bc5 3. Nf3 Nc6 4. Na3 d6", { date: 2 }),
        game("c", "1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. Ng1 d6", { date: 3 }),
      ),
      "white",
      positions,
    ),
    all = exits(list, "you");
  assert.equal(all.length, 1);
  assert.equal(all[0].games, 3);
  assert.equal(all[0].played, "Na3");
  assert.equal(all[0].times, 2);
  assert.equal(all[0].g.id, "b");
  // Nobody reviewed these, so the answer is the move people usually play.
  const other = instead(all[0], book, replies)!;
  assert.equal(other.kind, "usual");
  assert.match(other.san, /^(c3|O-O|d3|b4|Nc3)$/);
});
test("a rare named position still knows its usual move", () => {
  const line = catalog(book).find(
    (o) =>
      o.sans.length >= 8 &&
      o.sans.length % 2 === 1 &&
      !replies[epd(walk(o.sans.slice(0, -1)).ucis).at(-1)!],
  )!;
  const start = walk(line.sans.slice(0, -1)),
    p = start.history.at(-1)!;
  const other = instead(
    {
      epd: makeFen(p.toSetup(), { epd: true }),
      games: 1,
      g: { sans: start.sans } as Mine,
      ply: start.sans.length,
      played: "a3",
      times: 1,
    },
    book,
    replies,
  );
  assert.equal(other?.kind, "usual");
});
test("families and variations add up, the most played first", () => {
  for (const side of ["white", "black"] as const) {
    const list = looks(games, side, positions),
      all = families(list);
    assert.equal(
      all.reduce((s, f) => s + f.games, 0),
      games.filter((g) => g.white === (side === "white")).length,
    );
    for (const [n, f] of all.entries()) {
      assert.ok(!n || all[n - 1].games >= f.games);
      assert.equal(f.won + f.drawn + f.lost, f.games);
      assert.equal(
        f.branches.reduce((s, b) => s + b.games, 0),
        f.games,
      );
      assert.equal(f.score === undefined, f.games < 3, f.name);
      if (f.score !== undefined)
        assert.ok(
          Math.abs(f.score - (100 * (f.won + f.drawn / 2)) / f.games) < 1e-9,
        );
      if (f.accuracy !== undefined)
        assert.ok(f.accuracy > 40 && f.accuracy <= 100, f.name);
    }
  }
  assert.equal(
    families(looks(games, "white", positions))[0].name,
    "Italian Game",
  );
});
test("the opening accuracy is the one Home would give", () => {
  let told = 0;
  for (const x of [
    ...looks(games, "white", positions),
    ...looks(games, "black", positions),
  ]) {
    const own = (r: Row) => r.white === x.g.white && r.phase === "Opening";
    if (x.accuracy === undefined) continue;
    told++;
    assert.ok(Math.abs(x.accuracy - accuracy(x.g.rows, own)) < 1e-9);
  }
  assert.ok(told > 20);
});
test("a game without a review counts for results, not for accuracy", () => {
  const bare = games.map((g) => ({ ...g, rows: [] })),
    all = tally(looks(bare, "white", positions)),
    full = tally(looks(games, "white", positions));
  assert.equal(all.score, full.score);
  assert.equal(all.accuracy, undefined);
  assert.equal(all.judged, 0);
  assert.ok(full.accuracy);
  assert.ok(full.judged > 3 && full.judged <= full.games);
  assert.deepEqual(weakSpots(looks(bare, "white", positions), ids), []);
  // Nothing at all is no reason for NaN.
  const none = tally([]);
  assert.equal(none.games, 0);
  assert.equal(none.score, undefined);
});
test("games that begin in another position have no opening", () => {
  const list = read(
    game("a", "1. Kd2 Kd7", {
      pgn: '[White "Arden"]\n[Black "Birch"]\n[Opening "Endgame"]\n[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n[Result "*"]\n\n1. Kd2 Kd7 *',
    }),
  );
  assert.equal(list.length, 1);
  assert.deepEqual(looks(list, "white", positions), []);
  // Files from elsewhere are not always written as tidily.
  const loose = read(
    game("b", "1. Kd2 Kd7", {
      pgn: list[0].s.pgn.replace('[FEN "', '[FEN  "'),
    }),
  );
  assert.equal(loose.length, 1);
  assert.deepEqual(looks(loose, "white", positions), []);
});
test("weak spots are the student's costly moves, and practice finds them", () => {
  for (const side of ["white", "black"] as const) {
    const list = looks(games, side, positions),
      spots = weakSpots(list, ids);
    assert.ok(spots.length > 5);
    for (const [n, x] of spots.entries()) {
      assert.ok(!n || spots[n - 1].cost >= x.cost);
      assert.ok(x.wrong >= 1 && x.wrong <= x.reached);
      assert.ok(x.ply < 24 && x.ply % 2 === (side === "white" ? 0 : 1));
      assert.equal(x.row.i, x.ply);
      assert.notEqual(better(x), x.played);
      assert.equal(x.epd, epd(x.g.ucis)[x.ply]);
      if (x.exercise) assert.ok(ids.has(x.exercise));
    }
    // Every early exercise belongs to one of the positions.
    const early = [...ids].filter((id) => {
      const [study, ply] = [
        id.slice(0, id.lastIndexOf(":")),
        id.split(":").at(-1)!,
      ];
      return +ply < 24 && list.some((x) => x.g.id === study);
    });
    const places = new Set(spots.map((x) => x.epd));
    assert.ok(early.length);
    for (const id of early) {
      const at = id.lastIndexOf(":"),
        g = games.find((x) => x.id === id.slice(0, at))!;
      assert.ok(places.has(epd(g.ucis)[+id.slice(at + 1)]), id);
    }
  }
});
test("the same mistake in several games is one weak spot", () => {
  const spots = weakSpots(looks(games, "white", positions), ids),
    top = spots[0],
    again = structuredClone({ ...top.g, s: undefined }) as unknown as Mine,
    good = structuredClone(again);
  again.s = good.s = top.g.s;
  again.id = "again";
  again.date++;
  good.id = "good";
  good.rows[top.ply].label = "Best";
  const [x] = weakSpots(looks([top.g, again, good], "white", positions), ids);
  assert.equal(x.wrong, 2);
  assert.equal(x.reached, 3);
  assert.equal(x.g.id, "again");
  // Only the first of them can be practiced, so that one is offered.
  assert.equal(x.exercise, top.g.id + ":" + x.ply);
  assert.ok(Math.abs(x.cost - 2 * x.row.loss) < 1e-9);
});
test("leaving moves carry a better or a usual one that is legal", () => {
  for (const side of ["white", "black"] as const) {
    const list = looks(games, side, positions);
    for (const who of ["you", "foe"] as const)
      for (const x of exits(list, who)) {
        const g = parseGames(x.g.s.pgn)[0],
          { nodes, history } = mainTrace(g);
        assert.equal(nodes[x.ply].data.san, x.played);
        assert.equal(makeFen(history[x.ply].toSetup(), { epd: true }), x.epd);
        const other = instead(x, book, replies);
        if (!other) continue;
        assert.notEqual(other.san, x.played);
        const p = history[x.ply].clone();
        assert.ok(other.san && p.turn === side);
      }
    const sum = depths(list).reduce((s, d) => s + d.you + d.foe, 0);
    assert.equal(sum, list.filter((x) => x.left).length);
  }
});
test("names and numbers are written as in the trainer", () => {
  assert.equal(branchOf("Italian Game"), "Main line");
  assert.equal(
    branchOf("Italian Game: Two Knights Defense, Knight Attack"),
    "Two Knights Defense",
  );
  assert.equal(numbered(6, "O-O"), "4. O-O");
  assert.equal(numbered(7, "h6"), "4... h6");
  assert.equal(inLine(["e4", "e5", "Nf3"]), "1. e4 e5 2. Nf3");
  assert.equal(inLine(["h6", "O-O"], 7), "4... h6 5. O-O");
});
test("three thousand games are read without a stall", () => {
  const many = Array.from({ length: 100 }, (_, n) =>
    games.map((g) => ({ ...g, id: g.id + "-" + n, date: g.date - n })),
  ).flat();
  const spent = () => {
    const from = performance.now(),
      list = looks(many, "black", positions);
    for (const f of families(list).slice(0, 1))
      for (const who of ["you", "foe"] as const) exits(f.list, who);
    weakSpots(list, ids);
    return performance.now() - from;
  };
  const best = Math.min(spent(), spent(), spent());
  console.log("3,000 games in " + best.toFixed(0) + " ms");
  // About 150 ms on a desktop PC. The machine that builds the releases is
  // several times slower, and its speed changes from run to run.
  assert.ok(best < 3000, best + " ms");
});
