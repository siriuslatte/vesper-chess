import type { Config, Mood, Paths, Query, Search } from "./shared";
import type {
  Fetched,
  Node,
  Note,
  Older,
  Puzzle,
  Range,
  Site,
  Table,
} from "./online";
import type { Found } from "./releases";
import type { Report, Row } from "./review";
import { demo, makePgn, parseGames } from "./game";
import { mended } from "./keeping";
export type Env = {
  version: string;
  /** Whether this copy fetches newer versions by itself. */
  updates: boolean;
  paths: Paths;
  home: string;
  book: string;
  threads: number;
  gpu: string;
  cpu: string;
  networkOK: boolean;
  /** Whether a new student is asked who they are. */
  welcome: boolean;
  /** Whether this copy saves a backup every week. */
  weekly: boolean;
};
declare global {
  interface Window {
    desk: {
      /** All but the opening book, which comes in parts. */
      env(): Promise<Omit<Env, "book">>;
      /** The three buttons of the window follow the height and the color. */
      bar(height: number, night: boolean): Promise<void>;
      /** The openings of one volume, "a" to "e". */
      book(part: string): Promise<string>;
      weeklyDue(): Promise<boolean>;
      /** When the last weekly backup was made, and whether one failed since. */
      weeklyInfo(): Promise<{ last?: number; failed: boolean }>;
      /** Saves it. `news` is true for the first failure after a success. */
      weeklySave(bytes: Uint8Array): Promise<{ ok: boolean; news: boolean }>;
      /** Tells the student, when the window is not in front. */
      reviewReady(id: string, game: string): Promise<void>;
      /** The student clicked on such a message. */
      openReview(fn: (id: string) => void): () => void;
      exportPgn: (text: string) => Promise<boolean>;
      choose(k: keyof Paths, reset: boolean): Promise<Paths>;
      progress(
        fn: (id: number, r: Row, stage: string, done: number) => void,
      ): () => void;
      review(raw: string, c: Config, id: number): Promise<Row[]>;
      botMove(
        id: string,
        moves: string[],
        time?: number,
        /** Where the game began, when that was not the usual position. */
        fen?: string,
      ): Promise<{ move: string; mood?: Mood }>;
      ready(): Promise<string | undefined>;
      /** Looks for a newer version now. Fails when that is not possible. */
      checkUpdate(): Promise<Found | undefined>;
      /** Opens the page with the newest installer in the browser. */
      openRelease(): Promise<void>;
      restart(): Promise<void>;
      /** Asks where a backup goes. Nothing when the person changed their mind. */
      backupPlace(): Promise<string | undefined>;
      /** Writes the backup to a place that was given, which works once. */
      backupWrite(place: string, bytes: Uint8Array): Promise<void>;
      /** Asks for a backup file and reads it. */
      backupOpen(): Promise<Uint8Array<ArrayBuffer> | undefined>;
      /**
       * Keeps what a restore is about to replace in the app's own folder, or
       * what an undo of one is about to replace.
       */
      backupKeep(bytes: Uint8Array, undo: boolean): Promise<void>;
      /** When the newest of those copies was made. */
      backupKept(): Promise<number | undefined>;
      /** Takes the newest copy away, once an undo has put it back. */
      backupUsed(): Promise<void>;
      backupLast(): Promise<Uint8Array<ArrayBuffer> | undefined>;
      /** Loads the window again, after a restore. */
      reload(): Promise<void>;
      updated(fn: (found: Found) => void): () => void;
      openingMoves(moves: string[]): Promise<Node>;
      openingNotes(sans: string[]): Promise<(Note | null)[]>;
      openPage(page: string): Promise<void>;
      puzzles(level: number, theme: string): Promise<Puzzle[]>;
      tablebase(fen: string): Promise<Table>;
      player(site: Site, name: string): Promise<string>;
      games(site: Site, name: string, range: Range): Promise<Fetched[]>;
      /** The games before a moment: a month of them, or a page. */
      older(site: Site, name: string, at: number): Promise<Older>;
      botStop(): Promise<void>;
      cancel(): Promise<void>;
      /** A review in the background, at low priority and without progress. */
      reviewQuiet(raw: string, c: Config): Promise<Row[]>;
      cancelQuiet(): Promise<void>;
      search(q: Query, c: Config): Promise<Search>;
    };
  }
}
export type Study = {
  id: string;
  pgn: string;
  original: string;
  report?: Report;
  /** Finished reviews with other engines or efforts. */
  others?: Report[];
  saved: number[];
  attempts: { i: number; move: string; ok: boolean }[];
  date: number;
  example?: boolean;
  match?: {
    bot: string;
    side: "White" | "Black";
    result: string;
    /**
     * Half-moves that were already on the board, in a game that was taken up
     * from a position of another one.
     */
    from?: number;
    /** The coach sat beside the student and warned before blunders. */
    coach?: true;
    /** How often the student took a move back. */
    backs?: number;
  };
  /** Where a game of a connected account came from. */
  source?: {
    site: Site;
    id: string;
    /** Accuracy of White and Black as that site published it. */
    accuracy?: [number, number];
  };
  /** The side the owner of that account had. */
  own?: "White" | "Black";
  /** Reviewed in the background and not looked at yet. */
  fresh?: boolean;
  /**
   * An old game that came with many others. It is reviewed when it is opened,
   * not by itself. Its moves were checked and written out when it came in.
   */
  quiet?: boolean;
  /** Put away: out of the lists, but kept. */
  archived?: boolean;
};
export const db = new Promise<IDBDatabase>((resolve, reject) => {
  const r = indexedDB.open("vesper", 1);
  r.onupgradeneeded = () =>
    r.result.createObjectStore("studies", { keyPath: "id" });
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
let held: Promise<void> | undefined;
/**
 * Lets nothing more into the library while a backup takes its place. What
 * comes in the meantime waits until the function this gives back is called.
 */
export function hold() {
  let open = () => {};
  held = new Promise((ok) => (open = ok));
  return () => {
    held = undefined;
    open();
  };
}
export function create(pgn: string, example = false): Study {
  return {
    id: crypto.randomUUID(),
    original: pgn,
    pgn,
    saved: [],
    attempts: [],
    date: Date.now(),
    example,
  };
}
export const save = (s: Study) => saveAll([s]);
/** Saves games together: all of them, or none when it fails. */
export async function saveAll(list: Study[]) {
  await held;
  const d = await db;
  return new Promise<void>((ok, fail) => {
    const tx = d.transaction("studies", "readwrite");
    for (const s of list) tx.objectStore("studies").put(s);
    tx.oncomplete = () => ok();
    tx.onabort = () => fail(tx.error);
  });
}
/** Removes games for good. */
export async function remove(ids: string[]) {
  await held;
  const d = await db;
  return new Promise<void>((ok, fail) => {
    const tx = d.transaction("studies", "readwrite");
    for (const id of ids) tx.objectStore("studies").delete(id);
    tx.oncomplete = () => ok();
    tx.onabort = () => fail(tx.error);
  });
}
export async function library() {
  const d = await db;
  const list = await new Promise<Study[]>((ok, fail) => {
    const req = d.transaction("studies").objectStore("studies").getAll();
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
  if (!list.length) {
    const first = create(makePgn(parseGames(demo)[0]), true);
    await save(first);
    list.push(first);
  }
  for (const s of list) {
    const value = mended(s);
    if (value) save(Object.assign(s, value)).catch(() => {});
  }
  return list.sort((a, b) => b.date - a.date);
}
