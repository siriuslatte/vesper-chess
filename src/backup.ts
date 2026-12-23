// A backup: all games, reviews and training progress in one file.
// The file is a compressed list of lines and each line is a JSON value of its
// own, so a library of any size never has to be one giant text. The first
// line says what the file is, then come the saved values, one line for each
// game and the number of games at the end. Whatever a reader does not know it
// leaves out, so files of older and newer versions can be read as well.
import { parseGames } from "./game";
import { activeDays, readLog } from "./progress";
import type { Report, Row } from "./review";
import type { Study } from "./store";
import { read } from "./tactics";
/** Raised when files change. Readers down to `READER` still understand them. */
export const FORMAT = 1;
const READER = 1;
/** What is saved outside the library, by its key. */
export type Stored = Record<string, string>;
export type Head = {
  /** The version of the app that wrote it. */
  app: string;
  /** When, in milliseconds. */
  made: number;
  games: number;
};
export type Backup = { head: Head; storage: Stored; games: Study[] };
/** The most a file may hold, unpacked: text in all, text in a line, games. */
const most = { text: 4e9, line: 2e8, games: 500000 };
const foreign = "This file is not a Vesper backup.",
  damaged = "This backup is damaged.";
// Settings about the engines and processors of one PC. They stay there.
const machine = ["mode", "threads", "hash", "backend"];
/** Values that only make sense on one PC have a key that begins with this. */
export const LOCAL = "pc.";
function fields(text?: string): Record<string, unknown> {
  try {
    const v = JSON.parse(text || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
/** Everything but what belongs to this PC. New keys are part of it as well. */
export function portable(storage: Stored): Stored {
  const out = Object.fromEntries(
    Object.entries(storage).filter(([k]) => !k.startsWith(LOCAL)),
  );
  if (out.config) {
    const c = fields(out.config);
    for (const k of machine) delete c[k];
    out.config = JSON.stringify(c);
  }
  return out;
}
/** What to have saved after a restore: the backup, and what is this PC's own. */
export function merged(now: Stored, backup: Stored): Stored {
  const out = portable(backup);
  for (const [k, v] of Object.entries(now)) if (k.startsWith(LOCAL)) out[k] = v;
  const own = Object.entries(fields(now.config)).filter(
    ([k]) => machine.includes(k) || k === "rev",
  );
  if (own.length)
    out.config = JSON.stringify({
      ...fields(out.config),
      ...Object.fromEntries(own),
    });
  return out;
}
/** What a library amounts to, to compare one with another. */
export function about(storage: Stored, games: Study[]) {
  const own = games.filter((s) => !s.example);
  return {
    games: own.length,
    reviews: own.filter((s) => s.report?.complete).length,
    puzzles: read(storage.puzzles || null).played,
    days: activeDays(readLog(storage.activity || null), own).size,
  };
}
export type About = ReturnType<typeof about>;
/** Writes a backup. The games come in pages, and `step` hears how many went. */
export async function pack(
  head: Head,
  storage: Stored,
  pages: AsyncIterable<Study[]> | Iterable<Study[]>,
  step: (games: number) => void = () => {},
): Promise<Uint8Array<ArrayBuffer>> {
  const zip = new CompressionStream("gzip"),
    out = new Response(zip.readable).arrayBuffer(),
    to = zip.writable.getWriter(),
    text = new TextEncoder();
  const put = (list: object[]) =>
    to.write(text.encode(list.map((x) => JSON.stringify(x) + "\n").join("")));
  out.catch(() => {});
  try {
    await put([
      { vesper: "backup", format: FORMAT, reader: READER, ...head },
      { storage: portable(storage) },
    ]);
    let n = 0;
    for await (const page of pages) {
      await put(page.map((game) => ({ game })));
      step((n += page.length));
    }
    await put([{ end: n }]);
    await to.close();
  } catch (e) {
    to.abort(e).catch(() => {});
    throw e;
  }
  return new Uint8Array(await out);
}
/** The lines of a compressed file, without ever holding all of its text. */
async function* lines(bytes: Uint8Array<ArrayBuffer>) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) throw Error(foreign);
  const from = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"))
    .pipeThrough(new TextDecoderStream("utf-8", { fatal: true }))
    .getReader();
  try {
    let rest: string[] = [],
      length = 0,
      all = 0;
    for (;;) {
      const { done, value } = await from.read().catch(() => {
        throw Error(damaged);
      });
      if (done) break;
      const [first, ...more] = value.split("\n");
      rest.push(first);
      length += first.length;
      all += value.length;
      if (length > most.line || all > most.text)
        throw Error("This backup is too large.");
      for (const next of more) {
        yield rest.join("");
        rest = [next];
        length = next.length;
      }
    }
    if (length) throw Error(damaged);
  } finally {
    void from.cancel().catch(() => {});
  }
}
const object = (x: unknown): x is Record<string, any> =>
  !!x && typeof x === "object" && !Array.isArray(x);
const list = (x: unknown): x is unknown[] => Array.isArray(x);
/** Whether every screen can show this reviewed move. */
const readable = (row: unknown): row is Row =>
  object(row) &&
  Number.isInteger(row.i) &&
  typeof row.label === "string" &&
  object(row.best) &&
  list(row.best.pv) &&
  object(row.actual) &&
  list(row.actual.pv) &&
  list(row.tags ?? []);
/**
 * A review, or nothing when it cannot be read. One that was stopped half way
 * has gaps where moves are missing. A file holds a null in their place, which
 * no screen expects, so they become gaps again.
 */
function reviewOf(x: unknown): Report | undefined {
  if (!object(x) || !object(x.config) || !list(x.rows)) return;
  const rows: Row[] = [];
  for (const [i, row] of x.rows.entries())
    if (readable(row)) rows[i] = row;
    else if (row !== null || x.complete) return;
  return { ...x, rows } as Report;
}
/** Whether the app can open these moves. One bad game would keep it shut. */
function opens(pgn: string) {
  try {
    return parseGames(pgn).length > 0;
  } catch {
    return false;
  }
}
/** A game as the library needs it, or nothing when it cannot be one. */
export function gameOf(x: unknown): Study | undefined {
  if (
    !object(x) ||
    typeof x.id !== "string" ||
    !x.id ||
    typeof x.pgn !== "string" ||
    !opens(x.pgn)
  )
    return;
  const game = { ...x } as Study;
  if (typeof x.original !== "string") game.original = game.pgn;
  if (!list(x.saved)) game.saved = [];
  if (!list(x.attempts)) game.attempts = [];
  // Further than this no calendar goes.
  if (!Number.isFinite(x.date) || Math.abs(x.date) > 8e15) game.date = 0;
  // A review that cannot be read goes, and the game can be reviewed again.
  if (x.report !== undefined) game.report = reviewOf(x.report);
  if (!game.report) delete game.report;
  if (x.others !== undefined)
    game.others = list(x.others)
      ? x.others.map(reviewOf).filter((r) => r !== undefined)
      : [];
  return game;
}
/** Lets the window draw and answer, when the last time is a moment ago. */
function breather(every = 12) {
  let last = performance.now();
  return async () => {
    if (performance.now() - last < every) return;
    await new Promise((ok) => setTimeout(ok));
    last = performance.now();
  };
}
/** Reads a backup, or fails with a reason a person understands. */
export async function unpack(
  bytes: Uint8Array<ArrayBuffer>,
  step: (share: number) => void = () => {},
): Promise<Backup> {
  let head: Head | undefined,
    end: number | undefined,
    read = 0;
  const storage: Stored = {},
    games = new Map<string, Study>(),
    breathe = breather();
  for await (const line of lines(bytes)) {
    await breathe();
    let x: any;
    try {
      x = JSON.parse(line);
    } catch {
      throw Error(head ? damaged : foreign);
    }
    if (!head) {
      if (x?.vesper !== "backup" || !Number.isInteger(x.format))
        throw Error(foreign);
      if (x.reader > FORMAT)
        throw Error("This backup is from a newer Vesper. Update this one.");
      head = {
        app: String(x.app).slice(0, 20),
        made: Number.isFinite(x.made) ? x.made : 0,
        games: Number.isInteger(x.games) ? x.games : 0,
      };
    } else if (!object(x)) throw Error(damaged);
    else if (object(x.storage)) {
      for (const [k, v] of Object.entries(x.storage))
        if (typeof v === "string") storage[k] = v;
    } else if ("game" in x) {
      if (++read > most.games) throw Error("This backup is too large.");
      const game = gameOf(x.game);
      if (game) games.set(game.id, game);
      if (read % 25 === 0) step(Math.min(1, read / (head.games || read)));
    } else if ("end" in x) end = x.end;
  }
  // Without its last line a file was cut short.
  if (!head) throw Error(foreign);
  if (end !== read) throw Error(damaged);
  return { head, storage, games: [...games.values()] };
}
