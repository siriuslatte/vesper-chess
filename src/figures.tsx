// Pictures made of chess pieces: the opponents and the lessons. The pieces
// follow the Ivory set, drawn as shapes, so they stay sharp in any size.
import { useId } from "react";
type Shape = {
  body: string;
  /** A second part over the first one. */
  over?: string;
  shade: string;
  /** The foot: left, right, top and bottom. The pawn has its own. */
  foot?: [number, number, number, number];
};
const shapes: Record<string, Shape> = {
  // king
  K: {
    body: "M77,178C70,166,54,152,43,135C37,126,35.5,117,35.5,110C35.5,88,52,69.5,80,69.5C92,69.5,102,71,110.5,77.5C114,72,116.5,62,117.5,51H101V33.5H118V15.5H137V33.5H154V51H138C139,62,141.5,72,145,77.5C153,71,163,69.5,175,69.5C203,69.5,219.5,88,219.5,110C219.5,117,218,126,212,135C201,152,185,166,178,178ZM111,148V112C111,103,104,98.5,93,98.5C82,98.5,72,104,72,114C72,118,73.5,121.5,77,126L98,148ZM144,148H157L178,126C181.5,121.5,183,118,183,114C183,104,173,98.5,162,98.5C151,98.5,144,103,144,112Z",
    shade:
      "M211.9,86.2C216.9,93,219.5,101.2,219.5,110C219.5,117,218,126,212,135C204.3,146.9,194.2,157.3,186.4,166.6C200,148,216,124,211.9,86.2Z",
    foot: [60, 195, 177.5, 212.5],
  },
  // queen
  Q: {
    body: "M81,182L47,97L62,95L92.5,130L94,62H107.5L127,119L146.5,62H160.5L161.5,130L191,95L207,97L173.5,182ZM66,84A16,16,0,1,1,34,84A16,16,0,1,1,66,84M220,84A16,16,0,1,1,188,84A16,16,0,1,1,220,84M116,48.5A17.5,17.5,0,1,1,81,48.5A17.5,17.5,0,1,1,116,48.5M173.5,48.5A17.5,17.5,0,1,1,138.5,48.5A17.5,17.5,0,1,1,173.5,48.5",
    shade:
      "M199,102C190,134,168,158,138,180L174,181L206.7,98ZM216.3,73.8A16,16,0,0,1,199.9,99.5A18,18,0,0,0,216.3,73.8M169.1,36.9A17.5,17.5,0,0,1,151.9,65.5A20,20,0,0,0,169.1,36.9M111.4,36.7A17.5,17.5,0,0,1,93.9,65.4A20,20,0,0,0,111.4,36.7M62.3,73.8A16,16,0,0,1,45.9,99.5A18,18,0,0,0,62.3,73.8",
    foot: [61, 194, 184, 218.5],
  },
  // rook
  R: {
    body: "M80,178L89.5,96H168L177,178Z",
    over: "M74,78L69.5,47.5L88.5,42.5L91.5,59Q92.5,65,99,65H107.5Q114,65,114.5,59L116,40Q129.5,38.5,142,40L143.5,59Q144,65,150,65H158Q164.5,65,165.5,59L169,42.5L188,47.5L184.5,78Q183,92,168,92.5Q128,82.5,90,92.5Q75.5,92,74,78Z",
    shade:
      "M118,94.7C152,104,156,134,156,177H176.9L168.3,99.2Q144,93.7,118,94.7ZM179,45C178,66,172,82,156,89L168,92.5Q183,92,184.5,78L188,47.5Z",
    foot: [58, 199, 177.5, 213],
  },
  // bishop
  B: {
    body: "M92,178C77,163,69,143,69,123C69,96,84,72,112,49A14.7,14.7,0,1,1,129.5,47.5C118,68,112,92,112,123.5H136.5C136.5,98,141,77,151,62C170,79,181,99,181,123C181,143,174,163,158,178Z",
    shade:
      "M168,80C176,124,164,152,138,176L158,177C174,163,181,143,181,123C181,106,176,92,168,80ZM123.3,60.3C115.8,77.9,112,98.3,112,123.5C107,112,104.5,86,123.3,60.3Z",
    foot: [58, 193, 177.5, 213],
  },
  // knight
  N: {
    body: "M90,178C94,160,108,149,118,139C127,129,130.5,119,128.8,107L126.5,106.5C121.5,113.5,114,117.5,105,120.5C96,123.5,88,123,82.5,128C78,131.5,75,133,68,133C57,133,48,128,48,119.5C48.5,111,56,105.5,61.5,98.5C67,91,71.5,83,75,74C78,65,82,59,88.5,53C98,45,96.5,38,99,31.5C101,27.5,105,26.5,108,29L123,42C163,49,199,76,199,122C199,142,195,160,190.5,178Z",
    shade:
      "M166,59C188,92,184,134,152,176L190.5,178C195,160,199,142,199,122C199,94,186,74,166,59Z",
    foot: [70, 207, 178, 213],
  },
  // pawn
  P: {
    body: "M66,214.5C65.5,200,68,189,82,178C98,167,107,157,108.5,139C98,138,91,131,91,123C91,117,96,114,105,112.5C99,107,96,97,96,88A31.6,31,0,0,1,159.2,88C159.2,97,156,107,150,112.5C159,114,164.5,117,164.5,123C164.5,131,157,138,146.5,139C148,157,157,167,173,178C187,189,189.5,200,189.5,214.5Z",
    shade:
      "M109,139C124,154,146,166,164,172C154,163,148,152,146.5,139ZM153,72C158,92,154,102,142,112.5H150C160,103,162,84,153,72ZM160,118C160,129,154,136,144,139C158,138,166,130,164,120Z",
  },
};
export const INK = "#171716",
  LINE = 13.4;
const footOf = ([l, r, t, b]: [number, number, number, number]) =>
  `M${l} ${b}V${t + 18}C${l} ${t + 6} ${l + 7} ${t + 1.5} ${l + 20} ${t + 1}` +
  `Q${(l + r) / 2} ${t - 3.5} ${r - 20} ${t + 1}` +
  `C${r - 7} ${t + 1.5} ${r} ${t + 6} ${r} ${t + 18}V${b}Z`;
/** One piece, such as "wN", on a square of 256. */
function drawn(k: string) {
  const white = k[0] === "w",
    { body, over, shade, foot } = shapes[k[1]],
    fill = white ? "#f4f4f0" : "#494949",
    // A black piece gets a light outline where the ground is dark.
    edge = `style="stroke:${white ? INK : `var(--edge,${INK})`}" stroke-width="${LINE}" stroke-linejoin="round" paint-order="stroke"`,
    part = (d: string) => `<path fill="${fill}" d="${d}"/>`;
  let out =
    `<g ${edge}>${part(body)}${over ? part(over) : ""}</g>` +
    `<path fill="${white ? "#d8d8d1" : "#3b3b3b"}" d="${shade}"/>`;
  if (k[1] === "N")
    out += `<ellipse cx="104" cy="70" rx="8.5" ry="5" transform="rotate(-18,104,70)" fill="${INK}"/>`;
  if (foot) {
    const [l, r, t] = foot;
    out += `<path ${edge} fill="${fill}" d="${footOf(foot)}"/>`;
    if (!white)
      out +=
        `<path fill="none" stroke="#6a6a6a" stroke-width="4" stroke-linecap="round" d="` +
        `M${l + 6} ${t + 13}C${l + 8} ${t + 7} ${l + 14} ${t + 5} ${l + 22} ${t + 4.5}` +
        `Q${(l + r) / 2} ${t + 0.5} ${r - 22} ${t + 4.5}"/>`;
  }
  return out;
}
const all = ["w", "b"].flatMap((c) => [..."KQRBNP"].map((p) => c + p)),
  symbols = all
    .map(
      (k) =>
        `<symbol id="${k}" viewBox="0 0 256 256" overflow="visible">${drawn(k)}</symbol>`,
    )
    .join("");
/** The shapes every picture is made of. They are in the page once. */
export const Shapes = () => (
  <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
    <defs dangerouslySetInnerHTML={{ __html: symbols }} />
  </svg>
);
/** A piece as a picture: "wN", or "n" and "N" as in a position. */
export function Man({ k, className = "" }: { k: string; className?: string }) {
  const id = k[1] ? k : (k < "a" ? "w" : "b") + k.toUpperCase();
  return (
    <svg className={"man " + className} viewBox="0 0 256 256" aria-hidden>
      <use href={"#" + id} width="256" height="256" />
    </svg>
  );
}
/** A piece in a picture: where its middle is, how large, and how it leans. */
export const put = (k: string, x: number, y: number, size = 1, turn = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size}) translate(-128 -126)"><use href="#${k}" width="256" height="256"/></g>`;
/** The same outline in one flat color, for shadows and trails. */
export function shadow(
  p: string,
  x: number,
  y: number,
  size: number,
  turn: number,
  color: string,
) {
  const { body, over = "", foot } = shapes[p];
  return `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${size}) translate(-128 -126)" fill="${color}" stroke="${color}" stroke-width="${LINE}" stroke-linejoin="round" d="${body}${over}${foot ? footOf(foot) : ""}"/>`;
}
/** A diagonal of the board. */
const stairs = (color: string) =>
  `<path fill="${color}" d="${Array.from({ length: 8 }, (_, i) => `M${i * 100 - 100} ${800 - i * 100}h100v100h-100z`).join("")}"/>`;
type Picture = [ground: string, art: string];
/** Half black, half white: the opponent at the student's own level. */
const halves = (x: number, y: number, size: number, id: string) =>
  `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 256 256">` +
  `<clipPath id="${id}l"><path d="M0 0h128v256H0z"/></clipPath><clipPath id="${id}r"><path d="M128 0h128v256H128z"/></clipPath>` +
  `<use href="#bK" clip-path="url(#${id}l)" width="256" height="256"/><use href="#wK" clip-path="url(#${id}r)" width="256" height="256"/></svg>`;
// The ten opponents and Echo, each a picture of how it plays: color and art on
// a field of 600 by 800.
const cast: Record<string, Picture> = {
  // Pip has a shelf for what he takes.
  otter: [
    "#4a918b",
    ["wP", "wP", "wN", "wP", "wB", "wP"]
      .map((k, i) => put(k, i % 2 ? 424 : 176, 300 + (i >> 1) * 190))
      .join(""),
  ],
  // Clover's pawns grow.
  rabbit: [
    "#67a070",
    put("wP", 104, 627, 0.76) +
      put("wP", 235, 584, 1.2) +
      put("wP", 432, 521, 1.85),
  ],
  // Ziggy's knight is a playing card.
  raccoon: [
    "#7b7aae",
    put("wN", 300, 330, 1.5) + put("bN", 300, 610, 1.5, 180),
  ],
  // Saffron runs.
  cat: [
    "#d0aa7c",
    shadow("B", 90, 720, 1.25, 18, "#c0976a") +
      shadow("B", 190, 620, 1.25, 18, "#ab8255") +
      put("wB", 310, 500, 1.6, 18),
  ],
  // Bram keeps his king behind a wall.
  bear: ["#b98b66", put("wR", 300, 455, 2.5) + put("bK", 300, 610, 1.15)],
  // Ember throws a pawn away.
  fox: ["#b57566", put("wP", 300, 480, 2.5, -62)],
  // Miso likes an empty board.
  panda: ["#b3ae98", put("bK", 300, 330, 1.2) + put("wK", 300, 625, 1.2)],
  // Vega goes for the king.
  lynx: ["#bf8297", put("bQ", 262, 530, 1.9, 20) + put("wK", 482, 235, 0.85)],
  // Indigo owns the long diagonal.
  koala: ["#5c699b", stairs("#7885b4") + put("wB", 300, 450, 2)],
  wolf: ["#8f98a3", put("bN", 330, 455, 2.5)],
};
/** The part of a picture that is a face: x, y and size. */
const crops: Record<string, [number, number, number]> = {
  raccoon: [110, 140, 380],
  cat: [110, 300, 410],
  fox: [40, 220, 520],
  koala: [70, 210, 480],
  wolf: [60, 170, 520],
};
const faces: Record<string, string> = {
  otter: put("wP", 82, 118, 0.86) + put("wN", 172, 134, 0.9),
  rabbit: put("wP", 128, 122, 1.06),
  bear: put("wR", 128, 128, 0.98),
  panda: put("bK", 128, 128, 0.9),
  lynx: put("bQ", 128, 130, 0.95, 20),
};
const kinOf = (id: string) => id.split(":")[0];
/** Light and dark squares for a board against an opponent. */
export const colorsOf: Record<string, [light: string, dark: string]> = {
  otter: ["#dcebe7", "#6ba39c"],
  rabbit: ["#e9eee2", "#8b9f84"],
  raccoon: ["#e3e4f6", "#8b8fd2"],
  cat: ["#f1e8d6", "#b09c7c"],
  bear: ["#efe0ce", "#b28a67"],
  fox: ["#f0e4dc", "#a58f83"],
  panda: ["#f1efe5", "#aea892"],
  lynx: ["#f3e1e7", "#bb8a9c"],
  koala: ["#dfe5f4", "#7d93cb"],
  wolf: ["#dcdfe3", "#8b939d"],
  mirror: ["#ededea", "#a0a5a8"],
};
/** The large picture of an opponent. */
export function Poster({ id }: { id: string }) {
  const of = useId();
  if (kinOf(id) === "mirror")
    return (
      <svg
        className="poster"
        viewBox="0 0 1200 800"
        preserveAspectRatio="xMidYMid slice"
        style={{ background: "#f4f4f0" }}
        aria-hidden
        dangerouslySetInnerHTML={{
          __html:
            '<path fill="#2a2d2f" d="M600 0h600v800H600z"/>' +
            halves(250, 100, 700, of),
        }}
      />
    );
  const [ground, art] = cast[kinOf(id)];
  return (
    <svg
      className="poster"
      viewBox="0 0 600 800"
      preserveAspectRatio="xMidYMid slice"
      style={{ background: ground }}
      aria-hidden
      dangerouslySetInnerHTML={{ __html: art }}
    />
  );
}
// People have no picture. They get a quiet color by their name, and the piece
// that fits their rating.
const coats = [
  "#93a08e",
  "#a3958a",
  "#8e9aa8",
  "#a89f86",
  "#9b8f9f",
  "#8ba09d",
];
function person(name: string, rating?: number): Picture {
  let n = 0;
  for (const c of name) n = (n * 31 + c.charCodeAt(0)) % 9973;
  const step = [1000, 1300, 1600, 1900, 2300].filter((x) => (rating || 0) >= x);
  return [coats[n % coats.length], put("b" + "PNBRQK"[step.length], 128, 128)];
}
/** A square cut from the picture, for a row of a list or beside a name. */
export function Face({
  id,
  name = "",
  rating,
  className = "",
}: {
  /** An opponent of the app. Anyone else is drawn from their name. */
  id?: string;
  name?: string;
  rating?: number;
  className?: string;
}) {
  const of = useId(),
    bot = id ? kinOf(id) : "",
    crop = crops[bot],
    [ground, art] =
      bot === "mirror"
        ? [
            "#f4f4f0",
            '<path fill="#2a2d2f" d="M128 0h128v256H128z"/>' +
              halves(10, 14, 236, of),
          ]
        : cast[bot]
          ? [cast[bot][0], faces[bot] || cast[bot][1]]
          : person(name, rating);
  return (
    <svg
      className={"face " + className}
      viewBox={
        crop ? [crop[0], crop[1], crop[2], crop[2]].join(" ") : "0 0 256 256"
      }
      style={{ background: ground }}
      aria-hidden
      dangerouslySetInnerHTML={{ __html: art }}
    />
  );
}
