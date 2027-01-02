import type { Root } from "./game";
export type Engine = "sf" | "lc";
export type Mode = Engine | "hybrid";
export type Paths = {
  sf: string;
  lc: string;
  net: string;
  tb: string;
  nn: string;
};
export const presets = {
  Quick: { sf: [6000, 30000], lc: [128, 512] },
  Balanced: { sf: [18000, 90000], lc: [384, 1536] },
  Deep: { sf: [70000, 400000], lc: [1536, 8192] },
  // Max refines every move outside the opening book, not just the critical ones.
  Max: { sf: [100000, 2000000], lc: [1536, 8192] },
};
export const defaults = {
  // Parallel CPU searches. Each one uses a single thread and its own hash.
  threads: 8,
  hash: 64,
  backend: "cuda-fp16",
  pv: 3,
  preset: "Max" as keyof typeof presets,
  mode: "sf" as Mode,
  cuts: [0.02, 0.05, 0.1, 0.2],
  sensitivity: 1,
  rev: 2,
};
export type Config = typeof defaults;
/** Settings from before revision 2 described threads inside one search. */
export function upgradeConfig(
  saved: Partial<Config>,
  available: number,
): Config {
  const c = { ...defaults, ...saved, rev: defaults.rev };
  if (saved.rev !== defaults.rev) {
    c.threads = defaults.threads;
    c.hash = defaults.hash;
    if (c.preset === "Balanced") c.preset = defaults.preset;
  }
  c.threads = Math.min(c.threads, available);
  return c;
}
export type Line = {
  unstable?: boolean;
  pv: string[];
  cp?: number;
  mate?: number;
  wdl?: number[];
  depth: number;
  tb: number;
  nodes: number;
};
export type Info = {
  name: string;
  device: string;
  backend: string;
  network: string;
  id: string;
};
export type Query = {
  root: Root;
  engine: Engine;
  budget: number;
  pv: number;
  only?: string;
  continuation?: boolean;
};
export type Search = { lines: Line[]; info: Info; cached: boolean };
export type Ask = (query: Query) => Promise<Search>;
/**
 * The score once the first `n` moves of a line are on the board. Its mate
 * counts from the start of the line, so every move brings it closer.
 */
export function along(x: Line, n = 1): Line {
  if (!x.mate) return x;
  const left = Math.abs(x.mate) - Math.floor((n + (x.mate > 0 ? 1 : 0)) / 2);
  return { ...x, mate: Math.sign(x.mate) * Math.max(left, 1) };
}
export function display(x: Line, white: boolean) {
  const sign = white ? 1 : -1,
    n = (x.mate ?? x.cp ?? 0) * sign;
  return (
    (n > 0 ? "+" : n < 0 ? "−" : "") +
    (x.mate !== undefined ? "M" + Math.abs(n) : (Math.abs(n) / 100).toFixed(2))
  );
}
/**
 * How an opponent saw one of its own turns, in centipawns from its side: the
 * best move it found, and the move it chose. Its chat is built on this.
 */
export type Mood = { top: number; picked: number };
/** What went wrong, without the words of the program around it. */
export const reason = (e: unknown) => String(e).replace(/^.*Error: /s, "");
