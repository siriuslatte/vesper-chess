import { createHash } from "node:crypto";
import {
  copyFileSync,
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
  announced?: string;
  tries: number;
  bad: string[];
};
export const sha = (file: string) =>
  createHash("sha256").update(readFileSync(file)).digest("hex");
export function newer(a: string, b: string) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
/** Windows can hold new files for a moment while it scans them. */
function move(from: string, to: string) {
  for (let i = 0; ; i++)
    try {
      rmSync(to, { recursive: true, force: true });
      renameSync(from, to);
      return;
    } catch (e) {
      if (i === 20) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
}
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
    try {
      return {
        tries: 0,
        bad: [],
        ...JSON.parse(readFileSync(join(this.dir, "state.json"), "utf8")),
      };
    } catch {
      return { tries: 0, bad: [] };
    }
  }
  private set state(s: State) {
    mkdirSync(this.dir, { recursive: true });
    const file = join(this.dir, "state.json");
    writeFileSync(file + ".tmp", JSON.stringify(s));
    move(file + ".tmp", file);
  }
  private release(version: string) {
    return parse(readFileSync(join(this.dir, version, "release.json"), "utf8"));
  }
  private intact(version: string) {
    try {
      const r = this.release(version);
      return (
        r.version === version &&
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
  /** Copies a newer published version into place and returns its number. */
  pull(running: string) {
    const folder = this.channel?.folder;
    if (!folder) return;
    const latest = join(folder, "latest.json");
    if (!existsSync(latest)) return;
    const r = parse(readFileSync(latest, "utf8")),
      v = r.version;
    if (!newer(v, running) || r.shell !== this.shell || this.refused(v)) return;
    if (!this.ready(v))
      this.install(r, (f, to) => copyFileSync(join(folder, v, f), to));
    return v;
  }
  /**
   * Puts a version beside the others, for the next start. `put` brings one of
   * its files to a place. Every file is checked where it lands, and nothing
   * counts before all of them are there.
   */
  install(r: Release, put: (file: string, to: string) => void) {
    const part = join(this.dir, r.version + ".part");
    rmSync(part, { recursive: true, force: true });
    try {
      for (const [f, hash] of Object.entries(r.files)) {
        const to = join(part, f);
        mkdirSync(dirname(to), { recursive: true });
        put(f, to);
        if (sha(to) !== hash) throw Error("Damaged update file " + f);
      }
      writeFileSync(join(part, "release.json"), JSON.stringify(r));
      move(part, join(this.dir, r.version));
    } catch (e) {
      rmSync(part, { recursive: true, force: true });
      throw e;
    }
    this.state = { ...this.state, active: r.version, tries: 0 };
  }
  /** Chooses the code to start. Undefined means the installed version. */
  pick(): { version: string; dir: string } | undefined {
    const s = this.state,
      v = s.active;
    if (!v || !newer(v, this.bundled)) return;
    const trial = v !== s.good;
    if (!this.intact(v) || (trial && s.tries >= 2)) {
      this.reject(v);
      return this.pick();
    }
    if (trial) this.state = { ...s, tries: s.tries + 1 };
    return { version: v, dir: join(this.dir, v) };
  }
  /** An update that has never finished starting is still on trial. */
  onTrial(v: string) {
    return newer(v, this.bundled) && this.state.good !== v;
  }
  reject(v: string) {
    const s = this.state;
    this.state = {
      ...s,
      bad: [...s.bad, v],
      tries: 0,
      active: s.good === v ? undefined : s.good,
      good: s.good === v ? undefined : s.good,
    };
  }
  /** Marks a version as working. Returns its notes the first time. */
  confirm(v: string) {
    const s = this.state;
    if (!newer(v, this.bundled)) return;
    if (s.good === v && s.announced === v) return;
    // Keep the version before this one in case it is needed again.
    for (const old of readdirSync(this.dir))
      if (/^\d+\.\d+\.\d+/.test(old) && ![v, s.good, s.active].includes(old))
        rmSync(join(this.dir, old), { recursive: true, force: true });
    this.state = { ...s, good: v, tries: 0, announced: v };
    return this.release(v).notes;
  }
}
