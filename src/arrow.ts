type Point = [number, number];
/**
 * Outline of a board arrow, in squares. Knight moves turn a corner: the long
 * leg first, then the short one, the way the piece is taught to move.
 */
export function arrow([x, y]: Point, [u, v]: Point) {
  const dx = u - x,
    dy = v - y,
    [a, b] = [Math.abs(dx), Math.abs(dy)];
  const knight = (a === 1 && b === 2) || (a === 2 && b === 1);
  const corner: Point = b > a ? [x, v] : [u, y];
  const from = knight ? corner : ([x, y] as Point);
  const half = 0.075,
    wing = 0.21,
    head = 0.36,
    tip = 0.04,
    start = 0.3;
  const unit = (p: Point, q: Point): Point => {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
  };
  const last = unit(from, [u, v]),
    first = knight ? unit([x, y], corner) : last;
  const at = (p: Point, d: Point, along: number, side: number): Point => [
    p[0] + d[0] * along - d[1] * side,
    p[1] + d[1] * along + d[0] * side,
  ];
  const side = (s: number) => {
    // Where both legs meet, the outline passes through the mitered corner.
    const bend = knight
      ? ([
          corner[0] + (-first[1] - last[1]) * half * s,
          corner[1] + (first[0] + last[0]) * half * s,
        ] as Point)
      : undefined;
    return [
      at([x, y], first, start, half * s),
      ...(bend ? [bend] : []),
      at([u, v], last, -(tip + head), half * s),
      at([u, v], last, -(tip + head), wing * s),
    ];
  };
  const points = [...side(1), at([u, v], last, -tip, 0), ...side(-1).reverse()];
  return (
    "M" +
    points.map((p) => p.map((n) => +n.toFixed(3)).join(" ")).join("L") +
    "Z"
  );
}
