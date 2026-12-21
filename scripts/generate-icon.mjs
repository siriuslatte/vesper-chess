// The Windows icon of the app, drawn from the logo in every size Windows asks
// for. The small sizes are plain bitmaps, which every version of Windows and
// every installer can read. The largest is a PNG, as Windows expects it.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { Resvg } from "@resvg/resvg-js";

export const sizes = [16, 24, 32, 48, 64, 128, 256];
/** One size as a bitmap inside an icon: bottom row first, then an empty mask. */
function bitmap(image) {
  const n = image.width,
    px = image.pixels,
    head = Buffer.alloc(40),
    body = Buffer.alloc(n * n * 4);
  head.writeUInt32LE(40, 0);
  head.writeInt32LE(n, 4);
  // The height counts the picture and the mask under it.
  head.writeInt32LE(n * 2, 8);
  head.writeUInt16LE(1, 12);
  head.writeUInt16LE(32, 14);
  head.writeUInt32LE(body.length, 20);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const from = (y * n + x) * 4,
        to = ((n - 1 - y) * n + x) * 4,
        a = px[from + 3];
      // The renderer multiplies colors by their alpha. An icon wants them plain.
      const plain = (c) => (a ? Math.min(255, Math.round((c * 255) / a)) : 0);
      body[to] = plain(px[from + 2]);
      body[to + 1] = plain(px[from + 1]);
      body[to + 2] = plain(px[from]);
      body[to + 3] = a;
    }
  // One mask bit a pixel, in rows of whole 32 bits. Alpha does that work, so
  // the mask stays empty.
  return Buffer.concat([head, body, Buffer.alloc(Math.ceil(n / 32) * 4 * n)]);
}
/** The icon file as bytes. */
export function windowsIcon(svg) {
  const images = sizes.map((size) => {
    const image = new Resvg(svg, {
      fitTo: { mode: "width", value: size },
    }).render();
    return size === 256 ? image.asPng() : bitmap(image);
  });
  // A header, then one entry for each size that says where its picture is.
  const directory = Buffer.alloc(6 + 16 * sizes.length);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(sizes.length, 4);
  let offset = directory.length;
  for (const [i, size] of sizes.entries()) {
    const entry = 6 + 16 * i;
    // A width of 0 stands for 256.
    directory[entry] = directory[entry + 1] = size === 256 ? 0 : size;
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(images[i].length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += images[i].length;
  }
  return Buffer.concat([directory, ...images]);
}
export function writeWindowsIcon(svg, outputPath = "dist/app.ico") {
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, windowsIcon(svg));
}
/** The drawing inside the logo module. */
export const logoOf = (path = "src/logo.ts") => {
  const svg = readFileSync(path, "utf8").match(/<svg[\s\S]+?<\/svg>/)?.[0];
  if (!svg) throw Error("Could not find the logo drawing in " + path);
  return svg;
};

// node scripts/generate-icon.mjs [logo module] [icon file]
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  writeWindowsIcon(logoOf(process.argv[2]), process.argv[3]);
