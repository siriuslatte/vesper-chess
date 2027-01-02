import test from "node:test";
import assert from "node:assert/strict";
import { explain } from "../src/explain";
import { mainTrace, parseGames, position } from "../src/game";
import { classify, ep, type Row } from "../src/review";
import { odds, slope } from "../src/odds";
import { theory } from "../src/theory";
import { known } from "../scripts/known";
import { season } from "./season";
import { defaults, type Line } from "../src/shared";
const line = (of: { cp?: number; mate?: number }, move = "e2e4"): Line => ({
  pv: [move],
  depth: 20,
  tb: 0,
  nodes: 1000,
  ...of,
});
/** The score that is worth so many points to a player of 1500. */
const cp = (points: number, rating = 1500) => ({
  cp: Math.log(points / (1 - points)) / slope(rating),
});
type Case = {
  /** What the best, the second and the played move are worth. */
  best: number;
  second?: number;
  played?: number;
};
function row({ best, second, played }: Case, more: Partial<Row> = {}): Row {
  const b = line(cp(best)),
    a = played === undefined ? b : line(cp(played), "a2a3"),
    s = second === undefined ? undefined : line(cp(second), "h2h3");
  return {
    refined: true,
    phase: "Middlegame",
    best: b,
    actual: a,
    second: s,
    b: ep(b),
    a: ep(a),
    loss: ep(b) - ep(a),
    gap: s ? ep(b) - ep(s) : 0,
    ...more,
  } as Row;
}
const label = (r: Row, sac = false, prev?: Row, rating = 1500, book = false) =>
  classify(r, prev, book, rating, defaults, sac);
/** The move before, by the opponent, who had `best` and gave some away. */
const before = (best: number, played = best) => row({ best, played });
test("Great is the only good move", () => {
  const only = { best: 0.6, second: 0.45 };
  assert.equal(label(row(only)), "Great");
  assert.equal(label(row({ best: 0.6, second: 0.55 })), "Best");
  // Also in a game that was won before, when it would not be won any more.
  assert.equal(label(row({ best: 0.95, second: 0.7 })), "Great");
  assert.equal(label(row({ best: 0.95, second: 0.8 })), "Best");
  // The best of bad moves is no find.
  assert.equal(label(row({ best: 0.3, second: 0.1 })), "Best");
  // A move anyone finds is one for beginners only, a recapture for nobody.
  assert.equal(label(row(only, { easy: true })), "Best");
  assert.equal(
    label(row(only, { easy: true }), false, undefined, 700),
    "Great",
  );
  assert.equal(label(row(only, { routine: true })), "Best");
});
test("Brilliant is a sound sacrifice that is the best move", () => {
  // One of several good moves will do, but it has to be the best of them.
  assert.equal(label(row({ best: 0.6, second: 0.6 }), true), "Brilliant");
  assert.equal(
    label(row({ best: 0.6, second: 0.59, played: 0.585 }), true),
    "Excellent",
  );
  // A game that is won already does not matter. A bad position does.
  assert.equal(label(row({ best: 0.99, second: 0.985 }), true), "Brilliant");
  assert.notEqual(label(row({ best: 0.3, second: 0.2 }), true), "Brilliant");
  // In the endgame it has to be the only good move.
  const late = { phase: "Endgame" };
  assert.notEqual(
    label(row({ best: 0.6, second: 0.57 }, late), true),
    "Brilliant",
  );
  assert.equal(label(row({ best: 0.6, second: 0.4 }, late), true), "Brilliant");
});
test("errors are named the way Chess.com names them", () => {
  // Losing a piece at once is a Blunder. As much lost slowly is a Mistake.
  const large = { best: 0.6, played: 0.3 };
  assert.equal(label(row(large, { cost: 3 })), "Blunder");
  assert.equal(label(row(large, { cost: 0 })), "Mistake");
  assert.equal(label(row({ best: 0.9, played: 0.15 })), "Blunder");
  assert.equal(label(row({ best: 0.6, played: 0.45 }, { cost: 3 })), "Mistake");
  // After an error of the opponent the chance is missed, also from equality.
  const error = before(0.6, 0.4);
  assert.equal(label(row(large, { cost: 0 }), false, error), "Miss");
  assert.equal(label(row(large, { cost: 3 }), false, error), "Blunder");
  assert.equal(label(row({ best: 0.45, played: 0.3 }), false, error), "Miss");
  assert.equal(
    label(row({ best: 0.3, played: 0.15 }), false, error),
    "Mistake",
  );
  assert.equal(
    label(row({ best: 0.6, played: 0.45 }), false, before(0.6, 0.55)),
    "Mistake",
  );
});
test("a line that leaves a trap for the opponent is Tricky", () => {
  const r = row({ best: 0.6, played: 0.5 });
  assert.equal(label({ ...r, threat: r.best }), "Tricky");
});
test("mates have rules of their own", () => {
  const case_ = (best: Line, actual: Line) =>
      label(row({ best: 0.5 }, { best, actual, b: ep(best), a: ep(actual) })),
    // A mate that got away: a short one always counts, a long one only if the
    // win went with it.
    missed = (n: number, cp: number) =>
      case_(line({ mate: n }), line({ cp }, "a2a3"));
  assert.equal(missed(2, 900), "Miss");
  assert.equal(missed(6, 900), "Good");
  assert.equal(missed(6, 50), "Miss");
  // Running into mate matters less in a game that is lost anyway.
  const into = (n: number, cp: number) =>
    case_(line({ cp }), line({ mate: -n }, "a2a3"));
  assert.equal(into(2, -400), "Mistake");
  assert.equal(into(6, -400), "Inaccuracy");
  assert.equal(into(6, -900), "Good");
  assert.equal(into(5, 0), "Blunder");
  // One mate on the spot is as good as another, a slower one is not.
  assert.equal(case_(line({ mate: 1 }), line({ mate: 1 }, "a2a3")), "Best");
  assert.equal(
    case_(line({ mate: 1 }), line({ mate: 3 }, "a2a3")),
    "Excellent",
  );
});
test("the same loss weighs more for a stronger player", () => {
  const r = {
    ...row({ best: 0.5, played: 0.4 }),
    best: line({ cp: 20 }),
    actual: line({ cp: -40 }, "a2a3"),
  };
  const at = (rating: number, sensitivity = 1) =>
    classify(r, undefined, false, rating, { ...defaults, sensitivity }, false);
  assert.equal(at(800), "Inaccuracy");
  assert.equal(at(2800), "Mistake");
  // Without the rating everyone is judged like a player of 1500.
  assert.equal(at(800, 0), at(1500));
  assert.equal(at(2800, 0), at(1500));
  assert.equal(slope(400), slope(900));
  assert.equal(slope(2500), slope(3200));
  assert.equal(odds(line({ mate: -3 }), 1500), 0);
});
/** What the coach says to White about a move, with the lines of an engine. */
function told(fen: string, more: Partial<Row>, you: "white" | undefined) {
  const r = { ...row({ best: 0.5 }), tags: [], marks: [], ...more } as Row;
  r.a = ep(r.actual);
  r.b = ep(r.best);
  r.loss = Math.max(0, r.b - r.a);
  r.gap = r.second ? r.b - ep(r.second) : 0;
  r.label ||= label(r);
  return explain(position(fen), r, undefined, undefined, undefined, you);
}
const pv = (moves: string, of: { cp?: number; mate?: number }) => ({
  ...line(of),
  pv: moves.split(" "),
});
test("the coach names the mate that got away, however far ahead", () => {
  const fen = "7k/pppn2pp/2p5/n7/3q4/PP3N2/1B3PPP/1QR1R1K1 w - - 0 30",
    best = pv("e1e8 d7f8 e8f8", { mate: 2 });
  for (const cp of [600, 1000, 1500, 2500]) {
    const story = told(fen, { best, actual: pv("f3d4 d7f6", { cp }) }, "white");
    assert.match(story.why, /^You had mate in 2, starting with Re8\+\./);
    assert.match(story.better!, /^Re8\+ forces mate in 2/);
  }
  // The line of the engine ends with the move that was played.
  const actual = pv("f3d4", { mate: -4 }),
    into = { best: pv("e1e8", { cp: 0 }), actual };
  assert.equal(told(fen, into, "white").why, "This allows mate in 4.");
});
test("the coach says what a Great move is worth, not what came before", () => {
  const fen = "4k3/2p5/3p4/8/r7/8/8/3QK3 w - - 0 1",
    after = (cp: number, won = 700) => {
      const best = pv("d1a4 e8e7", { cp: won }),
        second = pv("d1d4 a4d4", { cp }),
        more = { label: "Great", best, actual: best, second };
      return told(fen, more, "white").why;
    };
  assert.match(after(0), /It’s the only move that keeps you winning\.$/);
  // Still better, but not winning any more.
  assert.match(after(260), /It’s the only move that keeps you winning\.$/);
  // Winning as well, only not as clearly.
  assert.match(after(400), /No other move comes close\.$/);
  // Better either way, or worse either way.
  assert.match(after(0, 200), /the only move that keeps your advantage\.$/);
  assert.match(after(75, 200), /No other move comes close\.$/);
  assert.match(after(-200, -80), /No other move comes close\.$/);
});
test("the coach says of an offer only what a line shows", () => {
  const said = (fen: string, moves: string, cp: number) => {
    const line = pv(moves, { cp });
    return told(fen, { label: "Best", best: line, actual: line }, "white").why;
  };
  // Two pieces can take the queen, and it makes no difference which one does.
  const queen = "1r4k1/n7/8/1b6/8/8/4Q2P/6K1 w - - 0 1",
    knight = "6k1/5pp1/3b4/8/8/5N2/5PPP/3R2K1 w - - 0 1";
  assert.equal(
    said(queen, "e2b5 b8b5 h2h4", -900),
    "You give up your queen for a bishop.",
  );
  // The other side has something better to do.
  assert.equal(
    said(queen, "e2b5 g8g7", -900),
    "You offer your queen for a bishop.",
  );
  assert.equal(said(knight, "f3e5 g8f8", 300), "You offer your knight.");
  assert.equal(
    said(knight, "f3e5 d6e5 d1d8", 300),
    "You offer your knight: after Bxe5 comes Rd8+.",
  );
});
test("the words of the coach fit the badge", () => {
  for (const s of season()) {
    const { history, nodes } = mainTrace(parseGames(s.pgn)[0]);
    s.report!.rows.forEach((r, i) => {
      const { why, better } = explain(history[i], r, nodes[i - 1]?.data.san),
        text = s.id + " " + i + " " + r.label + ": " + why;
      assert.doesNotMatch(why + better, /undefined on|can’t be taken/, text);
      if (!/Mistake|Miss|Blunder/.test(r.label))
        assert.doesNotMatch(why, /much better move|slipped/, text);
    });
  }
});
test("known positions are book, whatever the way to them", () => {
  const book = (pgn: string) => [...theory(parseGames(pgn)[0], known)];
  // Popular beyond the named lines, and out of it with an odd move.
  assert.deepEqual(
    book("1. e4 e5 2. Nf3 Nc6 3. Nc3 Nf6 4. Bb5 Bb4 5. Rg1 *"),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
  // Another order of moves leads back into the same opening.
  const plain = book("1. d4 Nf6 2. c4 e6 3. Nc3 Bb4 *"),
    round = book("1. c4 e6 2. Nc3 Nf6 3. d4 Bb4 *");
  assert.equal(plain.length, 6);
  assert.equal(round.at(-1), 5);
  // A game from another position has no book.
  assert.deepEqual(
    book('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 Kd7 *'),
    [],
  );
  // A known move that gives a lot away is no book move.
  const bad = row({ best: 0.6, played: 0.4 });
  assert.equal(label(bad, false, undefined, 1500, true), "Mistake");
  const fine = row({ best: 0.6, played: 0.5 });
  assert.equal(label(fine, false, undefined, 1500, true), "Book");
});
