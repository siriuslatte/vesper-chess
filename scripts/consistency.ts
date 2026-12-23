// Reviews the same games several times from scratch and counts every move
// whose label, score or best move is not the same in each run.
// tsx scripts/consistency.ts [repeats] [mode,mode] [preset] [threads] [hash]
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Row } from "../src/review";
import type { Config, Mode } from "../src/shared";
const [
  repeats = "5",
  modes = "sf,lc,hybrid",
  preset = "Balanced",
  threads,
  hash,
] = process.argv.slice(2);
const source = process.env.VESPER_SRC || "src";
const use = (f: string) =>
  import(pathToFileURL(resolve(source, f + ".ts")).href);
const { Pool, pathsAt } = (await use(
  "engine",
)) as typeof import("../src/engine");
const { parseGames, demo } = (await use(
  "game",
)) as typeof import("../src/game");
const { review, opening, average } = (await use(
  "review",
)) as typeof import("../src/review");
const { defaults } = (await use("shared")) as typeof import("../src/shared");
const book = Array.from("abcde", (k) =>
  readFileSync("assets/" + k + ".tsv", "utf8"),
).join("\n");
export const games = [
  demo,
  '[Event "Center study"]\n\n1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 Nbd7 7. Rc1 c6 8. Bd3 dxc4 9. Bxc4 Nd5 10. Bxe7 Qxe7 11. O-O Nxc3 12. Rxc3 e5 13. dxe5 Nxe5 14. Nxe5 Qxe5 15. f4 Qe7 16. f5 b5 *',
  '[Event "Pawn race"]\n[FEN "8/8/5k2/p6p/7P/2K5/P7/8 w - - 0 1"]\n\n1. Kc4 Kf5 2. Kb5 Kg4 3. Kxa5 Kxh4 4. Kb5 Kg3 5. a4 h4 6. a5 h3 7. a6 h2 8. a7 h1=Q 9. a8=Q *',
  '[Event "Anderssen - Kieseritzky, 1851"]\n\n1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7# 1-0',
].map((x) => parseGames(x)[0]);
async function once(cfg: Config, budget?: number) {
  const pool = new Pool(pathsAt(resolve("engines")), "");
  const start = performance.now();
  try {
    const all: Row[][] = [];
    for (const g of games)
      all.push(
        await review(
          g,
          opening(g, book).count,
          cfg,
          (q) => pool.search(budget ? { ...q, budget } : q, cfg),
          () => {},
          budget
            ? undefined
            : (engine, id, work) => pool.chain(engine, id, work, cfg),
        ),
      );
    return { all, ms: Math.round(performance.now() - start) };
  } finally {
    pool.close();
  }
}
const reference = ".tmp/reference.json";
const base: Config = {
  ...defaults,
  threads: threads ? Number(threads) : defaults.threads,
  hash: hash ? Number(hash) : defaults.hash,
};
if (modes === "reference") {
  const { all, ms } = await once(
    { ...base, mode: "sf", preset: "Max" },
    Number(process.env.REF || 10000000),
  );
  writeFileSync(
    reference,
    JSON.stringify(all.flat().map((r) => [r.label, r.best.pv[0], r.loss])),
  );
  console.log("Reference saved", ms);
  process.exit();
}
let truth: [string, string, number][] = [];
try {
  truth = JSON.parse(readFileSync(reference, "utf8"));
} catch {}
for (const mode of modes.split(",") as Mode[]) {
  const cfg = { ...base, mode, preset: preset as Config["preset"] };
  const runs: Awaited<ReturnType<typeof once>>[] = [];
  for (let i = 0; i < Number(repeats); i++) runs.push(await once(cfg));
  const rows = runs.map((r) => r.all.flat());
  const differ = (pick: (r: Row) => unknown) =>
    rows[0].filter(
      (_, i) => new Set(rows.map((r) => JSON.stringify(pick(r[i])))).size > 1,
    ).length;
  const agree = (n: 0 | 1, pick: (r: Row) => string) =>
    truth.length
      ? rows.map((r) => r.filter((x, i) => pick(x) === truth[i][n]).length)
      : undefined;
  console.log({
    source,
    mode,
    preset,
    threads: cfg.threads,
    hash: cfg.hash,
    moves: rows[0].length,
    labelsChanged: differ((r) => [r.label, r.verification?.label]),
    bestChanged: differ((r) => r.best.pv[0]),
    scoresChanged: differ((r) => [r.best.cp, r.best.mate, r.loss]),
    accuracy: games.map((_, g) =>
      [true, false]
        .map((w) =>
          [
            ...new Set(
              runs.map((r) => average(r.all[g], (x) => x.white === w)),
            ),
          ].join("|"),
        )
        .join(" / "),
    ),
    labelsMatchReference: agree(0, (r) => r.label),
    bestMatchesReference: agree(1, (r) => r.best.pv[0]),
    // Moves whose expected-score loss is off by more than 5 points.
    largeErrors: truth.length
      ? rows.map(
          (r) =>
            r.filter((x, i) => Math.abs(x.loss - truth[i][2]) > 0.05).length,
        )
      : undefined,
    ms: runs.map((r) => r.ms),
  });
}
