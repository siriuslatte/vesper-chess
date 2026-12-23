// The archive a release carries for the copies that update themselves: the
// app's own files in one .tar.gz, which any archive program can open.
// scripts/bundle.mjs writes it and src/releases.ts reads it. Node runs this
// file as it is for the script, so it only uses what Node itself has.
import { gunzip, gzipSync } from "node:zlib";
import { promisify } from "node:util";
/** What the two files of a release are called. */
export const MANIFEST = "Vesper-Chess-Update.json";
export const BUNDLE = "Vesper-Chess-Update.tar.gz";
const BLOCK = 512;
/** Large enough for years of growth, small enough for any PC to hold. */
export const UNPACKED = 200_000_000;
const padded = (n: number) => Math.ceil(n / BLOCK) * BLOCK;
/** Packs files into one archive. The same files always give the same bytes. */
export function pack(files: Map<string, Uint8Array>): Buffer {
  const out: Uint8Array[] = [];
  for (const [name, data] of files) {
    if (Buffer.byteLength(name) > 99) throw Error("Name too long " + name);
    const head = Buffer.alloc(BLOCK),
      field = (at: number, text: string) => head.write(text, at, "utf8");
    field(0, name);
    field(100, "0000644\0" + "0000000\0".repeat(2));
    field(124, data.length.toString(8).padStart(11, "0") + "\0");
    field(136, "00000000000\0");
    // A plain file.
    field(156, "0");
    field(257, "ustar\0" + "00");
    // The checksum counts its own place as eight spaces.
    field(148, " ".repeat(8));
    const sum = head.reduce((s, b) => s + b, 0);
    field(148, sum.toString(8).padStart(6, "0") + "\0 ");
    out.push(head, data, Buffer.alloc(padded(data.length) - data.length));
  }
  out.push(Buffer.alloc(2 * BLOCK));
  return gzipSync(Buffer.concat(out), { level: 9 });
}
/** Reads such an archive. Anything but plain files in it is refused. */
export async function unpack(
  zipped: Uint8Array,
  limit = UNPACKED,
): Promise<Map<string, Buffer>> {
  const tar = await promisify(gunzip)(zipped, { maxOutputLength: limit }),
    files = new Map<string, Buffer>(),
    text = (at: number, n: number) =>
      tar.toString("utf8", at, at + n).replace(/\0[\s\S]*$/, "");
  for (let at = 0; at + BLOCK <= tar.length;) {
    const name = text(at, 100);
    // The end is marked by an empty block.
    if (!name) return files;
    const size = parseInt(text(at + 124, 12), 8),
      from = at + BLOCK;
    if (
      text(at + 156, 1) !== "0" ||
      text(at + 345, 155) ||
      !Number.isInteger(size) ||
      size < 0 ||
      from + size > tar.length ||
      files.has(name)
    )
      throw Error("Damaged update archive");
    files.set(name, tar.subarray(from, from + size));
    at = from + padded(size);
  }
  throw Error("Damaged update archive");
}
