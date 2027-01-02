import test, { mock } from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AWAY, occupied } from "../src/attention";
import { KEEP, Weekly } from "../src/backup-weekly";
import { keep } from "../src/backup-files";
import { Idle } from "../src/idle";
import { Notices } from "../src/notices";
import {
  firstPuzzles,
  greet,
  nameIn,
  readStudent,
  unknown,
  wish,
} from "../src/student";
import { read, record, today } from "../src/tactics";
import { knownInParts, knownPositions, type Tree } from "../src/theory";
import { opening } from "../src/review";
import { parseGames } from "../src/game";
import { placed } from "../src/window-state";
import { season } from "./season";
const DAY = 86400000;
test("the weekly backup keeps the last few and touches nothing else", async () => {
  const dir = mkdtempSync(join(tmpdir(), "vesper-weekly-")),
    own = join(dir, "own"),
    mine = join(dir, "mine"),
    list = join(dir, "weekly.json"),
    bytes = (n: number) => new Uint8Array(100 + n);
  mkdirSync(mine);
  try {
    let now = Date.UTC(2026, 0, 5, 12);
    let w = new Weekly(own, list);
    assert.ok(w.due(now));
    assert.deepEqual(await w.save(bytes(0), now), { ok: true, news: false });
    assert.ok(!w.due(now + 6 * DAY) && w.due(now + 7 * DAY));
    // A clock that was set back a year.
    assert.ok(w.due(now - 365 * DAY));
    // What a restore put next to it is not its business.
    await keep(own, new Uint8Array(5), new Date(now));
    await w.follow(join(mine, "By hand.vesper"));
    // Files that look the same and are somebody's own.
    writeFileSync(join(mine, "Vesper weekly 2020-01-01.vesper"), "mine");
    writeFileSync(join(mine, "Vesper weekly 2026-01-12.vesper"), "mine too");
    for (let n = 1; n <= KEEP + 2; n++) {
      now += 7 * DAY;
      w = new Weekly(own, list);
      assert.equal((await w.save(bytes(n), now)).ok, true);
      if (n === 2)
        // The student has put another file in the place of this one.
        writeFileSync(join(mine, "Vesper weekly 2026-01-19.vesper"), "other");
    }
    assert.equal(readdirSync(own).length, 1, "The copy of the restore");
    const left = readdirSync(mine).sort();
    assert.deepEqual(left, [
      "Vesper weekly 2020-01-01.vesper",
      "Vesper weekly 2026-01-12.vesper",
      "Vesper weekly 2026-01-19.vesper",
      "Vesper weekly 2026-01-26.vesper",
      "Vesper weekly 2026-02-02.vesper",
      "Vesper weekly 2026-02-09.vesper",
      "Vesper weekly 2026-02-16.vesper",
    ]);
    // A list somebody has changed never leads to a file of another name.
    const victim = join(mine, "Thesis.vesper");
    writeFileSync(victim, "12345");
    const state = JSON.parse(readFileSync(list, "utf8"));
    state.made.unshift({ file: victim, size: 5 });
    writeFileSync(list, JSON.stringify(state));
    await new Weekly(own, list).save(bytes(9), now + 7 * DAY);
    assert.ok(existsSync(victim));
    // The place has gone: told once, and tried again a day later.
    rmSync(mine, { recursive: true });
    w = new Weekly(own, list);
    now += 14 * DAY;
    assert.deepEqual(await w.save(bytes(1), now), { ok: false, news: true });
    assert.ok(w.info().failed && !w.due(now + DAY / 2) && w.due(now + DAY));
    assert.deepEqual(await w.save(bytes(1), now), { ok: false, news: false });
    await w.follow(join(dir, "elsewhere.vesper"));
    assert.ok(!w.info().failed);
    assert.equal((await w.save(bytes(1), now)).ok, true);
    writeFileSync(list, "{broken");
    assert.ok(new Weekly(own, list).due(now));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("the window opens where it was, or where it can be reached", () => {
  const main = { x: 0, y: 0, width: 1920, height: 1040 },
    right = { x: 1920, y: 0, width: 2560, height: 1400 },
    save = (x: object) => JSON.stringify({ maximized: false, ...x });
  assert.deepEqual(placed("", [main]), {
    width: 1410,
    height: 940,
    maximized: false,
  });
  assert.equal(placed("{broken", [main]).width, 1410);
  assert.equal(placed('{"x":1,"y":2,"width":null}', [main]).x, undefined);
  const there = { x: 2100, y: 60, width: 1500, height: 1000 };
  assert.deepEqual(placed(save(there), [main, right]), {
    ...there,
    maximized: false,
  });
  // That monitor is gone. Maximized stays maximized, on the one that is left.
  assert.deepEqual(placed(save({ ...there, maximized: true }), [main]), {
    x: 210,
    y: 20,
    width: 1500,
    height: 1000,
    maximized: true,
  });
  // Half over the edge is where the student put it.
  const half = { x: -400, y: 100, width: 1200, height: 800 };
  assert.equal(placed(save(half), [main]).x, -400);
  // Above the screen nobody can take hold of it.
  assert.ok(placed(save({ ...half, y: -300 }), [main]).y! >= 0);
  // Larger than the monitor that is left, or smaller than the app allows.
  const big = placed(save({ x: 5000, y: 0, width: 3000, height: 2000 }), [
    main,
  ]);
  assert.ok(big.width <= 1936 && big.height <= 1048 && big.x! >= 0);
  assert.equal(
    placed(save({ x: 0, y: 0, width: 300, height: 200 }), [main]).width,
    1060,
  );
  const tiny = placed(save(there), [{ x: 0, y: 0, width: 1024, height: 700 }]);
  assert.deepEqual(
    [tiny.x, tiny.y, tiny.width, tiny.height],
    [0, 0, 1060, 720],
  );
});
test("one message adds up the reviews since the window was in front", () => {
  let away = true,
    closed = 0;
  const shown: { title: string; click: () => void }[] = [],
    opened: string[] = [];
  const n = new Notices({
    away: () => away,
    show: (title, _body, click) => {
      shown.push({ title, click });
      return { close: () => closed++ };
    },
    open: (id) => opened.push(id),
  });
  n.ready("a", "Arden – Foe");
  n.ready("b", "Foe – Arden");
  assert.deepEqual(
    shown.map((x) => x.title),
    ["Your review is ready", "2 reviews are ready"],
  );
  assert.equal(closed, 1);
  shown[1].click();
  assert.deepEqual([opened, closed], [["b"], 2]);
  away = false;
  n.ready("c", "");
  assert.equal(shown.length, 2);
  away = true;
  n.ready("d", "");
  assert.equal(shown[2].title, "Your review is ready");
  n.seen();
  assert.equal(closed, 3);
});
test("what nobody uses is closed after a while", () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const closed: string[] = [],
      idle = new Idle(1000, (name) => closed.push(name));
    idle.hold("a");
    mock.timers.tick(5000);
    idle.free("a");
    idle.free("b");
    mock.timers.tick(900);
    idle.hold("a");
    mock.timers.tick(200);
    assert.deepEqual(closed, ["b"]);
    idle.free("a");
    mock.timers.tick(1000);
    assert.deepEqual(closed, ["b", "a"]);
    idle.free("a");
    idle.stop();
    mock.timers.tick(5000);
    assert.equal(closed.length, 2);
  } finally {
    mock.timers.reset();
  }
});
test("reviews wait for a student who plays or solves, not for an empty chair", () => {
  const x = { room: "bots", playing: true, last: 1000, now: 2000 };
  assert.ok(occupied(x));
  assert.ok(!occupied({ ...x, playing: false }));
  assert.ok(!occupied({ ...x, now: 1000 + AWAY }));
  assert.ok(occupied({ ...x, room: "puzzles", playing: false }));
  assert.ok(occupied({ ...x, room: "home" }));
  assert.ok(!occupied({ ...x, room: "home", playing: false }));
  assert.ok(!occupied({ ...x, room: "review" }));
});
const book = Array.from("abcde", (k) =>
    readFileSync(new URL("../assets/" + k + ".tsv", import.meta.url), "utf8")
      .trim()
      .replaceAll("\r", ""),
  ).join("\n"),
  often: Tree = JSON.parse(
    readFileSync(new URL("../assets/theory.json", import.meta.url), "utf8"),
  );
test("the opening book in parts is the whole book", async () => {
  let turns = 0;
  const parts = await knownInParts(book, often, async () => void turns++);
  assert.deepEqual(parts, knownPositions(book, often));
  assert.ok(turns > 50);
});
test("openings have the names a search line by line finds", () => {
  const lines = book
    .split("\n")
    .slice(1)
    .map((row) => row.split("\t"))
    .filter((r) => r[2])
    .map(([eco, title, line]) => ({
      name: eco + " · " + title,
      sans: line
        .replace(/\d+\. /g, "")
        .trim()
        .split(" "),
    }));
  for (const s of season()) {
    const g = parseGames(s.pgn)[0],
      moves = [...g.moves.mainline()].map((x) => x.san);
    let name = "",
      long = 0,
      count = 0;
    for (const l of lines) {
      let i = 0;
      while (i < l.sans.length && l.sans[i] === moves[i]) i++;
      count = Math.max(count, i);
      if (i === l.sans.length && i >= long) [name, long] = [l.name, i];
    }
    assert.deepEqual(opening(g, book), { name, count });
  }
});
test("the coach asks a new student only, and remembers the answers", () => {
  assert.ok(unknown([], [{ example: true }]));
  assert.ok(unknown(["pc.only"], []));
  assert.ok(!unknown(["screen"], [{ example: true }]));
  assert.ok(!unknown([], [{ example: true }, {}]));
  assert.equal(nameIn("  Arden \n the  Great "), "Arden the Great");
  assert.deepEqual(readStudent('{"name":" ","level":"x","goal":"tactics"}'), {
    goal: "tactics",
  });
  assert.deepEqual(readStudent("[broken"), {});
  assert.equal(
    greet("Done for today", { name: "Arden" }),
    "Done for today, Arden",
  );
  assert.equal(greet("Done for today", {}), "Done for today");
  assert.equal(read(firstPuzzles(null, { level: "new" })!).rating, 600);
  assert.equal(read(firstPuzzles(null, { level: "new" }, 1512)!).rating, 1500);
  // The first day counts from there and not from the usual 1200.
  const one = { id: "x", fen: "", moves: [], rating: 700, themes: [] },
    solved = record(read(firstPuzzles(null, { level: "new" })!), one, true);
  assert.ok(solved.rating > 600);
  assert.equal(today(solved)!.change, solved.rating - 600);
  assert.equal(
    today(read(JSON.stringify(solved)))!.change,
    solved.rating - 600,
  );
  assert.equal(firstPuzzles("{}", { level: "new" }), undefined);
  assert.equal(firstPuzzles(null, {}), undefined);
  assert.equal(wish({ goal: "games" }), undefined);
  assert.deepEqual(wish({ goal: "openings" })!.go, { room: "openings" });
});
