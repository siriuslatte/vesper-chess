// The numbers behind a chart: round marks for both axes, dates where a mark
// belongs, a steady line through scattered games and the curve that draws it.
import { dayOf } from "./tactics";
export type Vertex = { at: number; value: number };
export type Tick = { at: number; text: string };
/** What the full height stands for. The tallest column ends a rank below it. */
export const below = (values: (number | undefined)[]) =>
  (7 * Math.max(...values.map((v) => v ?? 0))) / 6;
/** Round numbers that cover all values, about as many as asked for. */
export function marks(low: number, high: number, count: number): number[] {
  const span = Math.max(high - low, 1),
    size = 10 ** Math.floor(Math.log10(span / count)),
    // Quarters of a hundred are round, quarters of ten are not.
    step =
      size *
      [1, 2, ...(size < 10 ? [] : [2.5]), 5, 10].find(
        (k) => span / (size * k) <= count,
      )!;
  const first = Math.floor(low / step),
    last = Math.max(first + 1, Math.ceil(high / step));
  return Array.from({ length: last - first + 1 }, (_, i) =>
    Number(((first + i) * step).toFixed(6)),
  );
}
/**
 * The edges of the eight ranks of a board, from the bottom up, in round steps
 * that cover all values and stay within the bounds.
 */
export function ladder(
  low: number,
  high: number,
  [floor, roof]: [number, number],
  least: number,
): number[] {
  const middle = (low + high) / 2,
    // A little room above and below, as no point should sit on the edge.
    half = Math.max((high - low) * 0.53, least / 2, 1e-6),
    a = Math.max(floor, middle - half),
    b = Math.min(roof, middle + half),
    near = 1e-9;
  for (let size = 10 ** Math.floor(Math.log10((b - a) / 8)); ; size *= 10)
    // Quarters of a hundred are round, quarters of ten are not. Eight steps
    // up to a hundred are eighths, where every second one is round.
    for (const k of [
      1,
      ...(size === 10 && roof === 100 ? [1.25] : []),
      2,
      ...(size < 10 ? [] : [2.5]),
      5,
    ]) {
      const step = size * k,
        under = Math.floor(a / step + near),
        // What is left over is shared between top and bottom, if it can be.
        spare = Math.floor((under + 8 - b / step + near) / 2);
      for (const from of [under - Math.max(0, spare), under]) {
        const first = Math.max(
          Math.min(from, Math.floor(roof / step + near) - 8),
          Math.ceil(floor / step - near),
        );
        if (first <= a / step + near && first + 8 >= b / step - near)
          return Array.from({ length: 9 }, (_, i) =>
            Number(((first + i) * step).toFixed(6)),
          );
      }
    }
}
const month = (d: Date) => d.toLocaleDateString("en", { month: "short" });
/**
 * Dates to write under a chart, at most `count`. They sit on whole days, on
 * Mondays, or on the first of a month, and always in local time: a day is not
 * always 24 hours long.
 */
export function dates(from: number, to: number, count: number): Tick[] {
  const a = new Date(from),
    [y, m, d] = [a.getFullYear(), a.getMonth(), a.getDate()],
    monday = d - ((a.getDay() + 6) % 7);
  const run = (at: (i: number) => Date) => {
    const out: Date[] = [];
    for (let i = 0; out.length <= count; i++) {
      const next = at(i);
      if (next.getTime() > to) break;
      if (next.getTime() >= from) out.push(next);
    }
    return out;
  };
  const steps: [boolean, (i: number) => Date][] = [
    [false, (i) => new Date(y, m, d + i)],
    [false, (i) => new Date(y, m, d + 2 * i)],
    [false, (i) => new Date(y, m, monday + 7 * i)],
    [false, (i) => new Date(y, m, monday + 14 * i)],
    ...[1, 2, 3, 6, 12, 24, 60].map((k): [boolean, (i: number) => Date] => [
      true,
      // Counted from January, so a year always begins with a mark.
      (i) => new Date(k > 12 ? y - (y % (k / 12)) : y, k * i, 1),
    ]),
  ];
  for (const [months, at] of steps) {
    const list = run(at);
    if (list.length > count) continue;
    return list.map((x) => ({
      at: x.getTime(),
      text: !months
        ? month(x) + " " + x.getDate()
        : x.getMonth()
          ? month(x)
          : String(x.getFullYear()),
    }));
  }
  return [];
}
/**
 * What the games around each one say on average, the nearer ones most. Games
 * are neighbors by their order and not by their date, so a quiet month
 * neither bends the line nor breaks it. A day gives one point of the line.
 */
export function steady(list: Vertex[]): Vertex[] {
  const width = Math.max(2.5, Math.min(25, list.length / 10)),
    reach = Math.ceil(3 * width),
    days = new Map<string, Vertex[]>();
  list.forEach((p, i) => {
    let sum = 0,
      all = 0;
    for (
      let k = Math.max(0, i - reach);
      k <= Math.min(list.length - 1, i + reach);
      k++
    ) {
      const w = Math.exp(-(((k - i) / width) ** 2) / 2);
      sum += w * list[k].value;
      all += w;
    }
    const day = dayOf(p.at);
    days.set(day, [...(days.get(day) || []), { at: p.at, value: sum / all }]);
  });
  const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  return [...days.values()].map((d) => ({
    at: mean(d.map((p) => p.at)),
    value: mean(d.map((p) => p.value)),
  }));
}
/** An SVG path from point to point. */
export const straight = (points: [number, number][]) =>
  points.length < 2
    ? ""
    : "M" + points.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join("L");
/**
 * An SVG path through points from left to right. The curve never swings past
 * a point, so it shows no peak that no game has.
 */
export function curve(points: [number, number][]) {
  const p = points.filter(([x], i) => !i || x > points[i - 1][0]);
  if (p.length < 2) return "";
  const slope = p.slice(1).map(([x, y], i) => (y - p[i][1]) / (x - p[i][0]));
  const lean = p.map((_, i) => {
    const [a, b] = [slope[i - 1], slope[i]];
    if (a === undefined || b === undefined) return a ?? b;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  const at = (n: number) => n.toFixed(1);
  return p
    .map(([x, y], i) => {
      if (!i) return "M" + at(x) + " " + at(y);
      const [u, v] = p[i - 1],
        third = (x - u) / 3;
      return (
        "C" +
        [
          [u + third, v + lean[i - 1] * third],
          [x - third, y - lean[i] * third],
          [x, y],
        ]
          .map((c) => c.map(at).join(" "))
          .join(" ")
      );
    })
    .join("");
}
