// Streams the lines of a Lichess monthly database file. Those files are
// split into independent zstd frames, each announced by a small size header.
import { openSync, readSync, closeSync, fstatSync } from "node:fs";
import { createZstdDecompress, zstdDecompressSync } from "node:zlib";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
export async function* lines(file: string) {
  const fd = openSync(file, "r"),
    size = fstatSync(fd).size,
    head = Buffer.alloc(12);
  readSync(fd, head, 0, 12, 0);
  if ((head.readUInt32LE(0) & 0xfffffff0) >>> 0 !== 0x184d2a50) {
    closeSync(fd);
    yield* createInterface({
      input: createReadStream(file).pipe(createZstdDecompress()),
    });
    return;
  }
  let at = 0,
    rest = Buffer.alloc(0);
  while (at < size) {
    readSync(fd, head, 0, 12, at);
    const frame = Buffer.alloc(head.readUInt32LE(8));
    readSync(fd, frame, 0, frame.length, at + 12);
    at += 12 + frame.length;
    // Split on bytes, so a character across two frames stays whole.
    const text = Buffer.concat([rest, zstdDecompressSync(frame)]),
      cut = text.lastIndexOf(10) + 1;
    rest = text.subarray(cut);
    yield* text.subarray(0, cut).toString("utf8").split("\n");
  }
  if (rest.length) yield rest.toString("utf8");
  closeSync(fd);
}
