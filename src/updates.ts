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
/** Written next to the installed app when it is packaged. */
export type Channel = { folder: string; shell: string };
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
function parse(file: string): Release {
  const r = JSON.parse(readFileSync(file, "utf8")) as Release;
  if (
    !/^\d+\.\d+\.\d+$/.test(r.version) ||
    !r.files["dist/main.cjs"] ||
    !Object.keys(r.files).every(inside)
  )
    throw Error("Invalid release " + file);
  return r;
}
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
    return !!this.channel;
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
    return parse(join(this.dir, version, "release.json"));
  }
  private intact(version: string) {
    try {
      const r = this.release(version);
      return (
        r.version === version &&
        r.shell === this.channel?.shell &&
        Object.entries(r.files).every(
          ([f, hash]) => sha(join(this.dir, version, f)) === hash,
        )
      );
    } catch {
      return false;
    }
  }
  /** Copies a newer published version into place and returns its number. */
  pull(running: string) {
    if (!this.channel) return;
    const latest = join(this.channel.folder, "latest.json");
    if (!existsSync(latest)) return;
    const r = parse(latest),
      s = this.state,
      v = r.version;
    if (
      !newer(v, running) ||
      r.shell !== this.channel.shell ||
      s.bad.includes(v)
    )
      return;
    if (s.active === v && this.intact(v)) return v;
    const part = join(this.dir, v + ".part");
    rmSync(part, { recursive: true, force: true });
    for (const [f, hash] of Object.entries(r.files)) {
      const to = join(part, f);
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(join(this.channel.folder, v, f), to);
      if (sha(to) !== hash) throw Error("Damaged update file " + f);
    }
    writeFileSync(join(part, "release.json"), JSON.stringify(r));
    move(part, join(this.dir, v));
    this.state = { ...s, active: v, tries: 0 };
    return v;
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
