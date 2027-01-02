import test from "node:test";
import assert from "node:assert/strict";
import {
  legal,
  mainTrace,
  parseGames,
  pathAt,
  terminal,
  trace,
} from "../src/game";
import { waiting } from "../src/inbox";
import {
  asItCame,
  grows,
  mended,
  moved,
  onOpening,
  reviewed,
  versions,
} from "../src/keeping";
import { played } from "../src/progress";
import { model, type Report } from "../src/review";
import type { Config } from "../src/shared";
import type { Study } from "../src/store";
import { season, STUDENT } from "./season";
/** A reviewed game of an account that ended by resignation or on time. */
const game = () =>
  season().find((s) => {
    const { p, history } = mainTrace(parseGames(s.pgn)[0]);
    return !terminal(p, history);
  })!;
const like = (r: Report, change: Partial<Report>, config?: Partial<Config>) =>
  ({ ...r, ...change, config: { ...r.config, ...config } }) as Report;
/** The same review by an older version, and a new one after three moves. */
const old = (r: Report) => like(r, { model: "vesper-6" }),
  begun = (r: Report) => like(r, { rows: r.rows.slice(0, 3), complete: false });
const study = (pgn: string, more: Partial<Study> = {}): Study => ({
  id: "a",
  pgn,
  original: pgn,
  saved: [],
  attempts: [],
  date: 5,
  ...more,
});
const line = (pgn: string) =>
  [...parseGames(pgn)[0].moves.mainline()].map((d) => d.san).join(" ");
const tag = (pgn: string) => parseGames(pgn)[0].headers.get("Result");
test("a finished review only makes way for a finished one", () => {
  const s = game(),
    fresh = s.report!;
  s.report = old(fresh);
  // Opened, and left or paused before the new one was done.
  assert.equal(reviewed(s, begun(fresh)), undefined);
  assert.equal(reviewed(s, like(fresh, { complete: false })), undefined);
  assert.deepEqual(reviewed(s, fresh), { report: fresh, others: [] });
  // Without a finished one the moves so far are kept, to go on from there.
  for (const report of [undefined, begun(fresh)]) {
    s.report = report;
    assert.deepEqual(reviewed(s, begun(fresh)), { report: begun(fresh) });
  }
  assert.deepEqual(reviewed(s, fresh), { report: fresh, others: [] });
});
test("finished reviews with other engines or efforts stay", () => {
  const s = game(),
    quick = s.report!,
    deep = like(quick, {}, { preset: "Deep" }),
    leela = like(quick, {}, { mode: "lc" });
  assert.equal(quick.config.preset, "Quick");
  assert.deepEqual(reviewed(s, deep)!.others, [quick]);
  Object.assign(s, reviewed(s, deep));
  Object.assign(s, reviewed(s, leela));
  assert.deepEqual([s.report, s.others], [leela, [deep, quick]]);
  // One with the same settings takes the place of its older version.
  const again = like(quick, { model: "a later one" });
  Object.assign(s, reviewed(s, again));
  assert.deepEqual([s.report, s.others], [again, [leela, deep]]);
});
test("a game reviews itself when it is opened, if that makes sense", () => {
  const s = game(),
    c = { ...s.report!.config, preset: "Max" } as Config,
    bare = { ...s, report: undefined };
  assert.equal(onOpening(s, c), undefined);
  assert.equal(onOpening(bare, c), c);
  const pasted = study("1. e4 e5 *");
  assert.equal(onOpening(pasted, c), c);
  // A line the student is recording is left alone.
  assert.equal(onOpening({ ...pasted, pgn: "1. e4 e5 2. d4 *" }, c), undefined);
  // A finished review stays, whoever made it: a new one is minutes of work.
  for (const mode of ["sf", "lc", "hybrid"] as const)
    assert.equal(
      onOpening({ ...s, report: old(like(s.report!, {}, { mode })) }, c),
      undefined,
    );
  // One that was stopped waits for the student as well.
  assert.equal(onOpening({ ...s, report: begun(s.report!) }, c), undefined);
});
test("a review that an unfinished one had replaced comes back", () => {
  const s = game(),
    whole = old(s.report!),
    other = like(whole, {}, { preset: "Deep" }),
    hurt = { ...s, report: begun(s.report!), others: [whole, other] };
  assert.equal(played([hurt], STUDENT).length, 0);
  const back = { ...hurt, ...mended(hurt) };
  assert.deepEqual(back, { ...s, report: whole, others: [other] });
  assert.equal(played([back], STUDENT).length, 1);
  assert.equal(mended(back), undefined);
  // And it is not made again when the game is opened.
  assert.equal(onOpening(back, whole.config), undefined);
  assert.notEqual(whole.model, model);
  // One that could not start had left the same review behind twice.
  const twice = { ...s, report: whole, others: [whole, other] };
  assert.deepEqual(mended(twice)!.others, [other]);
});
test("games without damage are left as they are", () => {
  const s = game();
  for (const x of season()) assert.equal(mended(x), undefined);
  for (const x of [
    { ...s, report: undefined },
    { ...s, report: begun(s.report!) },
    { ...s, others: [like(s.report!, {}, { preset: "Deep" })] },
    study("1. e4 e5 (1... c5) 2. Nf3 *", { original: "1. e4 e5 *" }),
    study("1. e4 *", { original: "" }),
  ])
    assert.equal(mended(x), undefined);
  // A line that went on after its review does not get the shorter one back.
  const { pgn } = moved(
    { ...s, source: undefined, original: "1. e4 *" },
    parseGames("1. e4 *")[0],
    [0],
    "e7e5",
  ).value!;
  const shorter = like(s.report!, { rows: s.report!.rows.slice(0, 1) });
  assert.equal(
    mended(study(pgn!, { original: "1. e4 *", others: [shorter] })),
    undefined,
  );
});
test("a move after the end of a played game leaves the game alone", () => {
  const s = game(),
    { source, ...rest } = s;
  for (const x of [
    s,
    // Pasted, and against a bot.
    { ...rest },
    { ...rest, match: { bot: "pip", side: "White", result: "1-0" } } as Study,
    // An account can also have a game nobody finished.
    { ...s, pgn: s.pgn.replace(/\[Result.*\]\n/, "").replace(/\S+$/, "*") },
  ]) {
    const g = parseGames(x.pgn)[0],
      { p, nodes } = mainTrace(g),
      at = pathAt(nodes.length),
      [one, two] = legal(p);
    assert.ok(!grows(x, g, at));
    const to = moved(x, g, at, one);
    assert.deepEqual(Object.keys(to.value!), ["pgn"]);
    const after = { ...x, ...to.value };
    assert.equal(line(after.pgn), line(x.pgn));
    assert.equal(tag(after.pgn), tag(x.pgn));
    assert.deepEqual(played([after], STUDENT), played([x], STUDENT));
    assert.deepEqual(waiting([after]), waiting([x]));
    // The line starts from the last position and can go on.
    const again = parseGames(after.pgn)[0],
      there = trace(again, to.path);
    assert.deepEqual(there.root.moves, [...mainTrace(g).root.moves, one]);
    const next = moved(after, again, to.path, legal(there.p)[0]);
    assert.deepEqual(next.path, [...to.path, 0]);
    // The same move leads to the same line, another one stands next to it.
    assert.deepEqual(moved(after, again, at, one), { path: to.path });
    const beside = moved(after, again, at, two);
    assert.deepEqual(beside.path, [...to.path.slice(0, -1), 1]);
    // An undo takes the move back and nothing else.
    assert.deepEqual({ ...after, ...to.was }, x);
  }
});
test("a line can be recorded, and a move inside a game is a branch", () => {
  const { report, ...s } = game(),
    first = study("1. e4 *"),
    g = parseGames(first.pgn)[0];
  assert.ok(grows(first, g, [0]));
  const to = moved(first, g, [0], "e7e5");
  assert.deepEqual(to.path, [0, 0]);
  assert.equal(line(to.value!.pgn!), "e4 e5");
  assert.equal(tag(to.value!.pgn!), "*");
  // Its review is a part of one from here on, and an undo makes it whole.
  const whole = like(report!, { rows: report!.rows.slice(0, 1) }),
    seen = { ...first, report: whole },
    more = moved(seen, parseGames(first.pgn)[0], [0], "e7e5");
  assert.deepEqual(more.value!.report, { ...whole, complete: false });
  assert.deepEqual(
    { ...seen, ...more.value, ...more.was },
    { ...seen, others: undefined },
  );
  // Two finished reviews of the longer line stay out of the shorter one.
  const long = like(report!, { rows: report!.rows.slice(0, 2) }),
    after = { ...seen, ...more.value };
  Object.assign(after, reviewed(after, long));
  Object.assign(after, reviewed(after, like(long, {}, { preset: "Deep" })));
  assert.equal(versions(after, 2).length, 2);
  Object.assign(after, more.was);
  assert.deepEqual([after.report, after.others], [whole, undefined]);
  // And one from before it got longer is not offered after it.
  const deep = like(whole, {}, { preset: "Deep" }),
    grown = { ...seen, others: [deep], ...more.value };
  assert.equal(versions({ ...seen, others: [deep] }, 1).length, 2);
  Object.assign(grown, reviewed(grown, long));
  assert.deepEqual(grown.others, [deep]);
  assert.deepEqual(versions(grown, 2), [long]);
  // A mate ends it.
  const mate = study("1. f3 e5 2. g4 *");
  assert.equal(
    tag(moved(mate, parseGames(mate.pgn)[0], pathAt(3), "d8h4").value!.pgn!),
    "0-1",
  );
  // An empty board, whatever it says about a result.
  const empty = study(
    '[SetUp "1"]\n[FEN "6k1/P7/8/8/8/8/8/6K1 w - - 0 1"]\n[Result "1-0"]\n\n1-0',
  );
  assert.ok(grows(empty, parseGames(empty.pgn)[0], []));
  // Inside a game nothing but the PGN changes, also in an undo. A review that
  // was finished in between stays.
  const inside = parseGames(s.pgn)[0],
    { p, root } = trace(inside, [0, 0]),
    other = legal(p).find((m) => m !== mainTrace(inside).root.moves[2])!;
  assert.equal(root.moves.length, 2);
  assert.ok(!grows(s, inside, [0, 0]));
  const branch = moved(s, inside, [0, 0], other);
  assert.deepEqual(branch.path, [0, 0, 1]);
  assert.equal(line(branch.value!.pgn!), line(s.pgn));
  assert.deepEqual(branch.was, { pgn: s.pgn });
});
test("a saved file has every move that was recorded on the board", () => {
  const play = (s: Study, ...moves: string[]) =>
    moves.reduce((s, m) => {
      const g = parseGames(s.pgn)[0],
        at = pathAt(mainTrace(g).nodes.length);
      return { ...s, ...moved(s, g, at, m).value };
    }, s);
  const start = '[SetUp "1"]\n[FEN "6k1/8/8/8/8/8/P7/6K1 w - - 0 1"]\n\n*';
  // It began as a position, or as a pasted game that was not over.
  for (const [pgn, moves, all] of [
    [start, ["a2a4", "g8f7"], "a4 Kf7"],
    ["1. e4 *", ["e7e5", "g1f3"], "e4 e5 Nf3"],
  ] as const) {
    const s = play(study(pgn), ...moves);
    assert.equal(line(s.original), pgn === start ? "" : "e4");
    assert.equal(line(asItCame(s)), all);
    assert.equal(asItCame(study(pgn)), pgn);
  }
  // A game that was played keeps its own text, whatever is tried behind it.
  const s = game(),
    { p } = mainTrace(parseGames(s.pgn)[0]),
    tried = play(s, legal(p)[0]);
  assert.notEqual(tried.pgn, s.pgn);
  assert.equal(asItCame(tried), s.original);
});
test("a game that had got longer after its end is as it was played", () => {
  const s = game(),
    g = parseGames(s.pgn)[0],
    { p, root } = mainTrace(g),
    whole = s.report!,
    move = legal(p)[0];
  // What a move on the last position did before.
  g.headers.set("Result", "*");
  const pgn = moved(study(""), g, pathAt(root.moves.length), move).value!.pgn!;
  assert.equal(line(pgn).split(" ").length, root.moves.length + 1);
  const extra = { ...whole.rows.at(-1)!, i: whole.rows.length },
    again = like(whole, { rows: [...whole.rows, extra] });
  for (const [hurt, report, others] of [
    [{ report: undefined }, undefined, []],
    [{ report: undefined, others: [whole] }, whole, []],
    [{ report: again }, whole, []],
    [{ report: begun(whole), others: [whole] }, whole, []],
  ] as const) {
    const x = { ...s, others: undefined, ...hurt, pgn } as Study,
      back = { ...x, ...mended(x) };
    assert.equal(line(back.pgn), line(s.pgn));
    assert.equal(tag(back.pgn), tag(s.pgn));
    assert.deepEqual([back.report, back.others], [report, others]);
    // The move is still there, as a line of its own.
    const at = [...pathAt(root.moves.length - 1), 1, 0];
    assert.deepEqual(trace(parseGames(back.pgn)[0], at).root.moves, [
      ...root.moves,
      move,
    ]);
    assert.equal(mended(back), undefined);
  }
});
