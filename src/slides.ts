/** Pairs each newly occupied square with the square its piece most likely left. */
export function slides(before: Map<number, string>, now: Map<number, string>) {
  const gone = [...before].filter(([n, k]) => now.get(n) !== k),
    came = [...now].filter(([n, k]) => before.get(n) !== k);
  // More than a couple of changed pieces means a jump, not a move.
  if (came.length > 4) return [];
  return came.flatMap(([to, k]) => {
    const steps = (n: number) =>
      Math.abs((n % 8) - (to % 8)) + Math.abs((n >> 3) - (to >> 3));
    const from = gone
      .filter(([, piece]) => piece === k)
      .sort((a, b) => steps(a[0]) - steps(b[0]))[0];
    if (!from) return [];
    gone.splice(gone.indexOf(from), 1);
    return [{ from: from[0], to }];
  });
}
