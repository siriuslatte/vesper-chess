import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, normalize } from "node:path";
/** One published version of the app code. Engines and Electron stay installed. */
export type Release = {
  version: string;
  notes: string;
  shell: string;
  files: Record<string, string>;
};
/**
 * Written next to the installed app when it is packaged. New versions come
 * from a folder on the same PC or from the releases of a GitHub repository.
 */
export type Channel = { folder?: string; repository?: string; shell: string };
type State = {
  active?: string;
  good?: string;
  /** The good one before that. Copies up to 1.7.1 do not know it. */
  before?: string;
  announced?: string;
  tries: number;
  bad: string[];
};
/** Windows can hold a file for a moment while another program scans it. */
function patiently<T>(run: () => T): T {
  for (let i = 0; ; i++)
    try {
      return run();
    } catch (e) {
      if (i === 20 || (e as NodeJS.ErrnoException).code === "ENOENT") throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
}
const read = (file: string) => patiently(() => readFileSync(file));
export const sha = (file: string) =>
  createHash("sha256").update(read(file)).digest("hex");
export function newer(a: string, b: string) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
const move = (from: string, to: string) =>
  patiently(() => {
    rmSync(to, { recursive: true, force: true });
    renameSync(from, to);
  });
/** Flushed, or a power cut soon afterwards could leave an empty file. */
const write = (file: string, data: string | Uint8Array) =>
  writeFileSync(file, data, { flush: true });
const inside = (file: string) =>
  !isAbsolute(file) && !normalize(file).startsWith("..") && !file.includes(":");
/** Reads what a release says about itself, or fails. */
export function parse(text: string): Release {
  const r = JSON.parse(text) as Release;
  if (
    !/^\d+\.\d+\.\d+$/.test(r?.version) ||
    typeof r.notes !== "string" ||
    typeof r.shell !== "string" ||
    !r.files?.["dist/main.cjs"] ||
    !Object.entries(r.files).every(([f, hash]) => inside(f) && hash)
  )
    throw Error("Invalid release");
  return r;
}
/** "owner/name", as GitHub allows it. */
const repository = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/;
export class Updates {
  private dir: string;
  constructor(
    home: string,
    /** Version that came with the installer. */
    public bundled: string,
    private channel?: Channel,
  ) {
    this.dir = join(home, "updates");
  }
  /** Whether this copy has a place to get newer versions from. */
  get connected() {
    return !!(this.channel?.folder || this.repository);
  }
  /** Where a copy without a folder of its own finds its releases. */
  get repository() {
    const { folder, repository: name } = this.channel || {};
    return !folder && name && repository.test(name) ? name : undefined;
  }
  /** The Electron and the engines a release must be made for. */
  get shell() {
    return this.channel?.shell;
  }
  private get state(): State {
    const none = { tries: 0, bad: [] },
      file = join(this.dir, "state.json");
    // A new state that never took its place is still the newest one.
    for (const f of [file, file + ".tmp"])
      try {
        return { ...none, ...JSON.parse(String(read(f))) };
      } catch {}
    return none;
  }
  private set state(s: State) {
    mkdirSync(this.dir, { recursive: true });
    const file = join(this.dir, "state.json");
    write(file + ".tmp", JSON.stringify(s));
    move(file + ".tmp", file);
  }
  private release(version: string) {
    try {
      return parse(String(read(join(this.dir, version, "release.json"))));
    } catch {}
  }
  private intact(version: string, r = this.release(version)) {
    try {
      return (
        r?.version === version &&
        r.shell === this.shell &&
        Object.entries(r.files).every(
          ([f, hash]) => sha(join(this.dir, version, f)) === hash,
        )
      );
    } catch {
      return false;
    }
  }
  /** Whether a version is in place already and starts with the app. */
  ready(v: string) {
    return this.state.active === v && this.intact(v);
  }
  /** Whether a version was tried on this PC and did not start. */
  refused(v: string) {
    return this.state.bad.includes(v);
  }
  /**
   * Copies a newer published version into place and returns its number. When a
   * person asked, one that did not start gets another chance.
   */
  pull(running: string, asked = false) {
    const folder = this.channel?.folder;
    if (!folder) return;
    const latest = join(folder, "latest.json");
    if (!existsSync(latest)) {
      if (asked) throw Error("No versions in " + folder);
      return;
    }
    const r = parse(readFileSync(latest, "utf8")),
      v = r.version;
    if (!newer(v, running) || r.shell !== this.shell) return;
    if (this.refused(v) && !asked) return;
    if (!this.ready(v)) this.install(r, (f) => read(join(folder, v, f)));
    return v;
  }
  /**
   * Puts a version beside the others, for the next start. `get` gives what is
   * in one of its files. Every file is checked where it lands, and nothing
   * counts before all of them are there.
   */
  install(r: Release, get: (file: string) => string | Uint8Array) {
    const part = join(this.dir, r.version + ".part");
    rmSync(part, { recursive: true, force: true });
    try {
      for (const [f, hash] of Object.entries(r.files)) {
        const to = join(part, f);
        mkdirSync(dirname(to), { recursive: true });
        write(to, get(f));
        if (sha(to) !== hash) throw Error("Damaged update file " + f);
      }
      write(join(part, "release.json"), JSON.stringify(r));
      move(part, join(this.dir, r.version));
    } catch (e) {
      rmSync(part, { recursive: true, force: true });
      throw e;
    }
    // New files have to prove themselves, also under a number that was good.
    const s = this.without(r.version);
    this.state = {
      ...s,
      active: r.version,
      tries: 0,
      bad: s.bad.filter((v) => v !== r.version),
    };
  }
  /** Chooses the code to start. Undefined means the installed version. */
  pick(): { version: string; dir: string } | undefined {
    const s = this.state,
      v = s.active;
    if (!v || !this.shell || !newer(v, this.bundled)) return;
    const r = this.release(v),
      trial = v !== s.good;
    // Every copy on this PC shares this folder. A version for other engines
    // belongs to another copy and may be fine there.
    if (r && r.shell !== this.shell) return;
    if (trial && s.tries >= 2) this.reject(v);
    else if (!this.intact(v, r)) this.drop(v);
    else {
      if (trial) this.state = { ...s, tries: s.tries + 1 };
      return { version: v, dir: join(this.dir, v) };
    }
    return this.pick();
  }
  /** An update that has never finished starting is still on trial. */
  onTrial(v: string) {
    return newer(v, this.bundled) && this.state.good !== v;
  }
  /** The state without `v` among the good ones. The one before moves up. */
  private without(v: string): State {
    const s = this.state,
      [good, before] = [s.good, s.before].filter((x) => x !== v);
    return { ...s, good, before };
  }
  /** Goes back from a damaged version, which may be brought in again. */
  private drop(v: string, bad = this.state.bad) {
    const s = this.without(v);
    this.state = { ...s, active: s.good, announced: s.good, tries: 0, bad };
  }
  /** Goes back from a version that did not start, and remembers that. */
  reject(v: string) {
    this.drop(v, [...this.state.bad, v]);
  }
  /** Marks a version as working. Returns its notes the first time. */
  confirm(v: string) {
    const s = this.state;
    if (!newer(v, this.bundled)) return;
    if (s.good === v && s.announced === v) return;
    const before = s.good === v ? s.before : s.good;
    this.state = { ...s, good: v, before, tries: 0, announced: v };
    // Keep the version before this one in case it is needed again.
    for (const old of readdirSync(this.dir))
      if (/^\d+\.\d+\.\d+/.test(old) && ![v, before, s.active].includes(old))
        try {
          rmSync(join(this.dir, old), { recursive: true, force: true });
        } catch {
          // In use. It goes after a later update.
        }
    if (s.announced !== v) return this.release(v)?.notes;
  }
}
