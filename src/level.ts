// The network behind the game rating. It reads a whole game, move by move and
// from both ends, and says how strong the players of such games usually are.
// Of a move it sees how good the position was, what the move gave away, how
// much choice there was and what kind of move it was. It never sees who played
// or how they are rated. scripts/train-level.py teaches it on public games and
// writes level.json.
import { castlingSide, type Chess } from "chessops/chess";
import type { NormalMove } from "chessops/types";
import { parseUci } from "chessops/util";
import { fenOf, position, type RecordGame } from "./game";
import saved from "./level.json";
/** A move as the side that played it sees it, see judged() in accuracy.ts. */
export type Seen = { before: number; after: number; ply: number };
/** How a game was played, as far as its record says. */
export type Terms = {
  fen: string;
  /** The time control as PGN writes it, such as 600+5. */
  control?: string;
  /** Seconds on the clock of the player who moved, after each move. */
  left?: (number | undefined)[];
  /** The ratings of White and Black, where the game states them. */
  ratings?: (number | undefined)[];
};
export const speeds = ["ultra", "bullet", "blitz", "rapid", "classical"];
const roles = ["pawn", "knight", "bishop", "rook", "queen", "king"] as const;
/** The kind of move: how much choice there was, and how plain a move it is. */
export type Kind = {
  /** Legal moves to choose from, counted no further than thirty. */
  answers: number;
  /** Pieces on the board. */
  pieces: number;
  /**
   * 1 out of a check, 2 a capture, 4 a recapture, 8 gives check, 16 a
   * promotion, 32 castling. Then the piece that moved and the piece it took.
   */
  flags: number;
};
/**
 * Plays a move and says what kind it was. The square of the capture before it
 * tells a recapture. The training data is made with this same function.
 */
export function kindOf(p: Chess, m: NormalMove, landed = -1): Kind {
  let answers = 0;
  for (const dests of p.allDests().values()) {
    answers += dests.size();
    if (answers >= 30) break;
  }
  const mover = p.board.get(m.from)!,
    castles = castlingSide(p, m) !== undefined,
    taken = castles ? undefined : p.board.get(m.to),
    pieces = p.board.occupied.size();
  let flags =
    (p.isCheck() ? 1 : 0) |
    (taken ? 2 : 0) |
    (taken && m.to === landed ? 4 : 0) |
    (m.promotion ? 16 : 0) |
    (castles ? 32 : 0) |
    (roles.indexOf(mover.role) << 6) |
    ((taken ? roles.indexOf(taken.role) + 1 : 0) << 9);
  p.play(m);
  if (p.isCheck()) flags |= 8;
  return { answers: Math.min(30, answers), pieces, flags };
}
/** The kind of every move of a game, or nothing if the moves do not fit. */
export function kindsOf(fen: string, moves: string[]) {
  const out: Kind[] = [];
  let landed = -1;
  try {
    const p = position(fen);
    for (const text of moves) {
      const m = parseUci(text) as NormalMove;
      if (!p.isLegal(m)) return;
      const kind = kindOf(p, m, landed);
      landed = kind.flags & 2 ? m.to : -1;
      out.push(kind);
    }
  } catch {
    return;
  }
  return out;
}
/**
 * Lichess ratings, each with the Chess.com rating of players whose games look
 * the same to the network. The two sites do not share a scale.
 */
const scales = [
  [600, 360],
  [800, 580],
  [1000, 800],
  [1200, 1030],
  [1400, 1260],
  [1600, 1500],
  [1800, 1760],
  [2000, 2030],
  [2200, 2320],
  [2400, 2630],
  [2600, 2900],
];
export function onChessCom(lichess: number) {
  const at = scales.findIndex(([x]) => x >= lichess),
    i = Math.max(1, at < 0 ? scales.length - 1 : at),
    [x, y] = scales[i - 1],
    [z, w] = scales[i];
  return Math.max(100, y + ((lichess - x) * (w - y)) / (z - x));
}
/** What the record of a game says about how it was played. */
export function termsOf(g: RecordGame): Terms {
  const left = [...g.moves.mainline()].map((d) => {
    const clock = d.comments?.join(" ").match(/\[%clk\s+([\d.:]+)\]/)?.[1];
    return clock?.split(":").reduce((s, x) => s * 60 + Number(x), 0);
  });
  const lichess = /lichess\.org/i.test(g.headers.get("Site") || ""),
    ratings = ["WhiteElo", "BlackElo"].map((name) => {
      const v = Number(g.headers.get(name));
      return v > 0 ? (lichess ? onChessCom(v) : v) : undefined;
    });
  return {
    fen: fenOf(g),
    control: g.headers.get("TimeControl"),
    left,
    ratings,
  };
}
/** The seconds a game starts with and gains a move, and Lichess's name for it. */
function paceOf(control?: string) {
  const [, base, extra = "0"] = /^(\d+)(?:\+(\d+))?$/.exec(control || "") || [];
  if (!base) return { speed: -1, extra: 0, whole: 0 };
  const whole = Number(base) + 40 * Number(extra);
  return {
    speed: [30, 180, 480, 1500, Infinity].findIndex((top) => whole < top),
    extra: Number(extra),
    whole,
  };
}
const { size, layers, inputs, plies } = saved;
/** Weights are stored as whole numbers of two bytes with one scale a piece. */
let weights: Record<string, Float32Array> | undefined;
function open() {
  if (weights) return weights;
  weights = {};
  for (const [name, scale, text] of saved.weights as [
    string,
    number,
    string,
  ][]) {
    const raw = atob(text),
      out = new Float32Array(raw.length / 2);
    for (let i = 0; i < out.length; i++) {
      const v = raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8);
      out[i] = (v > 32767 ? v - 65536 : v) * scale;
    }
    weights[name] = out;
  }
  return weights;
}
const CURVE = 0.0028;
const win = (x: number) =>
  Math.abs(x) > 20000 ? +(x > 0) : 1 / (1 + Math.exp(-CURVE * x));
const held = (x: number) => Math.max(-1500, Math.min(1500, x)) / 500;
/** What the network is told about a move. The order is that of the training. */
function facts(m: Seen, k: Kind, spent: number, left: number, whole: number) {
  const x = win(m.before),
    z = win(m.after),
    loss = Math.max(0, x - z),
    one = (n: number, of: number[]) => of.map((v) => +(v === n));
  return [
    x,
    z,
    loss,
    Math.sqrt(loss),
    held(m.before),
    held(m.after),
    +(m.before > 20000),
    +(m.before < -20000),
    +(m.after > 20000),
    +(m.after < -20000),
    +(m.after >= 29999),
    +(k.answers === 1),
    m.ply / 60,
    +(m.ply < 16),
    m.ply % 2,
    k.answers / 30,
    k.pieces / 32,
    ...[1, 2, 4, 8, 16, 32].map((bit) => +!!(k.flags & bit)),
    ...one((k.flags >> 6) & 7, [0, 1, 2, 3, 4, 5]),
    ...one((k.flags >> 9) & 7, [1, 2, 3, 4, 5]),
    // Time spent and time left, where the record has them.
    +(spent >= 0),
    ...(spent < 0
      ? [0, 0, 0]
      : [
          Math.log1p(spent) / 4,
          Math.min(4, (spent / whole) * 20),
          Math.max(0, Math.min(1.5, left / whole)),
        ]),
  ];
}
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
/** out = W · x + b, for one row of input at a time. */
function linear(
  w: Float32Array,
  b: Float32Array,
  x: Float32Array,
  at: number,
  width: number,
  out: Float32Array,
  to: number,
) {
  let r = 0;
  // Four rows at a time are several times faster than one. Each row still adds
  // up in the same order, so the result is the same to the last digit.
  for (; r + 4 <= b.length; r += 4) {
    let s0 = b[r],
      s1 = b[r + 1],
      s2 = b[r + 2],
      s3 = b[r + 3];
    const k0 = r * width,
      k1 = k0 + width,
      k2 = k1 + width,
      k3 = k2 + width;
    for (let c = 0; c < width; c++) {
      const v = x[at + c];
      s0 += w[k0 + c] * v;
      s1 += w[k1 + c] * v;
      s2 += w[k2 + c] * v;
      s3 += w[k3 + c] * v;
    }
    out[to + r] = s0;
    out[to + r + 1] = s1;
    out[to + r + 2] = s2;
    out[to + r + 3] = s3;
  }
  for (; r < b.length; r++) {
    let s = b[r];
    for (let c = 0, k = r * width; c < width; c++) s += w[k + c] * x[at + c];
    out[to + r] = s;
  }
}
/** A gated recurrent unit over n moves, first to last or last to first. */
function recur(name: string, x: Float32Array, width: number, n: number) {
  const w = open(),
    wx = w[name + ".x"],
    wh = w[name + ".h"],
    bx = w[name + ".bx"],
    bh = w[name + ".bh"],
    out = new Float32Array(n * size),
    now = new Float32Array(3 * size),
    then = new Float32Array(3 * size),
    state = new Float32Array(size),
    back = name[0] === "b";
  for (let k = 0; k < n; k++) {
    const t = back ? n - 1 - k : k;
    linear(wx, bx, x, t * width, width, now, 0);
    linear(wh, bh, state, 0, size, then, 0);
    for (let i = 0; i < size; i++) {
      const reset = sigmoid(now[i] + then[i]),
        keep = sigmoid(now[size + i] + then[size + i]),
        fresh = Math.tanh(now[2 * size + i] + reset * then[2 * size + i]);
      state[i] = (1 - keep) * fresh + keep * state[i];
    }
    out.set(state, t * size);
  }
  return out;
}
/**
 * How strong the side that moved first and the other one look in a game, on
 * the rating scale of the training games. It takes all moves of the game in
 * order, and their kinds.
 */
export function levels(
  game: Seen[],
  kinds: Kind[],
  { control, left = [] }: Omit<Terms, "fen"> = {},
): [number, number] {
  const w = open(),
    moves = game.slice(0, plies),
    n = moves.length,
    { speed, extra, whole } = paceOf(control);
  const seen = new Float32Array(n * inputs);
  moves.forEach((m, i) => {
    const now = left[i],
      then = left[i - 2],
      spent =
        whole && now !== undefined && then !== undefined
          ? Math.max(0, then + extra - now)
          : -1;
    seen.set(
      facts(m, kinds[i], spent, now || 0, Math.max(30, whole)),
      i * inputs,
    );
  });
  let x = new Float32Array(n * size),
    width = size;
  for (let i = 0; i < n; i++)
    linear(w["i.w"], w["i.b"], seen, i * inputs, inputs, x, i * size);
  for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0;
  for (let k = 0; k < layers; k++) {
    const ahead = recur("f" + k, x, width, n),
      behind = recur("b" + k, x, width, n);
    x = new Float32Array(2 * n * size);
    for (let i = 0; i < n; i++) {
      x.set(ahead.subarray(i * size, (i + 1) * size), 2 * i * size);
      x.set(behind.subarray(i * size, (i + 1) * size), (2 * i + 1) * size);
    }
    width = 2 * size;
  }
  // The mean over the moves of each side, then both sides together.
  const means = [0, 1].map((side) => {
    const sum = new Float32Array(width);
    let own = 0;
    for (let i = side; i < n; i += 2, own++)
      for (let c = 0; c < width; c++) sum[c] += x[i * width + c];
    return sum.map((v) => v / Math.max(1, own));
  });
  const about = [
    ...speeds.map((_, i) => +(i === speed)),
    game.length / 60,
    Math.log(game.length / 60),
  ];
  return [0, 1].map((side) => {
    const all = new Float32Array(2 * width + about.length);
    all.set(means[side]);
    all.set(means[1 - side], width);
    all.set(about, 2 * width);
    const hidden = new Float32Array(size),
      last = new Float32Array(1);
    linear(w["o0.w"], w["o0.b"], all, 0, all.length, hidden, 0);
    for (let i = 0; i < size; i++) if (hidden[i] < 0) hidden[i] = 0;
    linear(w["o1.w"], w["o1.b"], hidden, 0, size, last, 0);
    return 1640 + 400 * last[0];
  }) as [number, number];
}
