type Point = [number, number];
/** How an arrow looks, in squares. */
export type Shape = {
  /** Half the width of the tail where it starts and where it meets the head. */
  thin: number;
  thick: number;
  /** Half the width and the length of the head. */
  wing: number;
  head: number;
  /** How far the back of the head is swept in. */
  sweep: number;
  /** From the middle of the first square, and before that of the last. */
  start: number;
  tip: number;
  /** The radius of a knight's turn. */
  turn: number;
};
export const shape: Shape = {
  thin: 0.055,
  thick: 0.113,
  wing: 0.245,
  head: 0.4,
  sweep: 0.085,
  start: 0.24,
  tip: 0.03,
  turn: 0.62,
};
const far = (p: Point, q: Point) => Math.hypot(q[0] - p[0], q[1] - p[1]);
const unit = (p: Point, q: Point): Point => {
  const d = far(p, q) || 1;
  return [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
};
/**
 * Outline of a board arrow, in squares. It starts thin and grows towards its
 * head. A knight's arrow goes the long leg first and then the short one, the
 * way the piece is taught to move, and flows around the corner.
 */
export function arrow([x, y]: Point, [u, v]: Point, k: Shape = shape) {
  const a = Math.abs(u - x),
    b = Math.abs(v - y),
    knight = (a === 1 && b === 2) || (a === 2 && b === 1),
    corner: Point = b > a ? [x, v] : [u, y],
    first = unit([x, y], knight ? corner : [u, v]),
    last = unit(knight ? corner : [x, y], [u, v]);
  const on = (p: Point, d: Point, n: number): Point => [
    p[0] + d[0] * n,
    p[1] + d[1] * n,
  ];
  const from = on([x, y], first, k.start),
    tip = on([u, v], last, -k.tip),
    neck = on(tip, last, -(k.head - k.sweep)),
    back = on(tip, last, -k.head);
  // The middle of the tail, point by point.
  const spine: Point[] = [from];
  if (knight) {
    const into = on(corner, first, -k.turn),
      out = on(corner, last, Math.min(k.turn, far(corner, neck) - 0.02));
    for (let i = 0; i <= 12; i++) {
      const t = i / 12,
        w = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      spine.push([
        w[0] * into[0] + w[1] * corner[0] + w[2] * out[0],
        w[0] * into[1] + w[1] * corner[1] + w[2] * out[1],
      ]);
    }
  }
  spine.push(neck);
  const lengths = spine.map((p, i) => (i ? far(spine[i - 1], p) : 0)),
    whole = lengths.reduce((s, n) => s + n, 0);
  let gone = 0;
  const edge = (s: number) => {
    gone = 0;
    return spine.map((p, i): Point => {
      gone += lengths[i];
      const d = unit(
          spine[Math.max(0, i - 1)],
          spine[Math.min(spine.length - 1, i + 1)],
        ),
        half = (k.thin + ((k.thick - k.thin) * gone) / whole) * s;
      return [p[0] - d[1] * half, p[1] + d[0] * half];
    });
  };
  const wing = (s: number): Point => [
    back[0] - last[1] * k.wing * s,
    back[1] + last[0] * k.wing * s,
  ];
  const f = (p: Point) => p.map((n) => +n.toFixed(3)).join(" "),
    [left, right] = [edge(1), edge(-1).reverse()];
  /** A corner of the head, taken round. */
  const round = (p: Point, q: Point, n: Point, by: number) =>
    "L" +
    f(on(q, unit(q, p), by)) +
    "Q" +
    f(q) +
    " " +
    f(on(q, unit(q, n), by));
  const [a1, a2] = [wing(1), wing(-1)];
  return (
    "M" +
    left.map(f).join("L") +
    round(left.at(-1)!, a1, tip, 0.05) +
    round(a1, tip, a2, 0.045) +
    round(tip, a2, right[0], 0.05) +
    "L" +
    right.map(f).join("L") +
    "A" +
    [k.thin, k.thin].join(" ") +
    " 0 0 1 " +
    f(left[0]) +
    "Z"
  );
}
