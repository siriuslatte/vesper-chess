// A PGN file with many games, up to tens of thousands. It is read a piece at
// a time, so the window stays awake, and games the library has are left out.
import { makePgn, parseGames, tagIn } from "./game";
import type { Study } from "./store";
import { fingerprint, fingerprintOf } from "./sync";
/** The largest file that is read, in bytes. */
export const LARGEST = 200_000_000;
const header = /^\s*\[[\w+#=:-]+\s+"/;
/**
 * The games of a file as they are written, each with the place where it ends.
 * A new one begins with the first tag after some moves.
 */
export function* split(text: string): Generator<{ pgn: string; end: number }> {
  let from = 0,
    moves = false,
    event = false,
    comment = false,
    blank = true;
  for (let at = 0; at < text.length;) {
    let end = text.indexOf("\n", at);
    if (end < 0) end = text.length;
    const line = text.slice(at, end),
      opens = /^\s*\[Event\s+"/.test(line);
    // A comment nobody closed must not swallow the rest of the file.
    if (comment && blank && opens) comment = false;
    if (!comment && header.test(line)) {
      if (moves || (opens && event)) {
        const pgn = text.slice(from, at).trim();
        if (pgn) yield { pgn, end: at };
        from = at;
        moves = event = false;
      }
      event ||= opens;
    } else if (line.trim() && !(line[0] === "%" && !comment)) {
      if (!/^\uFEFF?\s*$/.test(line)) moves = true;
      for (let i = 0; i < line.length; i++) {
        const close = comment ? line.indexOf("}", i) : -1;
        if (comment) {
          if (close < 0) break;
          comment = false;
          i = close;
        } else if (line[i] === "{") comment = true;
        else if (line[i] === ";") break;
      }
    }
    blank = !line.trim();
    at = end + 1;
  }
  const pgn = text.slice(from).trim();
  if (pgn) yield { pgn, end: text.length };
}
/**
 * What makes a game the same as another one: its players and moves. Without
 * names two games can have the same moves by chance, so the text decides.
 */
const keyOf = (pgn: string, print: string) =>
  print.startsWith("|") || /^\?|^[^|]*\|\??\|/.test(print)
    ? "text:" + pgn.trim()
    : print;
export const keyOfStudy = (s: Study) => keyOf(s.original, fingerprintOf(s));
export const keyOfText = (pgn: string) => keyOf(pgn, fingerprint(pgn));
/** The game of the library that is this one, also when it is put away. */
export function twin(items: Study[], pgn: string) {
  const key = keyOfText(pgn);
  return (
    items.find((x) => x.original === pgn && x.pgn === pgn) ||
    items.find((x) => keyOfStudy(x) === key)
  );
}
/** When a game was played, as far as its tags say. */
export function dateOf(pgn: string, now = Date.now()) {
  const day = (k: string) =>
      tagIn(pgn, k).match(/^(\d{4})(?:[.-](\d\d))?(?:[.-](\d\d))?/),
    time = (k: string) => tagIn(pgn, k).match(/^(\d\d):(\d\d)(?::(\d\d))?/);
  const utc = day("UTCDate"),
    d = utc || day("Date") || day("EndDate"),
    t = time(utc ? "UTCTime" : "Time");
  if (!d || +d[1] < 1000) return now;
  const parts = [
      +d[1],
      Math.max(1, Math.min(12, +(d[2] || 1))) - 1,
      Math.max(1, Math.min(31, +(d[3] || 1))),
      t ? +t[1] : 12,
      t ? +t[2] : 0,
      t ? +(t[3] || 0) : 0,
    ] as const,
    when = utc ? Date.UTC(...parts) : new Date(...parts).getTime();
  return Math.min(now, when);
}
/** What a file holds, before anything is taken from it. */
export type Bunch = {
  text: string;
  /** Games the library does not have. */
  fresh: number;
  /** Games it has already, the ones that were put away among them. */
  known: number;
  /** The first of the new ones, to pick a single one from. */
  first: string[];
};
export async function scan(
  text: string,
  items: Study[],
  breathe: () => Promise<void>,
  most = 60,
): Promise<Bunch> {
  const have = await keysOf(items, breathe),
    out: Bunch = { text, fresh: 0, known: 0, first: [] };
  for (const { pgn } of split(text)) {
    const key = keyOfText(pgn);
    if (have.has(key)) out.known++;
    else {
      have.add(key);
      if (++out.fresh <= most) out.first.push(pgn);
    }
    await breathe();
  }
  return out;
}
async function keysOf(items: Study[], breathe: () => Promise<void>) {
  const out = new Set<string>();
  for (const s of items) {
    out.add(keyOfStudy(s));
    await breathe();
  }
  return out;
}
/** Games that are saved at once. */
const PART = 200;
/**
 * Takes every new game of a file. A game that cannot be read is counted and
 * left out. Whatever has been saved stays when it is stopped.
 */
export async function collect(
  text: string,
  items: Study[],
  desk: {
    breathe: () => Promise<void>;
    save: (list: Study[]) => Promise<void>;
    step: (share: number, came: number) => void;
    stopped: () => boolean;
  },
) {
  const have = await keysOf(items, desk.breathe),
    came: Study[] = [];
  let part: Study[] = [],
    known = 0,
    bad = 0;
  const flush = async () => {
    if (!part.length) return;
    await desk.save(part);
    came.push(...part);
    part = [];
  };
  for (const { pgn, end } of split(text)) {
    if (desk.stopped()) break;
    await desk.breathe();
    if (have.has(keyOfText(pgn))) {
      known++;
      continue;
    }
    have.add(keyOfText(pgn));
    try {
      for (const g of parseGames(pgn)) {
        const own = makePgn(g),
          key = keyOfText(own);
        // The same game, written in another way.
        if (key !== keyOfText(pgn) && have.has(key)) {
          known++;
          continue;
        }
        have.add(key);
        part.push({
          id: crypto.randomUUID(),
          original: own,
          pgn: own,
          saved: [],
          attempts: [],
          date: dateOf(pgn),
          quiet: true,
        });
      }
    } catch {
      bad++;
    }
    if (part.length >= PART) {
      await flush();
      desk.step(end / text.length, came.length);
    }
  }
  await flush();
  return { came, known, bad };
}
