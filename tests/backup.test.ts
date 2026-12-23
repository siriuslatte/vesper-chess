import test from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { about, gameOf, merged, pack, portable, unpack } from "../src/backup";
import { dayOf, keep, load, newest, used, write } from "../src/backup-files";
import type { Row } from "../src/review";
import type { Study } from "../src/store";
import { season } from "./season";
const now = Date.UTC(2026, 11, 20, 12);
const head = { app: "1.8.0", made: now, games: 30 };
const storage = {
  me: "Arden",
  activity: JSON.stringify({ "2026-12-19": { puzzles: 12 } }),
  puzzles: JSON.stringify({ rating: 1310, played: 84 }),
  config: JSON.stringify({ preset: "Deep", mode: "lc", threads: 8, rev: 2 }),
  "a key of a later version": "“kept” \ud800\n",
};
async function* pages(list: Study[], size = 7) {
  for (let i = 0; i < list.length; i += size) yield list.slice(i, i + size);
}
/** A file made by hand, one JSON value a line. */
const file = (...lines: unknown[]) =>
  new Uint8Array(gzipSync(lines.map((l) => JSON.stringify(l) + "\n").join("")));
const first = { vesper: "backup", format: 1, reader: 1, ...head };
const game = { id: "a", pgn: "1. e4 *", original: "1. e4 *", date: 5 };
test("a backup gives back every game and every saved value", async () => {
  const games = season(now),
    steps: number[] = [],
    bytes = await pack(head, storage, pages(games), (n) => steps.push(n));
  assert.deepEqual(steps, [7, 14, 21, 28, 30]);
  assert.ok(bytes.length * 5 < JSON.stringify(games).length);
  const back = await unpack(bytes);
  assert.deepEqual(back.head, head);
  assert.deepEqual(back.games, games);
  assert.deepEqual(back.storage, {
    ...storage,
    config: JSON.stringify({ preset: "Deep", rev: 2 }),
  });
  // An empty library is a backup too.
  const none = await unpack(await pack({ ...head, games: 0 }, {}, []));
  assert.deepEqual([none.games, none.storage], [[], {}]);
});
test("only what belongs to one PC stays on it", () => {
  const mine = {
    config: JSON.stringify({ mode: "sf", threads: 2, hash: 32, rev: 2 }),
    "pc.window": "small",
    old: "gone",
  };
  const from = { ...storage, "pc.window": "large" };
  assert.ok(!("pc.window" in portable(from)));
  const after = merged(mine, from);
  assert.deepEqual(JSON.parse(after.config), {
    preset: "Deep",
    rev: 2,
    mode: "sf",
    threads: 2,
    hash: 32,
  });
  assert.equal(after["pc.window"], "small");
  assert.equal(after.old, undefined);
  assert.equal(
    after["a key of a later version"],
    from["a key of a later version"],
  );
  // A new PC has nothing of its own yet, and damaged settings count as none.
  assert.deepEqual(JSON.parse(merged({}, from).config), {
    preset: "Deep",
    rev: 2,
  });
  assert.equal(merged({ config: "{" }, { config: "[1]" }).config, "{}");
});
test("a backup says what it holds", () => {
  const games = season(now),
    example = { ...games[0], id: "x", example: true };
  assert.deepEqual(about(storage, [...games, example]), {
    games: 30,
    reviews: 30,
    puzzles: 84,
    days: about({}, games).days + +!games.some((g) => dayIs(g, "2026-12-19")),
  });
  assert.deepEqual(about({ puzzles: "?", activity: "[" }, []), {
    games: 0,
    reviews: 0,
    puzzles: 0,
    days: 0,
  });
});
const dayIs = (g: Study, day: string) => dayOf(new Date(g.date)) === day;
test("files of older and newer versions can be read", async () => {
  const old = await unpack(
    file(first, { game: { id: "a", pgn: "1. e4 *" } }, { end: 1 }),
  );
  assert.deepEqual(old.games, [{ ...game, date: 0, saved: [], attempts: [] }]);
  const later = await unpack(
    file(
      { ...first, format: 7, also: 1 },
      { storage: { a: "1", b: 2 } },
      { courses: [1, 2] },
      { game: { ...game, saved: [1], attempts: [], stars: 5 } },
      { end: 1, more: true },
    ),
  );
  assert.deepEqual(later.storage, { a: "1" });
  assert.equal((later.games[0] as Study & { stars: number }).stars, 5);
  await assert.rejects(
    unpack(file({ ...first, format: 9, reader: 9 }, { end: 0 })),
    /newer Vesper/,
  );
});
test("a game that cannot be shown is left out, a broken review is dropped", async () => {
  const review = { rows: [{ i: 0 }], complete: true };
  assert.equal(gameOf({ ...game, report: review })?.report, undefined);
  assert.deepEqual(gameOf({ ...game, others: [review] })?.others, []);
  // One game the app cannot open would keep all of it shut.
  for (const pgn of ["", "hello", "1. e4 e5 2. Ke3 *"])
    assert.equal(gameOf({ ...game, pgn }), undefined, pgn);
  for (const bad of [null, 5, [], {}, { id: "a" }, { id: 4, pgn: "1. e4 *" }])
    assert.equal(gameOf(bad), undefined);
  assert.equal(gameOf({ ...game, date: 1e300 })?.date, 0);
  const { games } = await unpack(
    file(first, { game }, { game: null }, { game: { id: "b" } }, { end: 3 }),
  );
  assert.deepEqual(
    games.map((g) => g.id),
    ["a"],
  );
});
test("a review that was stopped half way keeps its gaps", async () => {
  const [whole] = season(now),
    rows: Row[] = [];
  // Moves are searched side by side, so the later ones can be there first.
  for (const i of [0, 1, 4]) rows[i] = whole.report!.rows[i];
  const half = {
    ...whole,
    report: { ...whole.report!, rows, complete: false },
    others: [whole.report!],
  };
  const { games } = await unpack(await pack(head, {}, [[half]]));
  assert.deepEqual(games, [half]);
  assert.ok(!(2 in games[0].report!.rows));
  // One that says it is finished has none.
  assert.equal(
    gameOf({
      ...game,
      report: { ...half.report, rows: [null], complete: true },
    })?.report,
    undefined,
  );
});
test("games with another start or without a review come back as well", async () => {
  const list = [
    '[SetUp "1"]\n[FEN "8/8/8/4k3/8/8/4P3/4K3 w - - 0 1"]\n\n*',
    "1. e4 {[%clk 0:04:58]} e5 (1... c5 2. Nf3) 2. Nf3 *",
  ].map((pgn, i) => ({
    ...game,
    id: "g" + i,
    pgn,
    original: pgn,
    saved: [1],
    attempts: [{ i: 1, move: "e7e5", ok: true }],
    match: { bot: "pip", side: "Black" as const, result: "*" },
    archived: true,
  }));
  assert.deepEqual((await unpack(await pack(head, {}, [list]))).games, list);
});
test("anything else is refused as a whole", async () => {
  const good = await pack(head, storage, pages(season(now))),
    bytes = (text: string) => new Uint8Array(gzipSync(text));
  for (const cut of [30, good.length / 2, good.length - 1])
    await assert.rejects(unpack(good.slice(0, cut)), /damaged/, "cut " + cut);
  const flipped = good.slice();
  flipped[good.length >> 1] ^= 255;
  await assert.rejects(unpack(flipped), /damaged/);
  // Whole for the archive, but written only in part.
  const text = gunzipSync(good).toString();
  await assert.rejects(unpack(bytes(text.slice(0, 5000))), /damaged/);
  await assert.rejects(
    unpack(bytes(text.slice(0, text.lastIndexOf("{")))),
    /damaged/,
  );
  await assert.rejects(unpack(file(first, { game }, { end: 2 })), /damaged/);
  await assert.rejects(unpack(file(first, 5, { end: 0 })), /damaged/);
  for (const other of [
    new Uint8Array(),
    new Uint8Array(Buffer.from('[Event "x"]\n\n1. e4 *')),
    bytes("hello\n"),
    bytes("null\n"),
    bytes(""),
    file({ version: "1.0.0" }),
  ])
    await assert.rejects(unpack(other), /not a Vesper backup/);
});
test("trouble while the games are read ends the backup", async () => {
  async function* broken() {
    yield season(now).slice(0, 2);
    throw Error("The library is gone");
  }
  await assert.rejects(pack(head, {}, broken()), /library is gone/);
});
test("the newest three copies are kept, and nothing else is touched", async () => {
  const dir = join(mkdtempSync(join(tmpdir(), "vesper-bak-")), "backups"),
    at = (minute: number) => new Date(2026, 11, 23, 9, minute, 5);
  assert.equal(await newest(dir), undefined);
  mkdirSync(dir);
  writeFileSync(join(dir, "mine.vesper"), "x");
  for (const m of [1, 2, 3, 4, 5]) await keep(dir, new Uint8Array([m]), at(m));
  assert.deepEqual(readdirSync(dir), [
    "2026-12-23-090305000.vesper",
    "2026-12-23-090405000.vesper",
    "2026-12-23-090505000.vesper",
    "mine.vesper",
  ]);
  const last = await newest(dir);
  assert.deepEqual(await load(last!.file), new Uint8Array([5]));
  assert.ok(last!.made > 1e12);
  // A clock that was set back does not cost the copy that was just made.
  await keep(dir, new Uint8Array([6]), at(2));
  await keep(dir, new Uint8Array([7]), at(1));
  assert.deepEqual(await load((await newest(dir))!.file), new Uint8Array([7]));
  assert.deepEqual(readdirSync(dir), [
    "2026-12-23-090505000.vesper",
    "2026-12-23-090505001.vesper",
    "2026-12-23-090505002.vesper",
    "mine.vesper",
  ]);
});
test("undoing restores goes back one by one and loses nothing", async () => {
  const dir = join(mkdtempSync(join(tmpdir(), "vesper-bak-")), "backups"),
    text = (b: Uint8Array) => Buffer.from(b).toString();
  // Copies are named by the clock on the wall, across midnight as well.
  let now = "own",
    time = new Date(2026, 11, 24, 0, 0, 0, 0).getTime();
  const swap = async (next: string, undo = false) => {
    await keep(dir, Buffer.from(now), new Date(time), undo);
    time += 60000;
    now = next;
    if (undo) await used(dir);
  };
  const back = async () =>
    swap(text(await load((await newest(dir))!.file)), true);
  const held = async () => {
    const names = readdirSync(dir).sort();
    return Promise.all(names.map(async (n) => text(await load(join(dir, n)))));
  };
  await swap("wrong");
  await swap("also wrong");
  await back();
  assert.deepEqual([now, await held()], ["wrong", ["also wrong", "own"]]);
  await back();
  assert.deepEqual([now, await held()], ["own", ["wrong", "also wrong"]]);
  // Whoever goes on comes round to where it began.
  await back();
  assert.deepEqual([now, await held()], ["also wrong", ["own", "wrong"]]);
  // With three copies there is a fourth until the undo is done, and the
  // oldest of them is still there after it.
  await swap("third");
  assert.deepEqual(await held(), ["own", "wrong", "also wrong"]);
  await keep(dir, Buffer.from(now), new Date(time), true);
  assert.equal((await held()).length, 4);
  // An undo that failed is tried again.
  await back();
  assert.deepEqual(
    [now, await held()],
    ["also wrong", ["third", "own", "wrong"]],
  );
  await used(join(dir, "none"));
});
test("a file is written whole or not at all, and no reason names a path", async () => {
  const dir = mkdtempSync(join(tmpdir(), "vesper-bak-")),
    to = join(dir, "a.vesper"),
    bare = (e: Error) =>
      !e.message.includes(dir) && /could not/.test(e.message);
  await write(to, new Uint8Array([1]));
  await write(to, new Uint8Array([2, 3]));
  assert.deepEqual([...readFileSync(to)], [2, 3]);
  assert.deepEqual(readdirSync(dir), ["a.vesper"]);
  await assert.rejects(write(join(dir, "no/b.vesper"), new Uint8Array()), bare);
  await assert.rejects(load(join(dir, "gone.vesper")), bare);
  await assert.rejects(load(dir), bare);
  assert.ok(!existsSync(join(dir, "no")));
});
