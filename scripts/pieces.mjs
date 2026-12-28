// Draws the look of the piece pictures into them while the app is built. A CSS
// filter costs the graphics card a pass for every piece in every frame, and a
// review shows up to two hundred of them.
//   wK.png?muted    softer colors, as saturate(0.7)
//   wK.png?raised   the same with the shadow of a piece on a board
import { readFile } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import { Resvg } from "@resvg/resvg-js";
const SIZE = 256,
  // The shadow is 2px down and 1px soft on a square of about this size.
  SQUARE = 80,
  px = SIZE / SQUARE;
const looks = {
  muted: "",
  raised: `<feDropShadow dx="0" dy="${2 * px}" stdDeviation="${px}" flood-color="#111810" flood-opacity="0.25"/>`,
};
export function draw(png, look) {
  if (!(look in looks)) throw Error("No such look: " + look);
  const href = "data:image/png;base64," + png.toString("base64");
  return new Resvg(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">
      <filter id="f" filterUnits="userSpaceOnUse" x="0" y="0" width="${SIZE}" height="${SIZE}" color-interpolation-filters="sRGB">
        <feColorMatrix type="saturate" values="0.7"/>${looks[look]}
      </filter>
      <image width="${SIZE}" height="${SIZE}" href="${href}" filter="url(#f)"/>
    </svg>`,
  )
    .render()
    .asPng();
}
export const pieces = {
  name: "pieces",
  setup(build) {
    // The look is part of the path: esbuild takes two imports with the same
    // path for one file. The path is written into the built app, so it starts
    // at the project and not at the drive.
    build.onResolve({ filter: /\.png\?\w+$/ }, (a) => ({
      path: relative(process.cwd(), resolve(dirname(a.importer), a.path))
        .split(sep)
        .join("/"),
      namespace: "pieces",
    }));
    build.onLoad({ filter: /.*/, namespace: "pieces" }, async (a) => {
      const [file, look] = a.path.split("?");
      return { contents: draw(await readFile(file), look), loader: "dataurl" };
    });
  },
};
