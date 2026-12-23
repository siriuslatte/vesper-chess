// Backups on the disk, for the main process. A file appears at once and
// whole, or not at all.
import {
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
/** The largest file that is written or read, compressed. */
export const LIMIT = 500_000_000;
/** How many copies are kept of what a restore replaced. */
const KEEP = 3;
/** Windows can hold a new file for a moment while it scans it. */
async function move(from: string, to: string) {
  for (let i = 0; ; i++)
    try {
      return await rename(from, to);
    } catch (e) {
      if (i === 10) throw e;
      await new Promise((ok) => setTimeout(ok, 100));
    }
}
// The reasons Windows gives name the file, which is nothing for the window.
export async function write(file: string, bytes: Uint8Array) {
  const part = file + ".part";
  try {
    await writeFile(part, bytes);
    await move(part, file);
  } catch {
    await rm(part, { force: true }).catch(() => {});
    throw Error("The backup could not be saved there.");
  }
}
export async function load(file: string) {
  const size = await stat(file).then(
    (s) => s.size,
    () => 0,
  );
  if (size > LIMIT) throw Error("This backup is too large.");
  try {
    return new Uint8Array(await readFile(file));
  } catch {
    throw Error("This file could not be read.");
  }
}
const two = (n: number) => String(n).padStart(2, "0");
/** "2026-12-23", as the clock on the wall has it. */
export const dayOf = (d: Date) =>
  [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join("-");
const named = /^\d{4}-\d\d-\d\d-\d{9}\.vesper$/;
/** The copies in the app's own folder, the one to go back to last. */
async function copies(folder: string) {
  const names = await readdir(folder).catch(() => []);
  return names.filter((n) => named.test(n)).sort();
}
/** The name so many milliseconds after this one. */
function beside(name: string, by: number) {
  const iso = name.replace(/^(.{10})-(..)(..)(..)(...).*$/, "$1T$2:$3:$4.$5Z");
  return new Date(Date.parse(iso) + by)
    .toISOString()
    .replace("T", "-")
    .replace(/[:.Z]/g, "");
}
/**
 * Keeps a copy of what is about to be replaced, next to the last two. What an
 * undo replaces goes behind the others. So the next undo goes back one more,
 * and none of them pushes a copy out.
 */
export async function keep(
  folder: string,
  bytes: Uint8Array,
  now = new Date(),
  undo = false,
) {
  await mkdir(folder, { recursive: true });
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map(two);
  time.push(String(now.getMilliseconds()).padStart(3, "0"));
  const all = await copies(folder),
    last = undo && all[0],
    latest = all.at(-1);
  let name = dayOf(now) + "-" + time.join("");
  if (last) name = beside(last, -1);
  // The clock may have been set back since the copy before.
  else if (latest && name <= latest) name = beside(latest, 1);
  await write(join(folder, name + ".vesper"), bytes);
  // Until the undo is done there is one more.
  for (const old of (await copies(folder)).slice(last ? 1 : 0, -KEEP))
    await rm(join(folder, old), { force: true });
}
/** Takes the newest copy away, once an undo has put it back. */
export async function used(folder: string) {
  const name = (await copies(folder)).at(-1);
  if (name) await rm(join(folder, name), { force: true });
}
/** The newest of those copies, and when it was made. */
export async function newest(folder: string) {
  const name = (await copies(folder)).at(-1);
  if (!name) return;
  const file = join(folder, name);
  return { file, made: (await stat(file)).mtimeMs };
}
