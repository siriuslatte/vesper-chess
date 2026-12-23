// Turns the games of collect-lichess.mjs into plain numbers that can be read a
// million games at a time. Every move becomes one record: the score before and
// after it, seen by the player who moved, and what kind of move it was.
// tsx scripts/pack-lichess.ts games.tsv folder [processes]
import { fork } from "node:child_process";
import {
  closeSync,
  createWriteStream,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { constants, setPriority } from "node:os";
import { join } from "node:path";
import { parseSan } from "chessops/san";
import { INITIAL_FEN, position } from "../src/game";
import { kindOf } from "../src/level";

/** One record for a move: eight whole numbers of two bytes. */
export const MOVE = 8;
/** One record for a game: ten whole numbers of four bytes. */
export const GAME = 10;
const speeds = ["UltraBullet", "Bullet", "Blitz", "Rapid", "Classical"];
/** The scale of flat() in src/accuracy.ts. A mate looks like #3 or #-3. */
const flat = (e: string) => {
  if (e[0] !== "#")
    return Math.max(-9999, Math.min(9999, Math.round(Number(e) * 100)));
  const n = Math.min(99, Math.abs(Number(e.slice(1))));
  return e[1] === "-" ? n - 30000 : 30000 - n;
};
const number = (s: string) => parseInt(s.slice(0, 7), 16);

if (process.send) {
  // It takes every processor for minutes, so whatever else runs goes first.
  setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
  const [from, folder, part, parts] = process.argv.slice(2),
    size = statSync(from).size,
    begin = Math.floor((size * Number(part)) / Number(parts)),
    end = Math.floor((size * (Number(part) + 1)) / Number(parts)),
    file = openSync(from, "r"),
    buffer = Buffer.alloc(1 << 24),
    moves = createWriteStream(join(folder, "moves-" + part + ".bin")),
    games = createWriteStream(join(folder, "games-" + part + ".bin"));
  let at = begin,
    tail = "",
    // The line a part starts in the middle of belongs to the part before it.
    skip = begin > 0,
    count = 0,
    records = 0;
  outer: for (;;) {
    const got = readSync(file, buffer, 0, buffer.length, at);
    if (!got) break;
    const rows = (tail + buffer.toString("latin1", 0, got)).split("\n");
    let start = at - tail.length;
    at += got;
    tail = rows.pop()!;
    for (const row of rows) {
      const here = start;
      start += row.length + 1;
      if (skip) {
        skip = false;
        continue;
      }
      // A line that starts exactly on the border was skipped by the next part.
      if (here > end) break outer;
      const [speed, time, white, black, result, , a, b, sans, evals, clocks] =
        row.split("\t");
      const list = sans.split(" "),
        scores = evals.split(" "),
        left = clocks.split(" "),
        n = list.length,
        out = Buffer.alloc(n * MOVE * 2),
        extra = Number(time.split("+")[1]) || 0,
        p = position(INITIAL_FEN);
      let before = 20,
        landed = -1,
        ok = true;
      for (let i = 0; i < n; i++) {
        const m = parseSan(p, list[i]);
        if (!m || !("from" in m)) {
          ok = false;
          break;
        }
        const mine = i % 2 ? -1 : 1,
          score = scores[i] === "x" ? mine * 30000 : flat(scores[i]),
          kind = kindOf(p, m, landed);
        const spent =
          i > 1 && left[i] && left[i - 2]
            ? Math.max(0, Number(left[i - 2]) + extra - Number(left[i]))
            : -1;
        [
          mine * before,
          mine * score,
          kind.answers,
          kind.pieces,
          Math.min(32000, spent),
          kind.flags,
          i,
          left[i] ? Math.min(32000, Number(left[i])) : -1,
        ].forEach((v, k) => out.writeInt16LE(v, (i * MOVE + k) * 2));
        before = score;
        landed = kind.flags & 2 ? m.to : -1;
      }
      if (!ok) continue;
      const g = Buffer.alloc(GAME * 4),
        base = Number(time.split("+")[0]) || 0;
      [
        records,
        n,
        Number(white),
        Number(black),
        result === "1-0" ? 2 : result === "0-1" ? 0 : 1,
        speeds.indexOf(speed),
        number(a),
        number(b),
        base,
        extra,
      ].forEach((v, k) => g.writeInt32LE(v, k * 4));
      records += n;
      count++;
      games.write(g);
      if (!moves.write(out))
        await new Promise<void>((done) => moves.once("drain", done));
    }
  }
  closeSync(file);
  await Promise.all(
    [moves, games].map((s) => new Promise<void>((done) => s.end(done))),
  );
  process.send!({ count, records });
  process.disconnect!();
} else if (process.argv[1].includes("pack-lichess")) {
  const [from, folder, wanted = "10"] = process.argv.slice(2),
    parts = Number(wanted),
    t = Date.now();
  mkdirSync(folder, { recursive: true });
  const done = await Promise.all(
    Array.from(
      { length: parts },
      (_, k) =>
        new Promise<{ count: number; records: number }>((ok, no) => {
          const child = fork(process.argv[1], [
            from,
            folder,
            String(k),
            String(parts),
          ]);
          child
            .on("message", ok)
            .on("exit", (code) => code && no(Error("part " + k)));
        }),
    ),
  );
  // One file of games for everything, pointing into the moves of all parts.
  let base = 0;
  const all: Buffer[] = [];
  for (const [k, d] of done.entries()) {
    const g = readFileSync(join(folder, "games-" + k + ".bin"));
    // Two numbers would overflow four bytes only far beyond a million games.
    for (let i = 0; i < d.count; i++)
      g.writeInt32LE(g.readInt32LE(i * GAME * 4) + base, i * GAME * 4);
    base += d.records;
    all.push(g);
  }
  writeFileSync(join(folder, "games.bin"), Buffer.concat(all));
  console.log(
    done.reduce((s, d) => s + d.count, 0),
    "games,",
    base,
    "moves,",
    Math.round((Date.now() - t) / 1000) + "s",
  );
}
