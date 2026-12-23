// Takes everything the app has saved out of the browser's stores, and puts a
// backup in its place. The games and the other saved values live in two
// stores that cannot change together, so the values first go in with the
// games, in the same transaction, and move to their own place when the app
// opens the next time. Whatever happens on the way, it is all of the old
// state or all of the new one.
import { merged, pack, type Backup, type Stored } from "./backup";
import { demo } from "./game";
import { create, db, hold, type Study } from "./store";
/** Holds the values of a restore. An older version sees one more example. */
const PENDING = "restored-progress";
type Pending = Study & { storage?: Stored };
/** Everything saved outside the library, whatever wrote it. */
export function stored(): Stored {
  const out: Stored = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)!;
    out[key] = localStorage.getItem(key)!;
  }
  return out;
}
/** Saves exactly these values. Fails without a change when they do not fit. */
function put(values: Stored) {
  const old = stored(),
    all = (x: Stored) => {
      localStorage.clear();
      for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v);
    };
  try {
    all(values);
  } catch (e) {
    all(old);
    throw e;
  }
}
const answer = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, fail) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
const games = async (mode: IDBTransactionMode = "readonly") =>
  (await db).transaction("studies", mode).objectStore("studies");
/** The library, a page at a time, so the window stays awake. */
async function* pages(size = 25) {
  for (let last = ""; ;) {
    const page: Study[] = await answer(
      (await games()).getAll(IDBKeyRange.lowerBound(last, true), size),
    );
    if (page.length) yield page;
    if (page.length < size) return;
    last = page.at(-1)!.id;
  }
}
/** The whole state of the app as a backup file. */
export async function backup(app: string, step: (share: number) => void) {
  const count = await answer((await games()).count());
  return pack({ app, made: Date.now(), games: count }, stored(), pages(), (n) =>
    step(Math.min(1, n / (count || 1))),
  );
}
/**
 * Replaces everything with a backup. When it fails nothing has changed. When
 * it is done the window has to load again, and until then nothing the old
 * games still want to save gets through.
 */
export async function replace(b: Backup, step: (share: number) => void) {
  const values = merged(stored(), b.storage),
    progress: Pending = { ...create(demo, true), id: PENDING, storage: values },
    release = hold();
  try {
    // Try whether they fit before anything is given up.
    const old = stored();
    put(values);
    put(old);
    const tx = (await db).transaction("studies", "readwrite"),
      into = tx.objectStore("studies");
    await new Promise<void>((ok, fail) => {
      let i = 0,
        reason: unknown;
      tx.oncomplete = () => ok();
      tx.onabort = () => fail(reason || tx.error || Error("It did not fit."));
      // A few at a time. The transaction stays open while they follow each
      // other, and nothing of it counts when one of them fails.
      const more = () => {
        try {
          let last: IDBRequest | undefined;
          for (const end = i + 25; i < end && i < b.games.length; i++)
            last = into.put(b.games[i]);
          step(i / (b.games.length || 1));
          if (last) last.onsuccess = more;
          else into.put(progress);
        } catch (e) {
          reason = e;
          tx.abort();
        }
      };
      into.clear();
      more();
    });
  } catch (e) {
    release();
    throw e;
  }
  // They are in for good now. This only saves the next window from reading
  // old values before settle() has run.
  try {
    put(values);
  } catch {}
}
/** Finishes a restore when the app opens. Says whether there was one. */
export async function settle() {
  const found: Pending | undefined = await answer((await games()).get(PENDING));
  if (!found) return false;
  // The window that was open has gone, and with it anything it saved late.
  try {
    if (found.storage) put(merged(stored(), found.storage));
  } catch {}
  await answer((await games("readwrite")).delete(PENDING));
  return true;
}
