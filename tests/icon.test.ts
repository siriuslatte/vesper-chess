import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error A build script, written as plain JavaScript.
import { logoOf, sizes, windowsIcon } from "../scripts/generate-icon.mjs";

test("the Windows icon holds the logo in every size", () => {
  const ico: Buffer = windowsIcon(logoOf());
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2)], [0, 1]);
  assert.equal(ico.readUInt16LE(4), 7);
  assert.deepEqual(sizes, [16, 24, 32, 48, 64, 128, 256]);
  let end = 6 + 16 * sizes.length;
  for (const [i, size] of (sizes as number[]).entries()) {
    const entry = 6 + 16 * i,
      length = ico.readUInt32LE(entry + 8),
      at = ico.readUInt32LE(entry + 12),
      picture = ico.subarray(at, at + length);
    assert.equal(ico[entry] || 256, size);
    assert.equal(ico.readUInt16LE(entry + 6), 32);
    // The pictures follow each other without a gap.
    assert.equal(at, end);
    end += length;
    if (size === 256) {
      assert.equal(picture.subarray(1, 4).toString(), "PNG");
      continue;
    }
    // A bitmap: its header, the pixels, and a mask of whole 32-bit rows.
    assert.equal(picture.readUInt32LE(0), 40);
    assert.equal(picture.readInt32LE(4), size);
    assert.equal(picture.readInt32LE(8), size * 2);
    assert.equal(
      length,
      40 + size * size * 4 + Math.ceil(size / 32) * 4 * size,
    );
    const pixel = (x: number, y: number) => {
      const p = 40 + ((size - 1 - y) * size + x) * 4;
      return [picture[p + 2], picture[p + 1], picture[p], picture[p + 3]];
    };
    // The corner is clear, and the badge has its own green, not a darkened one.
    assert.equal(pixel(0, 0)[3], 0);
    // The left edge at half height is badge, beside the rook.
    assert.deepEqual(
      pixel(Math.floor((size * 3) / 64), size >> 1),
      [0x21, 0x33, 0x2b, 255],
    );
  }
  assert.equal(end, ico.length);
});
