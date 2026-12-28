import test from "node:test";
import assert from "node:assert/strict";
import { collect, dateOf, scan, split, twin } from "../src/collection";
import { mainTrace, parseGames, tagIn } from "../src/game";
import { waiting } from "../src/inbox";
import { gameOf, names } from "../src/mistakes";
import type { Study } from "../src/store";
import { season } from "./season";
const breathe = async () => {};
const game = (n: number, more = "") =>
  `[Event "Club"]\n[White "Arden"]\n[Black "Foe ${n}"]\n[Date "2024.03.05"]\n[Result "1-0"]\n\n1. e4 e5 ${more}2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;
const run = async (text: string, items: Study[] = [], stopAfter = Infinity) => {
  const saved: Study[] = [],
    steps: number[] = [];
  const out = await collect(text, items, {
    breathe,
    save: async (list) => void saved.push(...list),
    step: (share) => steps.push(share),
    stopped: () => saved.length >= stopAfter,
  });
  assert.deepEqual(saved, out.came);
  return { ...out, steps };
};
test("a file is taken apart where its games begin", () => {
  const parts = (text: string) => [...split(text)].map((x) => x.pgn);
  const tricky = [
    game(1),
    game(2, '{a note\n\n[White "Nobody"]\nwith a tag} '),
    game(3, '; [Event "in a comment"] {\n'),
    game(4).replaceAll("\n", "\r\n"),
    '[White "A \\"quoted\\" name"]\n[Black "B"]\n1. d4 *',
  ];
  assert.deepEqual(parts("\uFEFF" + tricky.join("\n\n")), [
    tricky[0],
    ...tricky.slice(1),
  ]);
  assert.deepEqual(parts(tricky.join("\n")), tricky);
  // A comment that never ends takes no other game with it.
  assert.equal(
    parts([game(1, "{open "), game(2), game(3)].join("\n\n")).length,
    3,
  );
  // Neither does a game without moves.
  assert.equal(parts('[Event "x"]\n\n' + game(2)).length, 2);
  assert.equal(parts("1. e4 e5 *").length, 1);
  assert.deepEqual(parts(" \n "), []);
  assert.equal(tagIn(tricky[4], "White"), 'A "quoted" name');
});
test("thousands of games come in, without the ones that are there", async () => {
  const many = Array.from({ length: 1200 }, (_, n) => game(n)),
    text = [...many, '[Event "bad"]\n\n1. e4 e5 2. Ke3 *', many[5]].join(
      "\n\n",
    );
  const first = await run(text);
  assert.deepEqual([first.came.length, first.bad, first.known], [1200, 1, 1]);
  assert.ok(first.steps.length >= 5 && first.steps.every((x) => x <= 1));
  assert.deepEqual(waiting(first.came), [], "None reviews itself");
  // Again: nothing, also for games that were put away.
  for (const s of first.came) s.archived = true;
  const again = await run(text, first.came);
  assert.deepEqual([again.came.length, again.known], [0, 1201]);
  const found = await scan(text, first.came, breathe);
  assert.deepEqual([found.fresh, found.known], [1, 1201]);
  assert.equal(twin(first.came, many[7]), first.came[7]);
  // Stopped half way, the rest comes the next time.
  const half = await run(text, [], 400);
  assert.ok(half.came.length >= 400 && half.came.length < 1200);
  const rest = await run(text, half.came);
  assert.equal(rest.came.length + half.came.length, 1200);
});
test("a game of an account is known however a file writes it", async () => {
  const [s] = season(),
    text = s.pgn.replace(/ ?\{[^}]*\}/g, "").replace(/\d+\.\.\. /g, "");
  assert.notEqual(text, s.pgn);
  assert.equal(twin([s], text), s);
  assert.equal((await run(text, [s])).came.length, 0);
  // Without names the moves alone prove nothing.
  assert.equal(
    twin([{ ...s, original: "1. e4 e5 *" }], "1. e4 e5  *"),
    undefined,
  );
});
test("games are read quickly and in the same way as before", async () => {
  const { came } = await run(
    season()
      .map((s) => s.pgn)
      .join("\n\n"),
  );
  assert.equal(came.length, 30);
  for (const s of came) {
    const a = mainTrace(gameOf(s)),
      b = mainTrace(parseGames(s.pgn)[0]);
    assert.deepEqual(a.root, b.root);
    assert.deepEqual(
      a.nodes.map((n) => n.data.san),
      b.nodes.map((n) => n.data.san),
    );
  }
  assert.equal(names(came)[0][0], "Arden");
});
test("a game counts for the day it was played on", () => {
  const now = Date.UTC(2026, 5, 1);
  assert.equal(
    dateOf('[UTCDate "2024.03.05"]\n[UTCTime "18:30:05"]', now),
    Date.UTC(2024, 2, 5, 18, 30, 5),
  );
  assert.equal(
    dateOf('[Date "1858.??.??"]', now),
    new Date(1858, 0, 1, 12).getTime(),
  );
  assert.equal(dateOf('[Date "????.??.??"]', now), now);
  assert.equal(dateOf('[Date "2099.01.01"]', now), now);
});
