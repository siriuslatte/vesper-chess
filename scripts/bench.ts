import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { cpus, totalmem, release } from "node:os";
import { execFileSync } from "node:child_process";
import { Pool, pathsAt } from "../src/engine";
import { parseGames, demo, type RecordGame } from "../src/game";
import { opening, review, model, type Row } from "../src/review";
import { defaults, presets, type Mode, type Config } from "../src/shared";
const samples = [
  demo,
  '[Event "Center study"]\n\n1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 Nbd7 7. Rc1 c6 8. Bd3 dxc4 9. Bxc4 Nd5 10. Bxe7 Qxe7 11. O-O Nxc3 12. Rxc3 e5 13. dxe5 Nxe5 14. Nxe5 Qxe5 15. f4 Qe7 16. f5 b5 *',
  '[Event "Pawn race"]\n[FEN "8/8/5k2/p6p/7P/2K5/P7/8 w - - 0 1"]\n\n1. Kc4 Kf5 2. Kb5 Kg4 3. Kxa5 Kxh4 4. Kb5 Kg3 5. a4 h4 6. a5 h3 7. a6 h2 8. a7 h1=Q 9. a8=Q *',
];
const book = Array.from("abcde", (k) =>
  readFileSync("assets/" + k + ".tsv", "utf8"),
).join("\n");
const games = samples.map((x) => parseGames(x)[0]);
const data: any = {
  model,
  hardware: {
    cpu: cpus()[0].model,
    logical: cpus().length,
    ramBytes: totalmem(),
    windows: release(),
  },
  cached: false,
  presets,
  settings: defaults,
  games: samples,
  runs: [],
};
try {
  data.hardware.gpu = execFileSync(
    "nvidia-smi.exe",
    ["--query-gpu=name,driver_version,memory.total", "--format=csv,noheader"],
    { windowsHide: true, encoding: "utf8" },
  ).trim();
} catch {}
let reference: Row[] = [];
const rowsIn = (g: RecordGame) => [...g.moves.mainline()].length;
async function run(mode: Mode, preset: Config["preset"], baseline = false) {
  const cfg = { ...defaults, mode, preset };
  const pool = new Pool(pathsAt(resolve("engines")), "");
  try {
    let first = 0,
      refined = 0;
    const result: Row[] = [],
      quick: Row[] = [];
    for (const game of games) {
      const n = opening(game, book).count;
      const start = performance.now();
      const rows = await review(
        game,
        n,
        cfg,
        (q) => pool.search(baseline ? { ...q, budget: 500000 } : q, cfg),
        (r, stage) => {
          if (stage !== "First look") return;
          quick.push(r);
          if (r.i === rowsIn(game) - 1) first += performance.now() - start;
        },
        (engine, id, work) => pool.chain(engine, id, work, cfg),
      );
      refined += performance.now() - start;
      result.push(...rows);
    }
    if (baseline) reference = result;
    function stability(a: Row[]) {
      const percent = (count: number) =>
        Number(((100 * count) / a.length).toFixed(1));
      return {
        labels: percent(
          a.filter((r, i) => r.label === reference[i].label).length,
        ),
        top: percent(
          a.filter((r, i) => r.best.pv[0] === reference[i].best.pv[0]).length,
        ),
      };
    }
    const row = {
      mode,
      preset: baseline ? "500k baseline" : preset,
      plies: result.length,
      firstMs: Math.round(first),
      totalMs: Math.round(refined),
      initial: stability(quick),
      final: stability(result),
      uncertain: result.filter((r) => r.uncertain).length,
      verified: result.filter((r) => r.verification).length,
      disagreements: result.filter(
        (r) => r.verification && r.label !== r.verification.label,
      ).length,
    };
    console.log(row);
    data.runs.push({
      ...row,
      info: result[0].info,
      trace: result.map((r) => [r.label, r.best.pv[0], r.verification?.label]),
    });
  } finally {
    pool.close();
  }
}
await run("sf", "Deep", true);
for (const mode of ["sf", "lc", "hybrid"] as const)
  for (const preset of ["Quick", "Balanced"] as const) {
    try {
      await run(mode, preset);
    } catch (e) {
      console.error(mode, String(e));
      data.runs.push({ mode, error: String(e) });
      break;
    }
  }
writeFileSync("docs/benchmark.json", JSON.stringify(data, null, 2));
