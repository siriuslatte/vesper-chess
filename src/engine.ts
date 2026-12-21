import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, statSync, mkdirSync } from "node:fs";
import { readFile, writeFile, rename } from "node:fs/promises";
import { join, dirname, basename } from "node:path";
import { cpus, constants, setPriority } from "node:os";
import { legal, replay, terminal, INITIAL_FEN, sans } from "./game";
import type {
  Query,
  Line,
  Paths,
  Config,
  Info,
  Search,
  Engine,
} from "./shared";
// The shipped binary exposes ClearTree as a pro UCI option. Do not pass
// Lc0-specific switches to an arbitrary user-selected executable.
const shippedLc0 =
  "e32164ceb85ab128e6fe5e02d34cf17608d638335ae7d519f82a58c372e9666b";
const cudaOptions = {
  Threads: 1,
  TaskWorkers: 0,
  MinibatchSize: 64,
  CacheHistoryLength: 7,
};
const digest = (x: unknown) =>
  createHash("sha256").update(JSON.stringify(x)).digest("hex");
const hashes = new Map<string, string>();
async function fingerprint(file: string) {
  if (!file) return "";
  const st = statSync(file),
    key = [file, st.mtimeMs, st.size].join("/");
  if (st.isDirectory()) return key;
  if (!hashes.has(key)) {
    const h = createHash("sha256");
    for await (const b of createReadStream(file)) h.update(b);
    hashes.set(key, h.digest("hex"));
  }
  return hashes.get(key);
}
export const pathsAt = (base: string): Paths => ({
  sf: join(base, "sf", "stockfish", "stockfish-windows-x86-64-universal.exe"),
  lc: join(base, "lc", "lc0.exe"),
  net: join(base, "lc", "791556.pb.gz"),
  tb: "",
  nn: "",
});
export function parseInfo(line: string): Line | undefined {
  const score = /\bscore (cp|mate) (-?\d+)/.exec(line),
    pv = /\bpv (.+)/.exec(line);
  if (!score || !pv || /\b(lowerbound|upperbound)\b/.test(line)) return;
  const raw = line
    .match(/\bwdl (\d+) (\d+) (\d+)/)
    ?.slice(1)
    .map(Number);
  const wdl =
    raw && Math.abs(raw.reduce((a, b) => a + b) - 1000) <= 1 ? raw : undefined;
  return {
    pv: pv[1].trim().split(/\s+/).slice(0, 40),
    [score[1]]: Number(score[2]),
    wdl,
    depth: Number(line.match(/\bdepth (\d+)/)?.[1] || 0),
    nodes: Number(line.match(/\bnodes (\d+)/)?.[1] || 0),
    tb: Number(line.match(/\btbhits (\d+)/)?.[1] || 0),
  };
}
export class Uci {
  proc: ChildProcessWithoutNullStreams;
  info: Info;
  log = "";
  closed = false;
  private receive?: (line: string) => void;
  private reject?: (e: Error) => void;
  options = new Map<string, string>();
  constructor(
    public key: string,
    exe: string,
    public gpu: boolean,
    private tuned: boolean,
  ) {
    this.proc = spawn(exe, tuned ? ["--show-hidden"] : [], {
      shell: false,
      cwd: dirname(exe),
      windowsHide: true,
    });
    this.info = {
      name: basename(exe),
      device: gpu ? "" : cpus()[0].model.trim(),
      backend: gpu ? "" : "CPU",
      network: "Engine default",
      id: key,
    };
    this.proc.stderr.on("data", (b) => {
      this.log = (this.log + b).slice(-3000);
      this.info.device =
        this.log.match(/^GPU: (.+)/m)?.[1]?.trim() || this.info.device;
    });
    createInterface({ input: this.proc.stdout }).on("line", (line) =>
      this.receive?.(line),
    );
    this.proc.on("error", (e) => this.close(e.message));
    this.proc.stdin.on("error", (e) => this.close(e.message));
    this.proc.on("exit", (code) =>
      this.close("Engine exited (" + code + "). " + this.log.slice(-350)),
    );
  }
  close(reason = "Engine stopped") {
    this.closed = true;
    this.reject?.(new Error(reason));
    this.proc.kill();
  }
  wait(command: string, done: (s: string) => boolean, ms = 30000) {
    return new Promise<void>((resolve, reject) => {
      if (this.closed) return reject(Error("Engine disconnected. Try again."));
      const t = setTimeout(
        () =>
          this.close(
            "Engine timeout. Check the executable, network and driver. " +
              this.log.slice(-200),
          ),
        ms,
      );
      const finish = (error?: Error) => {
        clearTimeout(t);
        this.receive = undefined;
        this.reject = undefined;
        error ? reject(error) : resolve();
      };
      this.reject = finish;
      this.receive = (s) => {
        if (done(s)) finish();
      };
      this.proc.stdin.write(command + "\n");
    });
  }
  async init(c: Config, paths: Paths) {
    await this.wait("uci", (s) => {
      if (s.startsWith("id name ")) this.info.name = s.slice(8);
      const opt = s.match(/^option name (.+?) type (.+)/);
      if (opt) this.options.set(opt[1], opt[2]);
      return s === "uciok";
    });
    const values: Record<string, string | number> = {
      // Threads inside one search race each other and change its result.
      // Parallel work comes from running separate searches side by side.
      Threads: 1,
      UCI_ShowWDL: "true",
    };
    if (paths.tb) values.SyzygyPath = paths.tb;
    if (this.gpu) {
      if (!this.options.get("Backend")?.split(" var ").includes(c.backend))
        throw Error(
          "GPU backend " +
            c.backend +
            " unavailable. Select a compatible Lc0 build or use Stockfish.",
        );
      Object.assign(values, {
        Backend: c.backend,
        WeightsFile: paths.net,
        NNCacheSize: 150000,
        ...(this.tuned ? cudaOptions : {}),
      });
      this.info.backend = c.backend;
      this.info.network = basename(paths.net);
    } else {
      values.Hash = c.hash;
      if (paths.nn) values.EvalFile = paths.nn;
      this.info.network = paths.nn
        ? basename(paths.nn)
        : this.options.get("EvalFile")?.split("default ")[1] ||
          "Engine default";
    }
    const cmds = Object.entries(values)
      .filter(([k]) => this.options.has(k))
      .map(([k, v]) => "setoption name " + k + " value " + v);
    await this.wait(
      [...cmds, "ucinewgame", "isready"].join("\n"),
      (s) => s === "readyok",
    );
    if (this.gpu) {
      await this.go({
        root: { fen: INITIAL_FEN, moves: [] },
        engine: "lc",
        pv: 1,
        budget: 256,
      });
      if (!this.info.device)
        throw Error(
          "GPU identification failed. Check CUDA drivers or choose Stockfish. " +
            this.log.slice(-200),
        );
    }
  }
  async go(q: Query, p = replay(q.root).p, retry = true): Promise<Line[]> {
    const { root, only, budget } = q;
    const count = only || !this.options.has("MultiPV") ? 1 : q.pv;
    const group = new Map<number, Line[]>();
    let best = "";
    const cmds = [
      // A fresh tree keeps visits for a previous root from satisfying a
      // constrained search. Keep NN evaluations with all seven history plies.
      // Stockfish also starts clean, so a score never depends on which
      // positions the same worker happened to search before.
      this.tuned && this.options.has("ClearTree")
        ? "setoption name ClearTree"
        : "ucinewgame",
      ...(this.options.has("MultiPV")
        ? ["setoption name MultiPV value " + count]
        : []),
      "position fen " +
        root.fen +
        (root.moves.length ? " moves " + root.moves.join(" ") : ""),
      "go nodes " + budget + (only ? " searchmoves " + only : ""),
    ];
    await this.wait(
      cmds.join("\n"),
      (s) => {
        if (s.startsWith("bestmove ")) {
          best = s.split(" ")[1];
          return true;
        }
        if (!s.startsWith("info ") || !s.includes(" score ")) return false;
        const row = parseInfo(s);
        if (row) {
          const k = this.gpu ? row.nodes : row.depth;
          const lines = group.get(k) || [];
          lines[Number(s.match(/\bmultipv (\d+)/)?.[1] || 1) - 1] = row;
          group.set(k, lines);
        }
        return false;
      },
      30000 + budget / (this.gpu ? 1 : 50),
    );
    const needed = Math.min(count, legal(p).length);
    // Validate the final complete iteration first. Usually there is no need
    // to replay dozens of discarded intermediate PVs.
    let rows: Line[] | undefined;
    for (const batch of [...group.values()].reverse()) {
      if (batch[0]?.pv[0] !== best) continue;
      const valid = batch.filter(
        (x) => x && sans(p, x.pv).length === x.pv.length,
      );
      if (valid[0]?.pv[0] !== best) continue;
      rows ??= valid;
      if (valid.length >= needed) {
        rows = valid;
        break;
      }
    }
    if (!rows?.length && retry) {
      // A worker can change its final choice on an incomplete iteration.
      // Repeat the full root budget once before falling back to older exact PVs.
      return this.go(q, p, false);
    }
    if (!rows?.length && !only) {
      for (const batch of [...group.values()].reverse()) {
        const exact = batch.filter(
          (x) => x && sans(p, x.pv).length === x.pv.length,
        );
        if (exact.length >= needed) {
          rows = exact.map((x) => ({ ...x, unstable: true }));
          break;
        }
      }
    }
    if (!rows?.length || (only && rows[0].pv[0] !== only))
      throw Error(
        "No exact legal score for " +
          (only || best) +
          ". Check UCI searchmoves support.",
      );
    return rows.slice(0, count);
  }
}
/**
 * How many searches run side by side: as many as were asked for, but never
 * more than the PC has processors. A small PC gets fewer, not a refusal.
 */
export const parallel = (asked: number, processors = cpus().length) =>
  Math.max(1, Math.min(asked, processors));
type Job = (slot: number) => Promise<void>;
class SearchQueue {
  private queues = [[] as Job[], [] as Job[]];
  private busy = new Set<number>();
  add(interactive: boolean, width: number, job: Job) {
    this.queues[interactive ? 0 : 1].push(job);
    for (let slot = 0; slot < width; slot++)
      if (!this.busy.has(slot)) {
        void this.pump(slot);
        break;
      }
  }
  private async pump(slot: number) {
    this.busy.add(slot);
    try {
      while (true) {
        const job = this.queues[0].shift() || this.queues[1].shift();
        if (!job) break;
        await job(slot);
      }
    } finally {
      this.busy.delete(slot);
    }
  }
}
export class Pool {
  private instances = new Map<string, Uci>();
  private lanes = { sf: new SearchQueue(), lc: new SearchQueue() };
  private stopped = false;
  constructor(
    public paths: Paths,
    public dir: string,
  ) {
    if (dir) mkdirSync(dir, { recursive: true });
  }
  close() {
    this.stopped = true;
    for (const u of this.instances.values()) u.close();
  }
  /**
   * A gentle search runs at low priority: it uses the processor when nothing
   * else wants it, so reviews in the background never slow down a game or
   * another program.
   */
  search(
    q: Query,
    c: Config,
    interactive = false,
    signal?: AbortSignal,
    gentle = false,
  ) {
    return new Promise<Search>((resolve, reject) => {
      const width = q.engine === "sf" ? parallel(c.threads) : 1;
      this.lanes[q.engine].add(interactive, width, async (slot) => {
        try {
          if (this.stopped || signal?.aborted) throw Error("Canceled");
          const { p, history } = replay(q.root);
          if (terminal(p, history) && (!q.continuation || p.isEnd()))
            throw Error("Position ended: " + terminal(p, history));
          if (q.only && !legal(p).includes(q.only))
            throw Error("Invalid constrained move");
          const gpu = q.engine === "lc",
            exe = this.paths[q.engine],
            net = gpu ? this.paths.net : this.paths.nn;
          if (!existsSync(exe))
            throw Error(
              "Missing " +
                (gpu ? "Lc0" : "Stockfish") +
                ". Select the executable in Settings or run setup.",
            );
          if ((gpu || net) && !existsSync(net))
            throw Error(
              "Network file missing. Select a compatible network in Settings.",
            );
          const build = await fingerprint(exe);
          const tuned = gpu && build === shippedLc0;
          const key = digest([
            exe,
            build,
            net,
            await fingerprint(net),
            await fingerprint(this.paths.tb),
            gpu ? c.backend : "CPU",
            gpu ? 150000 : 0,
            tuned ? cudaOptions : 1,
            c.hash,
            "uci-6",
          ]);
          if (this.stopped || signal?.aborted) throw Error("Canceled");
          const worker = q.engine + slot;
          let u = this.instances.get(worker);
          if (!u || u.key !== key || u.closed) {
            u?.close();
            u = new Uci(key, exe, gpu, tuned);
            this.instances.set(worker, u);
            try {
              await u.init(c, this.paths);
            } catch (e) {
              u.close();
              throw e;
            }
          }
          const file = join(
            this.dir,
            digest([
              "standard",
              key,
              q.root.fen,
              q.root.moves,
              q.pv,
              q.budget,
              q.only,
            ]) + ".json",
          );
          if (this.dir && existsSync(file)) {
            try {
              const lines = JSON.parse(await readFile(file, "utf8"));
              resolve({ lines, info: u.info, cached: true });
              return;
            } catch {}
          }
          if (signal?.aborted) throw Error("Canceled");
          try {
            if (u.proc.pid)
              setPriority(
                u.proc.pid,
                gentle
                  ? constants.priority.PRIORITY_BELOW_NORMAL
                  : constants.priority.PRIORITY_NORMAL,
              );
          } catch {}
          const abort = () => u.close("Canceled");
          signal?.addEventListener("abort", abort, { once: true });
          try {
            const lines = await u.go(q, p);
            if (this.dir) {
              const part = file + "." + slot + ".tmp";
              await writeFile(part, JSON.stringify(lines));
              await rename(part, file);
            }
            resolve({ lines, info: u.info, cached: false });
          } finally {
            signal?.removeEventListener("abort", abort);
          }
        } catch (e) {
          reject(e);
        }
      });
    });
  }
}
