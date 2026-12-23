// New versions for a copy that was installed from a GitHub release. The
// newest release carries a list of the app's files and one archive with them.
// Both are fetched here, by the main process, and nothing is sent along but
// the address itself. src/updates.ts puts the files into place.
import { BUNDLE, MANIFEST, unpack } from "./bundle";
import type { Get } from "./online";
import { newer, parse, type Updates } from "./updates";
/** A newer version: ready for the next start, or only as a new installer. */
export type Found = { version: string; page?: boolean };
/** How much may come, in bytes, and how long it may take, in milliseconds. */
export const limits = {
  list: { size: 1_000_000, time: 20_000 },
  files: { size: 60_000_000, time: 600_000 },
};
type Limit = { size: number; time: number };
/** Reads an answer that is not trusted to end, in time or at all. */
export async function load(get: Get, url: string, { size, time }: Limit) {
  const signal = AbortSignal.timeout(time),
    late = new Promise<never>((_, fail) =>
      signal.addEventListener("abort", () => fail(signal.reason)),
    );
  late.catch(() => {});
  const r = await Promise.race([
    get(url, { signal, cache: "no-store", credentials: "omit" }),
    late,
  ]);
  const reader = r.body?.getReader();
  try {
    if (!r.ok || !reader) throw Error("The server answered " + r.status);
    if (Number(r.headers.get("content-length")) > size)
      throw Error("Answer too large");
    const parts: Uint8Array[] = [];
    for (let n = 0; ;) {
      const { done, value } = await Promise.race([reader.read(), late]);
      if (done) return Buffer.concat(parts);
      parts.push(value);
      if ((n += value.length) > size) throw Error("Answer too large");
    }
  } catch (e) {
    void reader?.cancel().catch(() => {});
    throw e;
  }
}
export class Releases {
  private running?: Promise<Found | undefined>;
  private asked = false;
  private at: string;
  constructor(
    private updates: Updates,
    private get: Get,
    host = "https://github.com",
    private most = limits,
  ) {
    this.at = host + "/" + updates.repository + "/releases/";
  }
  /** Where a person finds the newest installer. */
  get page() {
    return this.at + "latest";
  }
  /**
   * Looks for a newer version and brings it in. One look at a time. When a
   * person asked, one that did not start gets another chance.
   */
  check(running: string, asked = false) {
    this.asked ||= asked;
    return (this.running ??= this.look(running).finally(() => {
      this.running = undefined;
      this.asked = false;
    }));
  }
  private async look(running: string): Promise<Found | undefined> {
    const { updates, most } = this;
    const r = parse(
        String(
          await load(
            this.get,
            this.at + "latest/download/" + MANIFEST,
            most.list,
          ),
        ),
      ),
      { version } = r;
    r.notes = r.notes.slice(0, 200);
    if (!newer(version, running)) return;
    // Another Electron or engine comes with an installer only.
    if (r.shell !== updates.shell) return { version, page: true };
    if (updates.refused(version) && !this.asked) return;
    if (!updates.ready(version)) {
      // From the release that was just read, should a newer one appear now.
      const files = await unpack(
        await load(
          this.get,
          this.at + "download/v" + version + "/" + BUNDLE,
          most.files,
        ),
      );
      if (files.size !== Object.keys(r.files).length)
        throw Error("Damaged update archive");
      updates.install(r, (f) => files.get(f) ?? "");
    }
    return { version };
  }
}
