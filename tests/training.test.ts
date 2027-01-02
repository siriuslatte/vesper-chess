import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { courses } from "../src/courses";
import { exchange, explain, loose, purpose, say, tones } from "../src/explain";
import { INITIAL_FEN, legal, play, position, sans } from "../src/game";
import { Online, lead } from "../src/online";
import type { Row } from "../src/review";
import { parseSquare } from "chessops/util";
import {
  another,
  catalog,
  fresh,
  gaps,
  grade,
  isDue,
  courseFor,
  covers,
  drillOf,
  named,
  prepare,
  popularity,
  toReview,
  upgradeSaved,
  walk,
  when,
} from "../src/training";
import { bookNote, reason } from "../src/lessons";
const json = (f: string) => JSON.parse(readFileSync("assets/" + f, "utf8"));
const book = Array.from("abcde", (k) =>
  readFileSync("assets/" + k + ".tsv", "utf8"),
).join("\n");
const clean = (s: string) => s.replace(/[+#]/g, "");
const all = catalog(book);
test("every course has variations, and every note sits on a legal line", () => {
  for (const c of courses) {
    const list = all.filter((o) => covers(c, o));
    assert.ok(list.length >= 5, c.id + " " + list.length);
    for (const key of Object.keys(c.notes)) {
      const moves = key.split(" ");
      assert.equal(walk(moves).ucis.length, moves.length, key);
    }
  }
  assert.match(bookNote(["e4"])!, /center/);
});
test("every named variation is playable and explained", () => {
  for (const [n, o] of all.entries()) {
    const line = walk(o.sans);
    assert.equal(line.ucis.length, o.sans.length, o.name);
    if (n % 12) continue;
    const lesson = { ...line, notes: [], drill: drillOf(o, "white") };
    for (const i of o.sans.keys()) {
      const { text } = reason(lesson, i);
      assert.match(text, /^[A-Z].{6,}[.!?]$/, text);
      assert.doesNotMatch(text, /undefined|NaN|\.\.|[{}]/);
    }
  }
});
const line = (pv: string[], cp: number) => ({
  pv,
  cp,
  depth: 20,
  nodes: 1,
  tb: 0,
});
const info = { name: "", device: "", backend: "", network: "", id: "" };
test("a lesson follows masters, checks rare moves and survives no internet", async () => {
  const drill = drillOf(named(all, "e4 e5 Nf3 Nc6 Bb5".split(" "))!, "white");
  let asked = 0;
  const search = async (q: { root: { moves: string[] }; only?: string }) => {
    asked++;
    const p = walk(drill.sans).history[0];
    for (const m of q.root.moves) play(p, m);
    return { lines: [line([q.only || legal(p)[0]], 20)], info, cached: false };
  };
  const online = (await prepare(drill, {
    moves: async (ucis) => {
      const p = walk([]).history[0];
      for (const m of ucis) play(p, m);
      const uci = legal(p).at(-1)!;
      return {
        total: 900,
        moves: [{ uci, san: sans(p, [uci])[0], games: 900 }],
      };
    },
    notes: async (s) => s.map(() => null),
    search: search as never,
  }))!;
  assert.equal(online.offline, false);
  assert.ok(online.sans.length >= 16 && online.sans.length % 2 === 1);
  assert.deepEqual(online.sans.slice(0, 5), drill.sans);
  assert.equal(asked, 1, "Popular master moves need no engine check");
  const offline = (await prepare(drill, {
    moves: () => Promise.reject(Error("no internet")),
    notes: () => Promise.reject(Error("no internet")),
    search: search as never,
  }))!;
  assert.equal(offline.offline, true);
  assert.ok(offline.sans.length >= 16);
  // A due review trains the saved moves and nothing else.
  const again = (await prepare(
    { ...drill, full: online.sans },
    {
      moves: async () => ({ total: 0, moves: [] }),
      notes: async () => [],
      search: search as never,
    },
  ))!;
  assert.deepEqual(again.sans, online.sans);
});
test("wiki pages become a few plain sentences", () => {
  const page =
    "{{Chess Opening Theory/Position\n|name=Open\n|parent=[[../|x]]}}\n" +
    "== 4. Nxd4 ==\nWhite recaptures '''the pawn''' with [[/4...Nf6|a knight]].<ref>x</ref> " +
    "After 5. Qxd4 White is fine. \n\n[[/4...Nf6|'''4...Nf6''']] is next.\n{{ChessMid}}";
  assert.equal(
    lead(page, "4. Nxd4"),
    "White recaptures the pawn with a knight. After 5. Qxd4 White is fine.",
  );
  assert.equal(
    lead("== X ==\n{| class=a\n|b\n|}\n* only a list here"),
    undefined,
  );
  assert.equal(
    lead("4...Nf6 is the main answer here, says the page.", "4. Nxd4"),
    undefined,
  );
  assert.equal(
    lead("<script>alert('a long enough text')</script>{{"),
    undefined,
  );
});
test("the online source asks one thing at a time and rests when told", async () => {
  let busy = 0,
    most = 0,
    calls = 0,
    status = 200;
  const net = new Online(async () => {
    calls++;
    most = Math.max(most, ++busy);
    await new Promise((ok) => setTimeout(ok, 5));
    busy--;
    return new Response(
      JSON.stringify({
        white: 2,
        draws: 1,
        black: 1,
        moves: [
          { uci: "e7e5", san: "e5", white: 0, draws: 0, black: 1 },
          { uci: "c7c5", san: "c5", white: 2, draws: 1, black: 0 },
        ],
      }),
      { status },
    );
  });
  const [a] = await Promise.all([net.moves(["e2e4"]), net.moves(["d2d4"])]);
  assert.equal(most, 1);
  assert.deepEqual([a.total, a.moves[0].san], [4, "c5"]);
  status = 429;
  await assert.rejects(net.moves(["c2c4"]));
  await assert.rejects(net.moves(["c2c4"]));
  assert.equal(calls, 3);
});
test("progress from the old fixed courses is kept", () => {
  const old = "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 cxd4 Nxd4 Ne7 Nd2 Nbc6";
  const p = { box: 2, due: 5, runs: 3, clean: 2 };
  const next = upgradeSaved(
    { progress: { ["black:" + old]: p }, extra: {} },
    all,
  );
  const [id] = Object.keys(next.progress);
  assert.deepEqual(next.progress[id], p);
  assert.equal(next.extra[id].full!.join(" "), old);
  assert.match(next.extra[id].name, /^Caro-Kann Defense: Advance/);
  assert.deepEqual(upgradeSaved(next, all), next);
});
test("review gaps grow after clean runs and shrink after mistakes", () => {
  const now = 1_800_000_000_000;
  let p = grade(undefined, 0, now);
  assert.equal(p.box, 1);
  assert.equal(when(p, now), "Tomorrow");
  let last = now;
  for (let i = 0; i < 12; i++) p = grade(p, 0, (last = p.due));
  assert.equal(p.box, gaps.length - 1);
  assert.equal(when(p, last), "In 80 days");
  assert.equal(isDue(p, last), false);
  assert.equal(isDue(p, p.due), true);
  const bad = grade(p, 5, last);
  assert.equal(bad.box, 1);
  assert.ok(bad.due < p.due);
  assert.equal(isDue(undefined), false);
});
const at = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).getTime();
test("a repeat before its time is practice and moves nothing", () => {
  // Six clean runs in one evening are one review, not six.
  let p = grade(undefined, 0, at(1, 19));
  for (let i = 1; i < 6; i++) p = grade(p, 0, at(1, 19, 5 * i));
  assert.deepEqual(p, { box: 1, due: at(2, 0), runs: 6, clean: 6 });
  p = grade(p, 0, at(2, 9));
  assert.deepEqual([p.box, when(p, at(2, 9))], [2, "In 3 days"]);
  // One slip does not put the date off either.
  assert.deepEqual(grade(p, 1, at(4, 9)), { ...p, runs: 8 });
  // A bad run brings it back the same day, and a clean one after it changes
  // nothing about that.
  const bad = grade(p, 3, at(4, 9));
  assert.ok(isDue(bad, at(4, 14)) && !isDue(bad, at(4, 13)));
  assert.equal(when(bad, at(4, 9)), "Later today");
  assert.equal(grade(bad, 0, at(4, 10)).due, bad.due);
  // A line that was only learned waits to be played from memory.
  const learned = { ...fresh(), due: at(1, 19) };
  assert.equal(grade(learned, 0, at(1, 19, 4)).box, 1);
});
test("what comes back tomorrow is there all day tomorrow", () => {
  const p = grade(undefined, 0, at(23, 19, 10));
  assert.equal(when(p, at(23, 19, 10)), "Tomorrow");
  assert.equal(isDue(p, at(23, 23, 59)), false);
  assert.equal(isDue(p, at(24, 0)), true);
  assert.equal(when(p, at(24, 8)), "Due now");
  // Dates saved by earlier versions fall on an hour of the day.
  const old = { box: 2, due: at(26, 19, 10), runs: 2, clean: 2 };
  assert.deepEqual(
    [at(23, 20), at(25, 20), at(26, 8), at(26, 20)].map((t) => when(old, t)),
    ["In 3 days", "Tomorrow", "Later today", "Due now"],
  );
  assert.equal(grade(old, 0, at(26, 20)).due, at(33, 0));
});
test("a line learned and then played from memory counts once", () => {
  const learned = { ...fresh(), due: at(1, 19) },
    known = grade(learned, 0, at(1, 19, 5));
  assert.equal(another(undefined, true, at(1, 19)), true);
  assert.equal(another(learned, false, at(1, 19, 5)), false);
  assert.equal(another(learned, false, at(2, 9)), true);
  assert.equal(another(known, false, at(2, 9)), true);
  assert.equal(another(undefined, false, at(1, 19)), true);
  // Home does not ask for it on top of what was done that day.
  const due = { ...known, due: at(1, 0) };
  assert.equal(toReview({ learned }, at(1, 19, 5)), 0);
  assert.equal(toReview({ learned, due }, at(1, 19, 5)), 1);
  assert.equal(toReview({ learned, known }, at(2, 9)), 2);
});
test("openings are named by the most specific line played", () => {
  assert.ok(all.length > 3800);
  const sans = "e4 e5 Nf3 Nc6 Bb5".split(" ");
  assert.equal(named(all, sans)?.name, "Ruy Lopez");
  assert.equal(
    named(all, sans.slice(0, 4))?.name,
    "King's Knight Opening: Normal Variation",
  );
  const share = popularity(json("replies.json"), position(INITIAL_FEN), "e4")!;
  assert.ok(share.share > 0.3 && share.share < 0.8);
});
test("a line that goes on from a name belongs to the course of that name", () => {
  const line = drillOf(
    {
      name: "Scandinavian Defense · 2.exd5",
      eco: "B01",
      sans: ["e4", "d5", "exd5"],
    },
    "black",
  );
  assert.equal(line.family, "Scandinavian Defense");
  assert.equal(courseFor(line)?.id, "scandinavian");
});
test("the coach reads captures, loose pieces and the purpose of moves", () => {
  const at = (s: string) => parseSquare(s)!;
  // The rook is free, the guarded pawn is not worth a queen.
  const p = position("4k3/2p5/3p4/8/r7/8/8/Q3K3 w - - 0 1");
  assert.equal(exchange(p, at("a4")), 5);
  assert.deepEqual(
    loose(p, "black").map((x) => x.role),
    ["rook"],
  );
  // One phrase, said to the student, about the opponent, and about a move.
  const rook = purpose(p, "a1a4")[0];
  assert.equal(say(rook, tones.you), "win the rook");
  assert.equal(say(rook, tones.they), "win your rook");
  assert.equal(say(rook, tones.it), "wins the rook");
  const fork = position("4k3/8/8/1q3r2/8/2N5/8/4K3 w - - 0 1");
  // The rook takes back, so the queen costs a knight.
  assert.equal(
    say(purpose(fork, "c3b5")[0], tones.you),
    "win the queen for your knight",
  );
  assert.deepEqual(
    purpose(position(INITIAL_FEN), "e2e4").map((x) => say(x, tones.you)),
    ["take space in the center"],
  );
  assert.deepEqual(
    purpose(position("4k3/8/8/8/8/8/8/4K2R w K - 0 1"), "e1g1"),
    ["castle{s}"],
  );
  // A knight that checks the king and hits the rook.
  const double = position("4k3/8/8/8/1n6/8/8/R3K3 b - - 0 1");
  assert.equal(
    say(purpose(double, "b4c2").join(), tones.they),
    "fork your king and rook",
  );
});
test("explanations name the sacrifice, the refutation and the mate", () => {
  const base = {
    i: 0,
    white: true,
    engine: "sf",
    budget: 1,
    refined: true,
    forced: false,
    uncertain: false,
    phase: "Middlegame",
    tags: [],
    marks: [],
  };
  const line = (pv: string, score: object) => ({
    pv: pv.split(" "),
    depth: 20,
    nodes: 1,
    tb: 0,
    ...score,
  });
  const p = position("2kr3r/pp1n1ppp/2p5/5q2/2B2B2/5Q2/8/6K1 w - - 0 1");
  const win = line("f3c6 b7c6 c4a6", { mate: 2 });
  const brilliant = explain(p, {
    ...base,
    label: "Brilliant",
    best: win,
    actual: win,
    second: line("c4f1 f5g4", { cp: -900 }),
    loss: 0,
    a: 1,
    b: 1,
    gap: 0.95,
  } as unknown as Row).why;
  assert.match(brilliant, /sacrifice.*queen/is);
  assert.match(brilliant, /bxc6.*Ba6# is checkmate/);
  const fools = position(
    "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2",
  );
  const told = explain(fools, {
    ...base,
    label: "Blunder",
    best: line("e2e4 g8f6", { cp: -40 }),
    actual: line("g2g4 d8h4", { mate: -1 }),
    loss: 0.46,
    a: 0,
    b: 0.46,
    gap: 0,
  } as unknown as Row);
  assert.equal(told.why, "This allows Qh4#, and that’s checkmate.");
  assert.match(told.better!, /^e4 /);
});
test("the coach is brief, and talks to the player it is coaching", () => {
  const base = {
    i: 0,
    white: true,
    engine: "sf",
    budget: 1,
    refined: true,
    forced: false,
    uncertain: false,
    phase: "Middlegame",
    tags: [],
    marks: [],
    gap: 0,
  };
  const line = (pv: string, cp: number) => ({
    pv: pv.split(" "),
    depth: 20,
    nodes: 1,
    tb: 0,
    cp,
  });
  const told = (
    fen: string,
    played: string,
    best: string,
    label: string,
    b: number,
    a: number,
    you?: "white" | "black",
    gap = 0,
  ) =>
    explain(
      position(fen),
      {
        ...base,
        label,
        best: line(best, 0),
        actual: line(played, 0),
        loss: Math.max(0, b - a),
        a,
        b,
        gap,
      } as unknown as Row,
      undefined,
      undefined,
      undefined,
      you,
    );
  // The bishop goes to a square where a pawn takes it.
  const hang = "rnbqkbnr/pppp1ppp/4p3/8/8/3P4/PPP1PPPP/RNBQKBNR w KQkq - 0 2";
  const lost = (you?: "white" | "black") =>
    told(hang, "c1h6 g7h6", "g1f3 g8f6", "Blunder", 0.5, 0.2, you).why;
  assert.equal(
    lost("white"),
    "gxh6 simply takes your bishop. Now they’re winning.",
  );
  assert.equal(
    lost("black"),
    "gxh6 simply takes their bishop. Now you’re winning.",
  );
  assert.equal(lost(), "gxh6 simply takes the bishop. Now Black is winning.");
  // A free rook is left alone.
  const free = "4k3/2p5/3p4/8/r7/8/8/3QK3 w - - 0 1";
  const missed = told(
    free,
    "e1e2 e8e7",
    "d1a4 e8e7 a4d4 e7e8",
    "Mistake",
    0.9,
    0.6,
    "white",
  );
  assert.equal(
    missed.why,
    "You miss a chance to win a rook. Your win is no longer clear.",
  );
  assert.match(missed.better!, /^Qxa4\+ wins the rook/);
  assert.equal(
    told(free, "e1e2 e8e7", "d1a4 e8e7 a4d4 e7e8", "Mistake", 0.9, 0.6, "black")
      .why,
    "They miss a chance to win a rook. Their win is no longer clear.",
  );
  // Good moves get one plain sentence, about what they do.
  assert.equal(
    told(
      free,
      "d1a4 e8e7 a4d4 e7e8",
      "d1a4 e8e7 a4d4 e7e8",
      "Best",
      0.9,
      0.9,
      "white",
    ).why,
    "You win the rook and give check.",
  );
  assert.equal(
    told(
      free,
      "d1a4 e8e7 a4d4 e7e8",
      "d1a4 e8e7 a4d4 e7e8",
      "Best",
      0.9,
      0.9,
      "black",
    ).why,
    "They win your rook and give check.",
  );
  assert.equal(
    told(
      free,
      "d1a4 e8e7 a4d4 e7e8",
      "d1a4 e8e7 a4d4 e7e8",
      "Great",
      0.9,
      0.9,
      "white",
      0.4,
    ).why,
    "You win the rook and give check. It’s the only move that keeps you winning.",
  );
  // Others can win as well, only not nearly as clearly.
  const clear = (you?: "white" | "black") =>
    told(
      free,
      "d1a4 e8e7 a4d4 e7e8",
      "d1a4 e8e7 a4d4 e7e8",
      "Great",
      0.9,
      0.9,
      you,
      0.15,
    ).why;
  assert.equal(
    clear("white"),
    "You win the rook and give check. No other move comes close.",
  );
  assert.equal(
    clear(),
    "This wins the rook and gives check. No other move comes close.",
  );
  assert.equal(
    told(INITIAL_FEN, "e2e4 e7e5", "e2e4 e7e5", "Best", 0.5, 0.5).why,
    "This takes space in the center.",
  );
  // Never more than two sentences, and nothing left to fill in.
  for (const you of ["white", "black", undefined] as const)
    for (const label of ["Inaccuracy", "Mistake", "Blunder", "Miss", "Good"])
      for (const [fen, played, best] of [
        [hang, "c1h6 g7h6", "g1f3 g8f6"],
        [free, "e1e2 e8e7", "d1a4 e8e7 a4d4 e7e8"],
        [INITIAL_FEN, "a2a3 e7e5", "e2e4 e7e5"],
        // The queen stands in front of the rook, and the king walks away.
        ["4k3/2p5/3p4/8/r7/8/8/Q3K3 w - - 0 1", "e1e2 a4a1", "a1a4 e8e7"],
      ]) {
        const story = told(fen, played, best, label, 0.6, 0.35, you);
        for (const text of [story.why, story.better || "Fine."]) {
          assert.ok(text.split(/[.!?] /).length <= 2, text);
          assert.doesNotMatch(text, /[{}]|undefined|  /, text);
          assert.match(text, /^[A-Za-z].*[.!?]$/, text);
        }
      }
});
