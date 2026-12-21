// Fits src/human.ts to real decisions. First run scores the positions with
// Stockfish and keeps the result, later runs only refit.
// tsx scripts/learn-players.ts [nodes]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Uci, parseInfo, pathsAt } from "../src/engine";
import { defaults } from "../src/shared";
import { legal, position } from "../src/game";
import { chance, features, names, scaleOf, type Scored } from "../src/human";
const nodes = Number(process.argv[2] || 60000);
type Item = {
  fen: string;
  move: string;
  last: string;
  elo: number;
  moves: Scored[];
};
const cache = ".tmp/lichess/scored.json";
async function score() {
  const todo = (
    JSON.parse(readFileSync(".tmp/lichess/positions.json", "utf8")) as {
      rows: Item[];
    }[]
  ).flatMap((b) => b.rows);
  const out: Item[] = [],
    paths = pathsAt(resolve("engines"));
  async function worker(id: number) {
    const u = new Uci("learn" + id, paths.sf, false, false);
    await u.init({ ...defaults, hash: 16 }, paths);
    await u.wait(
      "setoption name MultiPV value 100\nisready",
      (s) => s === "readyok",
    );
    for (let item = todo.pop(); item; item = todo.pop()) {
      const p = position(item.fen),
        all = legal(p);
      if (all.length < 3 || !all.includes(item.move)) continue;
      const at = new Map<number, Map<string, number>>();
      await u.wait(
        "ucinewgame\nposition fen " + item.fen + "\ngo nodes " + nodes,
        (s) => {
          if (s.startsWith("bestmove")) return true;
          const row = s.startsWith("info ") ? parseInfo(s) : undefined;
          if (row) {
            if (!at.has(row.depth)) at.set(row.depth, new Map());
            at.get(row.depth)!.set(
              row.pv[0],
              row.mate
                ? Math.sign(row.mate) *
                    (1500 - 10 * Math.min(40, Math.abs(row.mate)))
                : Math.max(-1200, Math.min(1200, row.cp!)),
            );
          }
          return false;
        },
      );
      const full = [...at]
        .filter(([, m]) => m.size >= all.length)
        .sort((a, b) => a[0] - b[0]);
      if (full.length < 3) continue;
      const pick = (d: number) =>
        (full.find(([k]) => k >= d) || full.at(-1)!)[1];
      const [glance, look, deep] = [pick(1), pick(3), full.at(-1)![1]];
      out.push({
        ...item,
        moves: all.map((m) => ({
          m,
          glance: glance.get(m)!,
          look: look.get(m)!,
          deep: deep.get(m)!,
        })),
      });
      if (out.length % 5000 === 0) console.log(out.length, "scored");
    }
    u.close();
  }
  await Promise.all(Array.from({ length: 11 }, (_, i) => worker(i)));
  writeFileSync(cache, JSON.stringify(out));
}
if (!existsSync(cache)) await score();
const data = JSON.parse(readFileSync(cache, "utf8")) as Item[];
let seed = 3;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const set = data.map((d) => ({
  elo: d.elo,
  x: scaleOf(d.elo),
  rows: features(position(d.fen), d.last, d.moves),
  pick: d.moves.findIndex((m) => m.m === d.move),
  loss: (() => {
    const top = Math.max(...d.moves.map((m) => chance(m.deep)));
    return d.moves.map((m) => top - chance(m.deep));
  })(),
  test: random() < 0.15,
}));
const K = names.length,
  N = 2 * K;
let w = Array(N).fill(0);
const prob = (w: number[], s: (typeof set)[number]) => {
  const u = s.rows.map((r) =>
    r.reduce((a, v, i) => a + v * (w[i] + w[K + i] * s.x), 0),
  );
  const top = Math.max(...u),
    e = u.map((v) => Math.exp(v - top)),
    sum = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / sum);
};
function solve(A: number[][], b: number[]) {
  const n = b.length,
    M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let k = i;
    for (let j = i + 1; j < n; j++)
      if (Math.abs(M[j][i]) > Math.abs(M[k][i])) k = j;
    [M[i], M[k]] = [M[k], M[i]];
    for (let j = i + 1; j < n; j++) {
      const f = M[j][i] / M[i][i];
      for (let c = i; c <= n; c++) M[j][c] -= f * M[i][c];
    }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--)
    x[i] =
      (M[i][n] -
        M[i].slice(i + 1, n).reduce((s, v, j) => s + v * x[i + 1 + j], 0)) /
      M[i][i];
  return x;
}
const train = set.filter((s) => !s.test),
  test = set.filter((s) => s.test);
for (let step = 0; step < 12; step++) {
  const g = w.map((v) => -0.5 * v),
    H = w.map((_, i) => w.map((_, j) => (i === j ? 0.5 : 0)));
  let like = 0;
  for (const s of train) {
    const q = prob(w, s);
    like += Math.log(q[s.pick]);
    const mean = Array(K).fill(0),
      cov = Array.from({ length: K }, () => Array(K).fill(0));
    for (const [m, r] of s.rows.entries())
      for (let i = 0; i < K; i++)
        if (r[i]) {
          mean[i] += q[m] * r[i];
          for (let j = 0; j <= i; j++)
            if (r[j]) cov[i][j] += q[m] * r[i] * r[j];
        }
    for (let i = 0; i < K; i++) {
      const d = s.rows[s.pick][i] - mean[i];
      g[i] += d;
      g[K + i] += d * s.x;
      for (let j = 0; j <= i; j++) {
        const c = cov[i][j] - mean[i] * mean[j];
        for (const [a, b] of i === j
          ? [[i, j]]
          : [
              [i, j],
              [j, i],
            ]) {
          H[a][b] += c;
          H[a][K + b] += c * s.x;
          H[K + a][b] += c * s.x;
          H[K + a][K + b] += c * s.x * s.x;
        }
      }
    }
  }
  const d = solve(H, g);
  // Shorten the step until the fit really improves.
  const goal = (v: number[]) =>
    train.reduce((a, s) => a + Math.log(prob(v, s)[s.pick]), 0) -
    0.25 * v.reduce((a, x) => a + x * x, 0);
  const now = goal(w);
  let size = 1,
    next = w;
  do {
    next = w.map((v, i) => v + size * d[i]);
    size /= 2;
  } while (goal(next) < now && size > 1e-4);
  w = next;
  console.log("step", step, (like / train.length).toFixed(4), size * 2);
}
for (const elo of [1050, 1200, 1350, 1500, 1650, 1800, 1950, 2100, 2250]) {
  const part = test.filter((s) => Math.abs(s.elo - elo) <= 80),
    n = part.length;
  const sum = (f: (s: (typeof set)[number], q: number[]) => number) =>
    part.reduce((a, s) => a + f(s, prob(w, s)), 0) / n;
  const E = (f: (l: number) => number) => [
    (100 * sum((s) => f(s.loss[s.pick]))).toFixed(1),
    (
      100 * sum((s, q) => q.reduce((a, v, i) => a + v * f(s.loss[i]), 0))
    ).toFixed(1),
  ];
  console.log(
    elo,
    n,
    "same move %",
    (100 * sum((s, q) => +(q.indexOf(Math.max(...q)) === s.pick))).toFixed(1),
    "| loss human/model",
    ...E((l) => l),
    "| >0.1",
    ...E((l) => +(l > 0.1)),
    "| >0.25",
    ...E((l) => +(l > 0.25)),
    "| best",
    ...E((l) => +(l < 0.0001)),
  );
}
const round = (a: number[]) => a.map((v) => +v.toFixed(3));
const model = { base: round(w.slice(0, K)), slope: round(w.slice(K)) };
console.table(
  names.map((n, i) => ({ n, base: model.base[i], slope: model.slope[i] })),
);
writeFileSync("assets/players.json", JSON.stringify(model));
process.exit();
