import test from "node:test";
import assert from "node:assert/strict";
import {
  brief,
  linesDue,
  momentOf,
  opening,
  opponent,
  reminder,
  unfinished,
} from "../src/day";
import { makeFen } from "chessops/fen";
import { mainTrace, replay, sans } from "../src/game";
import { newMatch } from "../src/match";
import { dueSlips, gameOf, slips } from "../src/mistakes";
import { played } from "../src/progress";
import { isMirror, rivals } from "../src/rivals";
import type { Study } from "../src/store";
import { familyOf, type Drill } from "../src/training";
import { season, STUDENT } from "./season";
const items = season();
test("a long text is cut after a whole sentence", () => {
  const text = "You answer e4 with c6. Then comes d5. It is a sound plan.";
  assert.equal(brief(text), text);
  assert.equal(brief(text, 40), "You answer e4 with c6. Then comes d5.");
  assert.equal(brief(text, 0), "You answer e4 with c6.");
  assert.equal(brief("After 1. Nf3 wait. Then look.", 0), "After 1. Nf3 wait.");
  assert.equal(brief("Nxf7+. Your king is gone", 0), "Nxf7+.");
  assert.equal(brief(""), "");
});
test("the reminder of a mistake never names the better move", () => {
  const games = played(items, STUDENT),
    list = dueSlips(slips(items, STUDENT), {});
  assert.ok(list.length > 50);
  for (const s of list) {
    const { p } = replay(s),
      text = reminder(s, p, games),
      [best] = sans(p, s.row.best.pv.slice(0, 1));
    assert.ok(
      text.startsWith(
        "You played " +
          p.fullmoves +
          (p.turn === "white" ? ". " : "... ") +
          s.played,
      ),
      text,
    );
    assert.ok(text.length <= 176, text);
    assert.ok(!text.includes(" " + best.replace(/[+#]$/, "")), text);
    assert.doesNotMatch(text, /You (missed|could have)/);
  }
});
test("the next opponent is one step up, or as strong as the student", () => {
  const beaten = (...bots: string[]) =>
      bots.map((bot, i) => ({
        id: "b" + i,
        pgn: "",
        date: i,
        match: { bot, side: "Black", result: "0-1" },
      })) as unknown as Study[],
    near = opponent([], 1300);
  assert.ok(
    rivals.every((b) => Math.abs(b.elo - 1300) >= Math.abs(near.elo - 1300)),
  );
  const at = (n: number) => rivals[n].id;
  assert.equal(opponent(beaten(at(3), at(1)), 400).id, at(4));
  assert.ok(isMirror(opponent(beaten(at(rivals.length - 1)), 1900).id));
  const [lost] = beaten(at(5));
  lost.match!.result = "1-0";
  assert.ok(isMirror(opponent([lost], 1200).id));
});
test("an unfinished game waits once a move has been played", () => {
  const game = (moves: string[]) =>
    JSON.stringify({
      ...newMatch(rivals[4].id, "Black", 0),
      moves,
      times: moves.map(() => 0),
    });
  assert.equal(unfinished(null), undefined);
  assert.equal(unfinished("{"), undefined);
  assert.equal(unfinished(game([])), undefined);
  const waits = unfinished(game(["e2e4", "c7c5", "g1f3"]))!;
  assert.equal(waits.bot.id, rivals[4].id);
  assert.deepEqual([waits.p.fullmoves, waits.p.turn], [2, "black"]);
});
test("due opening lines come first by how long they have waited", () => {
  const drill = (id: string, moves: string): Drill => ({
      id,
      family: id,
      name: id,
      side: "black",
      sans: moves.split(" "),
    }),
    now = Date.now(),
    line = (due: number) => ({ box: 1, due, runs: 2, clean: 2 }),
    saved = JSON.stringify({
      progress: {
        later: line(now + 9 * 864e5),
        new: line(now - 864e5),
        old: line(now - 5 * 864e5),
        gone: line(now - 9 * 864e5),
      },
      extra: {
        later: drill("later", "d4 d5"),
        new: drill("new", "e4 e5"),
        old: drill("old", "e4 c6 d4 d5 e5 Bf5"),
      },
    });
  assert.deepEqual(
    linesDue(saved, now).map((d) => d.id),
    ["old", "new"],
  );
  assert.deepEqual(linesDue(null), []);
  assert.deepEqual(linesDue("{"), []);
  // The name of an opening gives its first moves away, and no more.
  const caro = {
    ...drill("x", "e4 c6 d4 d5 e5 Bf5"),
    name: "Caro-Kann Defense",
  };
  assert.equal(familyOf(caro.name), "Caro-Kann Defense");
  assert.deepEqual(opening(caro), ["e4", "c6"]);
  assert.equal(opening(drill("y", "a3 a6 b3 b6 c3 c6")).length, 4);
});
test("a game is shown at the move that decided it", () => {
  for (const s of items.slice(0, 12)) {
    const m = momentOf(s),
      { root, nodes, history } = mainTrace(gameOf(s)),
      fen = makeFen(m.p.toSetup()),
      at = history.findIndex((p) => makeFen(p.toSetup()) === fen);
    assert.equal(m.flip, s.own === "Black");
    assert.ok(at > 0 && m.last === root.moves[at - 1]);
    assert.ok(m.title && m.text && m.foe && m.foe !== STUDENT);
    const plainly = momentOf({ ...s, report: undefined });
    assert.equal(plainly.last, root.moves.at(-1));
    assert.deepEqual(
      [plainly.title, plainly.text, plainly.badge, plainly.moves],
      [undefined, "", undefined, Math.ceil(nodes.length / 2)],
    );
  }
});
