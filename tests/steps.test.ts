// Key moments in steps, the moments of a guided review and what the coach
// remembers of earlier games.
import test from "node:test";
import assert from "node:assert/strict";
import { INITIAL_FEN, mainTrace, parseGames, position } from "../src/game";
import { growth, remember, type Now } from "../src/memory";
import { played } from "../src/progress";
import { isKey, type Row } from "../src/review";
import { moments, pointer, sound, steps } from "../src/steps";
import { plain, talk } from "../src/talk";
import { season, STUDENT } from "./season";
const history0 = position(INITIAL_FEN),
  studies = season(),
  games = played(studies as never, STUDENT);
const walks = studies.flatMap((s) => {
  const { history, nodes } = mainTrace(parseGames(s.pgn)[0]),
    rows = s.report!.rows,
    you = (s as { own?: string }).own === "White" ? "white" : "black";
  return rows.map((r, i) => {
    const story = talk({
      p: history[i],
      r,
      prev: nodes[i - 1]?.data.san,
      you,
      rows,
      history,
    });
    return {
      id: s.id + "/" + i,
      r,
      p: history[i],
      story,
      list: steps(history[i], r, story, rows, r.white === (you === "white")),
    };
  });
});
test("a key moment is shown in steps the board can follow", () => {
  const slips = walks.filter(
    (x) => x.story.better && /Mistake|Miss|Blunder/.test(x.r.label),
  );
  assert.ok(slips.length > 100);
  for (const x of slips) {
    const ids = x.list.map((s) => s.id);
    assert.ok(ids.includes("better") && ids.length > 1, x.id + " " + ids);
  }
  for (const x of walks)
    for (const s of x.list) {
      const text = plain(s.text);
      assert.ok(text.length > 8, `${x.id} ${s.id} says nothing`);
      assert.doesNotMatch(text, /undefined|NaN|[{}[\]]|\s\s/, x.id);
      assert.match(text, /[.!?]$/, x.id);
      assert.doesNotMatch(text, /[.!?] [a-z](?![1-8x])/, x.id + ": " + text);
      assert.ok(sound(x.p, s), `${x.id} ${s.id} cannot be played`);
      const a = pointer(
        s,
        x.r,
        s.show && { moves: s.show.moves, step: s.show.to },
      );
      if (a) assert.match(a.move, /^[a-h][1-8][a-h][1-8]/, x.id);
    }
  // Ordinary moves stay a sentence.
  assert.ok(walks.some((x) => !isKey(x.r) && !x.list.length));
});
test("the steps say what the coach says in one go, and nothing twice", () => {
  for (const x of walks.filter((x) => x.list.length)) {
    const said = x.list
      .filter((s) => s.id === "idea" || s.id === "catch")
      .flatMap((s) => plain(s.text).split(/(?<=[a-z]\.) /));
    assert.equal(new Set(said).size, said.length, x.id + ": " + said.join(" "));
  }
});
test("a guided review goes through three to six moments in their order", () => {
  for (const s of studies) {
    const rows = s.report!.rows.filter((r) => r.white),
      list = moments(rows);
    assert.ok(list.length <= 6);
    assert.ok(list.every((r, i) => !i || r.i > list[i - 1].i));
    const worst = rows.reduce((a, b) => (b.loss > a.loss ? b : a));
    if (worst.loss > 0.1 && !worst.forced)
      assert.ok(list.includes(worst), s.id);
  }
});
test("the coach counts only earlier games", () => {
  const said: string[] = [];
  games.forEach((g, n) => {
    const p0 = studies.find((s) => s.id === g.id)!,
      { history } = mainTrace(parseGames(p0.pgn)[0]);
    for (const r of g.rows) {
      const m = remember(games, g, r, history[r.i], false, g.date);
      if (!m) continue;
      said.push(m.text);
      assert.match(m.text, /^[A-Z].*\.$/);
      assert.ok(m.text.length > 20);
      for (const c of m.cases) {
        assert.notEqual(c.game, g.id);
        assert.ok(games.findIndex((x) => x.id === c.game) < n);
      }
      assert.equal(new Set(m.cases.map((c) => c.game)).size, m.cases.length);
    }
  });
  assert.ok(said.length > 20, "remembers " + said.length);
  assert.ok(said.some((x) => /this week/.test(x)));
  assert.equal(remember([], games[0], games[0].rows[0], history0), undefined);
  assert.equal(growth(games.slice(0, 1), games[0] as Now), "");
});
test("slips from before a game was taken up again do not count", () => {
  const g = games.findLast((g) => growth(games, g).includes("again here"))!;
  assert.ok(g, "a game repeats what went wrong before");
  assert.equal(growth(games, { ...g, from: g.rows.length }), "");
  // The coach counts within the game in the same way.
  const { id, p, r, story } = walks.find((x) =>
      /^That’s the .* in this game\./.test(x.story.tip || ""),
    )!,
    s = studies.find((s) => id.startsWith(s.id + "/"))!,
    { history } = mainTrace(parseGames(s.pgn)[0]),
    you = r.white ? "white" : "black",
    { rows } = s.report!;
  assert.equal(talk({ p, r, you, rows, history }).tip, story.tip);
  const { tip } = talk({ p, r, you, rows, history, from: r.i });
  assert.ok(tip);
  assert.doesNotMatch(tip, /in this game/);
});
test("where the known moves end, the plan is a step of its own", () => {
  const x = walks.find((x) => x.r.label === "Book")!,
    plan = "Castle early, then build with c3 and d4.",
    story = talk({ p: x.p, r: x.r, you: "white", plan });
  assert.ok(!story.why.includes(plan));
  const list = steps(x.p, x.r, story);
  assert.deepEqual(
    list.map((s) => [s.name, s.text]),
    [
      ["The opening", story.why],
      ["The plan", plan],
    ],
  );
  // Neither takes the board anywhere, so nothing points at a move either.
  assert.deepEqual(
    list.map((s) => pointer(s, x.r)),
    [undefined, undefined],
  );
  // The other known moves are said in one go.
  assert.deepEqual(steps(x.p, x.r, x.story), []);
});
