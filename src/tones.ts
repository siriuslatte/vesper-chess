// The sounds of the board, worked out sample by sample. There are no sound
// files: a piece set down on wood is a short breath of filtered noise and a few
// low resonances that die away at once, and a little chance in all of it makes
// every knock different.
export const sounds = [
  "move",
  "capture",
  "castle",
  "check",
  "promote",
  "end",
  "right",
  "wrong",
  "low",
] as const;
export type Sound = (typeof sounds)[number];
/** A resonance: its pitch, the seconds until it has died away, its share. */
type Mode = [hz: number, fade: number, level: number];
type Hit = {
  /** Seconds after the start. */
  at: number;
  level: number;
  modes: Mode[];
  /** Seconds of contact. The longer, the softer. */
  touch: number;
  /** The noise of the contact: how loud, how bright, how long. */
  air?: [level: number, hz: number, fade: number];
};
/** A piece with a felt base on a wooden board. */
const knock = (at: number, level: number, pitch = 1): Hit => ({
  at,
  level,
  touch: 0.0022,
  modes: [
    [182 * pitch, 0.1, 0.62],
    [316 * pitch, 0.085, 0.85],
    [508 * pitch, 0.075, 0.9],
    [845 * pitch, 0.058, 0.8],
    [1330 * pitch, 0.04, 0.52],
    [2140 * pitch, 0.024, 0.26],
  ],
  air: [0.75, 1700 * pitch, 0.03],
});
/** Wood against wood, harder and brighter: a piece taking another one. */
const clack = (at: number, level: number): Hit => ({
  at,
  level,
  touch: 0.0013,
  modes: [
    [410, 0.05, 0.55],
    [730, 0.055, 0.9],
    [1180, 0.045, 0.9],
    [1910, 0.032, 0.55],
    [2870, 0.02, 0.25],
  ],
  air: [0.8, 2300, 0.028],
});
/** A wooden bar struck with a soft mallet, which is what a marimba is. */
const bar = (at: number, level: number, hz: number, fade: number): Hit => ({
  at,
  level,
  touch: 0.0034,
  modes: [
    [hz, fade, 1],
    [hz * 3.93, fade * 0.3, 0.16],
    [hz * 9.1, fade * 0.09, 0.05],
  ],
  air: [0.1, Math.min(2200, hz * 3), 0.02],
});
const recipes: Record<Sound, { peak: number; hits: Hit[] }> = {
  move: { peak: 0.55, hits: [knock(0, 1)] },
  capture: { peak: 0.6, hits: [clack(0, 0.8), knock(0.05, 1, 0.9)] },
  castle: { peak: 0.52, hits: [knock(0, 1, 1.06), knock(0.105, 0.82, 0.92)] },
  check: { peak: 0.5, hits: [knock(0, 1, 1.05), bar(0.012, 0.6, 587, 0.32)] },
  promote: {
    peak: 0.42,
    hits: [
      knock(0, 1),
      bar(0.07, 0.56, 440, 0.3),
      bar(0.15, 0.58, 587, 0.32),
      bar(0.23, 0.54, 880, 0.38),
    ],
  },
  end: {
    peak: 0.27,
    hits: [
      bar(0, 0.85, 294, 0.8),
      bar(0.13, 0.8, 440, 0.8),
      bar(0.26, 0.9, 587, 1.05),
    ],
  },
  right: { peak: 0.21, hits: [bar(0, 0.8, 587, 0.26), bar(0.09, 1, 880, 0.4)] },
  wrong: {
    peak: 0.46,
    hits: [bar(0, 1, 233, 0.17), bar(0.11, 0.9, 196, 0.23)],
  },
  low: {
    peak: 0.5,
    hits: [
      { ...clack(0, 1), air: [0.2, 1400, 0.02] },
      { ...clack(0.15, 0.9), air: [0.2, 1400, 0.02] },
    ],
  },
};
/** Small numbers from a seed, the same ones every time. */
export function dice(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// A sound has died away once it is a thousandth of what it was.
const decay = (fade: number, rate: number) =>
  Math.exp(-Math.log(1000) / (fade * rate));
/** A narrow band of noise that fades, for the moment of contact. */
function breath(
  out: Float32Array,
  from: number,
  [level, hz, fade]: NonNullable<Hit["air"]>,
  touch: number,
  rate: number,
  random: () => number,
) {
  const w = (2 * Math.PI * hz) / rate,
    alpha = Math.sin(w) / (2 * 0.8),
    a0 = 1 + alpha,
    b = alpha / a0,
    a1 = (-2 * Math.cos(w)) / a0,
    a2 = (1 - alpha) / a0,
    d = decay(fade, rate),
    rise = Math.max(1, touch * rate);
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0,
    e = level * 2.2;
  for (let i = 0; i < fade * 1.4 * rate && from + i < out.length; i++) {
    const open = i < rise ? (1 - Math.cos((Math.PI * i) / rise)) / 2 : 1,
      x = (random() * 2 - 1) * e * open,
      y = b * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    e *= d;
    out[from + i] += y;
  }
}
/** A resonance starts at rest, so its first sample is silence. */
function ring(
  out: Float32Array,
  from: number,
  [hz, fade, level]: Mode,
  touch: number,
  rate: number,
) {
  const w = (2 * Math.PI * hz) / rate,
    d = decay(fade, rate),
    rise = Math.max(1, touch * rate),
    turn = 2 * d * Math.cos(w);
  let y = 0,
    before = (-level * Math.sin(w)) / d;
  for (let i = 0; i < fade * 1.4 * rate && from + i < out.length; i++) {
    out[from + i] +=
      i < rise ? (y * (1 - Math.cos((Math.PI * i) / rise))) / 2 : y;
    [y, before] = [turn * y - d * d * before, y];
  }
}
/** One sound at a sample rate. Every seed gives a slightly different one. */
export function tone(kind: Sound, seed = 1, rate = 48000) {
  const { peak, hits } = recipes[kind],
    random = dice(seed * 7919 + sounds.indexOf(kind)),
    near = (spread: number) => 1 + (random() * 2 - 1) * spread;
  const length = Math.max(
    ...hits.map(
      (h) => h.at + 1.25 * Math.max(...h.modes.map(([, fade]) => fade)),
    ),
  );
  const dry = new Float32Array(Math.ceil((length + 0.03) * rate));
  // Notes stay in tune with each other. Wood does not have to be.
  const tuned = hits.some((h) => h.modes.length === 3);
  for (const h of hits) {
    const from = Math.round(h.at * (tuned ? 1 : near(0.08)) * rate),
      pitch = near(h.modes.length === 3 ? 0.004 : 0.05),
      hard = h.level * near(0.07);
    for (const [hz, fade, level] of h.modes)
      ring(
        dry,
        from,
        [hz * pitch, fade * near(0.1), level * hard * near(0.16)],
        h.touch,
        rate,
      );
    if (h.air)
      breath(
        dry,
        from,
        [h.air[0] * hard, h.air[1] * near(0.12), h.air[2]],
        h.touch,
        rate,
        random,
      );
  }
  // The table and the walls close by, much softer than the sound itself.
  const out = Float32Array.from(dry);
  for (const [late, level] of [
    [0.0083, 0.13],
    [0.0147, 0.09],
    [0.0231, 0.06],
  ]) {
    const n = Math.round(late * rate);
    for (let i = n; i < out.length; i++) out[i] += dry[i - n] * level;
  }
  // Nothing above it all but air, and no trace of a direct current.
  const dull = 1 - Math.exp((-2 * Math.PI * 5200) / rate),
    still = Math.exp((-2 * Math.PI * 70) / rate);
  let soft = 0,
    was = 0,
    level = 0;
  for (let i = 0; i < out.length; i++) {
    soft += dull * (out[i] - soft);
    level = still * (level + soft - was);
    was = soft;
    out[i] = level;
  }
  // The last of it goes to exactly nothing, so the end makes no click.
  const tail = Math.round(0.02 * rate);
  for (let i = 0; i < tail; i++)
    out[out.length - 1 - i] *= (1 - Math.cos((Math.PI * i) / tail)) / 2;
  const top = out.reduce((m, x) => Math.max(m, Math.abs(x)), 0),
    scale = (peak * near(0.06)) / top;
  return out.map((x) => x * scale);
}
