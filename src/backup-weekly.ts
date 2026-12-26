// A backup every week, for the main process. It goes where the last one was
// saved by hand, or into the app's own folder. Only the newest few stay, and
// only files on the list of what was written here are ever deleted.
import { existsSync, readFileSync } from "node:fs";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { dayOf, write } from "./backup-files";
const DAY = 86400000,
  WEEK = 7 * DAY;
/** How many of them are kept. */
export const KEEP = 4;
const named = /^Vesper weekly \d{4}-\d\d-\d\d( \d+)?\.vesper$/;
type Made = { file: string; size: number };
type State = {
  /** When the last one was made, and when one failed after it. */
  last?: number;
  failed?: number;
  /** Where the student saved a backup. */
  folder?: string;
  made: Made[];
};
export class Weekly {
  private state: State;
  constructor(
    /** The app's own folder for backups. */
    private own: string,
    /** The file that remembers all of this. */
    private list: string,
  ) {
    this.state = { made: [] };
    try {
      const s = JSON.parse(readFileSync(list, "utf8")),
        time = (x: unknown) => (Number.isFinite(x) ? (x as number) : undefined);
      this.state = {
        last: time(s.last),
        failed: time(s.failed),
        folder: typeof s.folder === "string" ? s.folder : undefined,
        made: (Array.isArray(s.made) ? s.made : []).filter(
          (m: Partial<Made>) =>
            typeof m?.file === "string" &&
            named.test(basename(m.file)) &&
            Number.isInteger(m.size),
        ),
      };
    } catch {}
  }
  private keep(change: Partial<State>) {
    this.state = { ...this.state, ...change };
    return writeFile(this.list, JSON.stringify(this.state)).catch(() => {});
  }
  /** After a week, or a day after one that failed. */
  due(now = Date.now()) {
    const { last, failed } = this.state,
      // A clock that was set back must not stop them for good.
      over = (then: number | undefined, time: number) =>
        then === undefined || now - then >= time || then > now + DAY;
    return over(last, WEEK) && over(failed, DAY);
  }
  info() {
    return {
      last: this.state.last,
      failed: this.state.failed !== undefined,
    };
  }
  /** The next ones go to the place of this backup, which was made by hand. */
  follow(file: string) {
    return this.keep({ folder: dirname(file), failed: undefined });
  }
  /** Says whether it worked, and whether that is news. */
  async save(bytes: Uint8Array, now = Date.now()) {
    const { folder = this.own } = this.state;
    try {
      if (folder === this.own) await mkdir(folder, { recursive: true });
      const name = "Vesper weekly " + dayOf(new Date(now));
      let file = join(folder, name + ".vesper");
      for (let n = 2; existsSync(file); n++)
        file = join(folder, name + " " + n + ".vesper");
      await write(file, bytes);
      const made = [...this.state.made, { file, size: bytes.length }];
      await this.keep({ last: now, failed: undefined, made });
      await this.tidy();
      return { ok: true, news: false };
    } catch {
      const news = this.state.failed === undefined;
      await this.keep({ failed: now });
      return { ok: false, news };
    }
  }
  private async tidy() {
    const made = this.state.made.slice(-KEEP);
    for (const { file, size } of this.state.made.slice(0, -KEEP)) {
      const now = await stat(file).catch(() => undefined);
      // Another size means that somebody has put their own file there.
      if (now?.isFile() && now.size === size)
        await rm(file, { force: true }).catch(() => {});
    }
    await this.keep({ made });
  }
}
