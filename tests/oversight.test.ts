// What the easiest opponents overlook, and that nobody else does. The scores
// are made up here, so none of this measures a strength.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { chooseReply, repertoire } from "../src/bot-engine";
import { exchange, loose } from "../src/explain";
import { INITIAL_FEN, legal, play, position } from "../src/game";
import type { Scored } from "../src/human";
import { blindness, overlook, theory } from "../src/oversight";
import { mirrorAt, rivalById, rivals } from "../src/rivals";
import { parseSquare } from "chessops/util";

const model = JSON.parse(readFileSync("assets/players.json", "utf8"));
/** A repeatable stream of numbers from 0 to 1. */
function stream(seed = 7) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
/** Scores from material alone: what a move takes, less what it leaves. */
const judged = (fen: string): Scored[] => {
  const p = position(fen);
  return legal(p).map((m) => {
    const q = p.clone(),
      to = parseSquare(m.slice(2, 4))!,
      took = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 }[
        p.board.getRole(to) ?? "king"
      ];
    play(q, m);
    const v = q.isCheckmate()
      ? 1490
      : 100 * (took - Math.max(0, ...loose(q, p.turn).map((x) => x.gain)));
    return { m, glance: v, look: v, deep: v };
  });
};
/** How often an opponent's choice has a property. */
const share = (id: string, fen: string, test: (m: string) => boolean) => {
  const p = position(fen),
    scored = judged(fen),
    rand = stream();
  let n = 0;
  for (let i = 0; i < 400; i++)
    n += +test(chooseReply(rivalById(id), p, "", scored, model, rand));
  return n / 400;
};
/** The move leaves a piece where it can be won. */
const hangs = (fen: string) => (m: string) => {
  const q = position(fen),
    side = q.turn;
  play(q, m);
  return loose(q, side).some((x) => x.gain >= 2);
};
// A bishop on c4 is attacked by the pawn on b5.
const threat =
  "rnbqkbnr/2pp1ppp/p7/1p2p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4";
// The knight on e5 stands there for nothing.
const gift =
  "r1bqkb1r/pppp1ppp/5n2/4n3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5";

test("only the opponents below 1100 overlook anything", () => {
  assert.deepEqual(
    rivals.map((b) => blindness(b.elo) > 0),
    rivals.map((b) => b.elo < 1100),
  );
  assert.equal(blindness(rivals[0].elo), 1);
  for (let i = 1; i < rivals.length; i++) {
    const [weak, strong] = [rivals[i - 1].elo, rivals[i].elo];
    assert.ok(blindness(weak) >= blindness(strong));
    assert.ok(theory(weak) <= theory(strong));
  }
  assert.equal(theory(1100), 16);
  assert.ok(theory(450) >= 2);
  // The others are given their moves back untouched, and no number is drawn.
  const scored = judged(threat);
  for (const b of rivals.filter((x) => x.elo >= 1100))
    assert.equal(
      overlook(b.elo, position(threat), "b7b5", scored, () => {
        throw Error("asked for chance");
      }).scored,
      scored,
    );
});
test("a weak opponent forgets an attacked piece, a better one less often", () => {
  const rate = (id: string) => share(id, threat, hangs(threat));
  const [pip, clover, ziggy, saffron] = [
    "otter",
    "rabbit",
    "raccoon",
    "cat",
  ].map(rate);
  assert.ok(
    pip > clover && clover > ziggy && ziggy > saffron,
    [pip, clover, ziggy, saffron].join(" "),
  );
  // Often, but not every time.
  assert.ok(pip > 0.3 && pip < 0.95, "Pip " + pip);
});
test("a weak opponent misses a free piece, and then plays something else", () => {
  const p = position(gift),
    e5 = parseSquare("e5")!;
  assert.ok(exchange(p, e5) >= 3);
  const rate = (id: string) => share(id, gift, (m) => m.endsWith("e5"));
  assert.ok(rate("otter") < rate("rabbit") && rate("rabbit") < rate("cat"));
  assert.ok(rate("otter") > 0.03, "it still finds some");
});
test("what is overlooked looks fine and never better than the best move", () => {
  const p = position(threat),
    scored = judged(threat),
    // Everything that can be missed is missed.
    { scored: seen, ignored } = overlook(450, p, "", scored, () => 0);
  assert.deepEqual([...ignored], [parseSquare("c4")!]);
  const top = Math.max(...scored.map((x) => x.deep));
  for (const x of seen) {
    const real = scored.find((y) => y.m === x.m)!;
    assert.ok(x.deep >= real.deep && x.deep <= top, x.m);
  }
  const quiet = seen.find((x) => x.m === "a2a3")!;
  assert.ok(quiet.deep > scored.find((x) => x.m === "a2a3")!.deep);
  // With open eyes nothing changes.
  assert.deepEqual(overlook(450, p, "", scored, () => 0.99).scored, scored);
});
test("a mate on the next move can be overlooked, for it and against it", () => {
  const mate = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
    p = position(mate),
    all = judged(mate);
  assert.ok(all.some((x) => x.deep === 1490));
  assert.ok(
    overlook(450, p, "", all, () => 0).scored.every((x) => x.deep < 1490),
  );
  const walks = all.map((x) =>
      x.m === "h2h3" ? { ...x, glance: 0, look: -1490, deep: -1490 } : x,
    ),
    seen = (r: number) =>
      overlook(450, p, "", walks, () => r).scored.find((x) => x.m === "h2h3")!;
  assert.ok(seen(0).deep > -200);
  assert.equal(seen(0.99).deep, -1490);
  // The only moves left are played, whatever is missed.
  const only = all.filter((x) => x.deep === 1490);
  assert.equal(
    chooseReply(rivals[0], p, "", only, model, () => 0),
    only[0].m,
  );
});
test("first moves are legal, differ, and suit the character", () => {
  const p = position(INITIAL_FEN);
  for (const b of [...rivals, mirrorAt(1200)]) {
    const rand = stream(3),
      seen = new Map<string, number>();
    for (let i = 0; i < 400; i++) {
      const m = repertoire(b, [], p, rand)!;
      assert.ok(legal(p).includes(m), b.name + " " + m);
      seen.set(m, (seen.get(m) ?? 0) + 1);
    }
    assert.equal(seen.size, Object.keys(b.first!).length, b.name);
    const most = [...seen].sort((x, y) => y[1] - x[1])[0][1];
    assert.ok(most > 100, b.name + " has a favorite");
  }
});
test("the opponent at the student's level carries its strength in its id", () => {
  const b = mirrorAt(1183);
  assert.equal(b.id, "mirror:1180");
  assert.deepEqual(rivalById(b.id), b);
  assert.equal(rivalById(mirrorAt(90).id).elo, rivals[0].elo);
  assert.equal(rivalById(mirrorAt(9000).id).elo, rivals.at(-1)!.elo);
  assert.throws(() => rivalById("mirror"));
  assert.throws(() => rivalById("mirror:abc"));
});
