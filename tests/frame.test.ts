import assert from "node:assert/strict";
import test from "node:test";
import { frameOf } from "../src/frame";
const sizes = [
  [1044, 681],
  [1366, 728],
  [1440, 900],
  [1920, 1032],
  [2560, 1392],
  [3440, 1392],
  [1080, 1872],
  [1600, 700],
  // Where the bar has just not enough room beside the board, and just enough.
  [1264, 681],
  [1280, 720],
  [1600, 860],
  [1500, 760],
  // Half of a very wide screen, a third of it, and an old square one.
  [1720, 1392],
  [1147, 1392],
  [1280, 984],
];
test("the board and the panel fill the page without a gap", () => {
  for (const [w, h] of sizes) {
    const f = frameOf(w, h),
      at = w + "x" + h;
    assert.ok(f.left >= 0 && f.top >= 0, at);
    assert.ok(f.left + f.width <= w && f.top + f.height <= h, at);
    // The bar stands over the panel, or over both.
    assert.equal(f.side + (f.across ? f.bar : 0), f.height, at);
    assert.ok(f.width - f.side >= 340, at + ": the panel is wide enough");
    assert.ok(f.bar <= f.height * 0.16, at + ": the bar stays a bar");
    assert.ok(f.bar >= f.side / 17, at + ": the bar is half a rank");
  }
});
test("letters can be read in the smallest window and do not grow forever", () => {
  for (const [w, h] of sizes) {
    const { letter } = frameOf(w, h);
    assert.ok(letter >= 13.4 && letter <= 25, w + "x" + h + ": " + letter);
  }
});
test("half of a very wide screen is filled to its edges", () => {
  for (const [w, h] of [
    [1720, 1392],
    [1720, 1440],
    [1280, 984],
  ]) {
    const f = frameOf(w, h);
    assert.deepEqual([f.left, f.top, f.width, f.height], [0, 0, w, h]);
  }
  // A narrow strip is not: the board could not be half as tall as that.
  assert.ok(frameOf(1147, 1392).top > 100);
});
test("a very wide screen keeps the page in the middle", () => {
  const f = frameOf(3440, 1392);
  assert.equal(f.across, false);
  assert.equal(f.side, 1392);
  assert.ok(Math.abs(f.left * 2 + f.width - 3440) <= 1);
});
