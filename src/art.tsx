import { createContext, useContext, useId } from "react";
import { ivory } from "./pieces";
import { logo } from "./logo";
const paths = {
  review: "M3 20V4m0 16h18M6 15l4-5 4 3 6-8m-5 0h5v5",
  books: "M4 4v16h4V4zM11 4v16m3-15 4-1 4 15-4 1zM4 8h4",
  target: "M20 12a8 8 0 1 1-8-8m4 8a4 4 0 1 1-4-4m0 4 9-9m-4 1v3h3",
  add: "M12 5v14M5 12h14",
  upload: "M4 15v4q0 1 2 1h12q2 0 2-1v-4M12 15V3m-5 5 5-5 5 5",
  sliders:
    "M4 8h7M18 8h2M4 16h2M13 16h7M14.5 10.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9.5 18.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  close: "M6 6l12 12M6 18 18 6",
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  first: "M18 5l-7 7 7 7M6 5v14",
  last: "M6 5l7 7-7 7M18 5v14",
  flip: "M7.5 19.5v-15M4 8l3.5-3.5L11 8M16.5 4.5v15M13 16l3.5 3.5L20 16",
  undo: "M9 5l-6 6 6 6M4 11h10q7 0 7 8",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  play: "M8.5 5.5v13l10-6.5z",
  pause: "M8.5 6v12M15.5 6v12",
  more: "M5 12h.5m6.5 0h.5m6.5 0h.5",
  save: "M6 21V4h12v17l-6-5z",
  sound: "M4 9h4l5-5v16l-5-5H4zM16 9q3 3 0 6m3-9q6 6 0 12",
  mute: "M4 9h4l5-5v16l-5-5H4zM16.5 9.5l5 5m0-5l-5 5",
  coach: "M3 5h18v13H9l-5 3v-3H3zM8 10h8m-8 4h5",
  quiet: "M3 5h18v13H9l-5 3v-3H3zM9.5 9l5 5m0-5l-5 5",
  analyze: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-1 6 5 5M7 10h6m-3-3v6",
  search: "M15.5 15.5l5 5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z",
  board: "M4 4h16v16H4zM4 12h16m-8-8v16",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",
  down: "M6 9l6 6 6-6",
  check: "M5 12.5l4.5 4.5L19 7.5",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  edit: "M4 20l1-5L17 3l4 4L9 19zM14 6l4 4",
  bulb: "M9 18h6m-5 3h4M8.500 15.500c0-2-2.500-3.300-2.500-6.500a6 6 0 0 1 12 0c0 3.200-2.500 4.500-2.500 6.500z",
};
/** Signs are used where a word would be longer, never beside the word. */
export function Icon({ name }: { name: keyof typeof paths }) {
  const full = name === "play";
  return (
    <svg
      className="sign"
      viewBox="0 0 24 24"
      fill={full ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={full ? 1.4 : name === "more" ? 3 : 2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={paths[name]} />
    </svg>
  );
}
const mark = "data:image/svg+xml," + encodeURIComponent(logo);
export const Logo = () => (
  <img className="logo" src={mark} alt="" draggable={false} />
);
export type Theme = {
  light: string;
  dark: string;
  images: Record<string, string>;
  set: string;
};
export const boards = [
  { name: "Meadow", light: "#eaeddb", dark: "#5e7a4a" },
  { name: "Sage", light: "#e8e4cf", dark: "#768865" },
  { name: "Dusk", light: "#dee3e9", dark: "#60738c" },
  { name: "Walnut", light: "#eadcc5", dark: "#936c50" },
  { name: "Slate", light: "#d8dcda", dark: "#68757a" },
  { name: "Plum", light: "#e8e0e9", dark: "#796585" },
];
export const pieceSets = [
  { id: "ivory", name: "Ivory" },
  { id: "vector", name: "Vesper classic" },
];
export const defaultTheme: Theme = {
  light: boards[0].light,
  dark: boards[0].dark,
  images: {},
  set: "ivory",
};
// Board colors were a notch stronger before version 1.1.5.
const softer: Record<string, string> = {
  "#eaedd8": "#eaeddb",
  "#5b7b43": "#5e7a4a",
  "#e9e4cb": "#e8e4cf",
  "#748960": "#768865",
  "#dde3ea": "#dee3e9",
  "#5c7391": "#60738c",
  "#ecdcc0": "#eadcc5",
  "#986a49": "#936c50",
  "#e9e0ea": "#e8e0e9",
  "#7c638a": "#796585",
};
const oldDefaults = ["#f1ebd7#739a8d", "#e9e4cb#748960"];
/** Themes saved before piece sets existed move to the new default board, unless the colors were customized. */
export function upgradeTheme(saved: Partial<Theme>): Theme {
  const theme = { ...defaultTheme, ...saved };
  if (!saved.set && oldDefaults.includes(theme.light + theme.dark))
    return { ...theme, light: defaultTheme.light, dark: defaultTheme.dark };
  return {
    ...theme,
    light: softer[theme.light] || theme.light,
    dark: softer[theme.dark] || theme.dark,
  };
}
export const Skin = createContext(defaultTheme);
export const keys = "KQRBNPkqrbnp";

export function Piece({ k, theme }: { k: string; theme?: Theme }) {
  const id = useId(),
    shared = useContext(Skin),
    skin = theme || shared;
  const own = skin.images[k],
    art = own || (skin.set === "vector" ? "" : ivory[k]);
  if (art)
    return (
      <img
        className={"piece" + (own ? " own-art" : "")}
        draggable={false}
        src={art}
        alt=""
      />
    );
  const white = k === k.toUpperCase(),
    role = k.toLowerCase();
  const edge = white ? "#363532" : "#1f1e1b",
    detail = white ? "#474642" : "#181817";
  const shade = white ? "#c8c8c4" : "#30302e",
    gleam = white ? "white" : "#797975";
  const body = "url(#" + id + ")",
    pawn = role === "p";
  return (
    <svg
      className="piece"
      viewBox="0 0 90 90"
      fill={body}
      stroke={edge}
      strokeWidth={white ? 2.3 : 2.15}
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0.82" y2="0.52">
          <stop stopColor={white ? "#ffffff" : "#6c6b67"} />
          <stop offset=".62" stopColor={white ? "#fffefb" : "#4c4b48"} />
          <stop offset="1" stopColor={white ? "#f3f2ee" : "#42413f"} />
        </linearGradient>
      </defs>
      {pawn ? (
        <g>
          <path d="M33 41C34 55 29 61 23 66Q18 69 18 77H72Q72 69 67 66C61 61 56 55 57 41Z" />
          <path
            d="M48 46H56Q56 59 64 65H58Q50 60 48 46Z"
            fill={shade}
            stroke="none"
          />
          <circle cx="45" cy="30" r="15.2" />
          <path
            d="M54 20C64 35 53 47 39 43C52 42 55 32 54 20"
            stroke="none"
            fill={shade}
          />
          <path
            d="M34 29Q35 22 41 20"
            fill="none"
            stroke={gleam}
            strokeWidth="3"
          />
          <path d="M31 42Q45 40 59 42Q63 46 58 48H32Q27 46 31 42Z" />
          <path d="M23 66Q45 64 67 66" fill="none" />
          <path d="M20 74H70" stroke={shade} strokeWidth="3.5" />
        </g>
      ) : (
        <>
          {role === "r" && (
            <g>
              <path d="M28 35H62L64 61L69 67H21L26 61Z" />
              <path d="M52 37H61L63 60H55Z" fill={shade} stroke="none" />
              <path d="M19 15H30V23H39V15H51V23H60V15H71V31L64 38H26L19 31Z" />
              <path d="M21 30H69L63 36H27Z" fill={shade} stroke="none" />
              <path d="M21 31H69M26 61H64" fill="none" />
            </g>
          )}
          {role === "n" && (
            <g>
              <path d="M20 68C19 57 29 50 37 45L41 35L31 41L25 48Q22 51 17 48L11 43L16 32L25 20L33 17L31 8Q39 9 44 14Q57 12 66 22Q78 34 70 67Z" />
              <path
                d="M49 16Q74 19 72 49L70 65H54C69 32 50 33 49 16Z"
                fill={shade}
                stroke="none"
              />
              <path
                d="M46 15C76 26 53 47 70 61M40 35Q45 33 46 29M35 44L40 43"
                fill="none"
                stroke={detail}
              />
              <path
                d="M31 27L37 24Q36 32 31 29Z"
                fill={white ? edge : "#161513"}
                stroke="none"
              />
              <path
                d="M19 40l2-2M58 23Q67 31 66 40"
                stroke={detail}
                strokeWidth="2.4"
              />
              <path
                d="M27 58C32 52 43 49 46 41Q47 52 37 63H23Z"
                fill={shade}
                stroke="none"
              />
              <path
                d="M23 32L28 25"
                fill="none"
                stroke={gleam}
                strokeWidth="2.8"
              />
            </g>
          )}
          {role === "b" && (
            <g>
              <path d="M33 47Q33 59 17 65Q14 68 22 69H68Q76 68 73 65Q57 59 57 47Z" />
              <circle cx="45" cy="13" r="6.5" />
              <path d="M45 17Q15 38 33 50H57Q75 38 45 17Z" />
              <path
                d="M59 34Q66 41 56 48H47Q55 43 59 34M50 53H56Q58 61 67 65H58Z"
                fill={shade}
                stroke="none"
              />
              <path d="M54 26L43 39" stroke={detail} strokeWidth="3.8" />
              <rect x="28" y="48" width="34" height="6" rx="3" />
            </g>
          )}
          {role === "k" && (
            <g>
              <path d="M41 6H49V12H55V19H49V26H41V19H35V12H41Z" />
              <path d="M24 67L28 51C14 45 13 27 23 26Q30 25 34 30Q45 13 56 30Q60 25 67 26C77 27 76 45 62 51L66 67Z" />
              <path
                d="M67 29Q80 36 60 51L64 65H52L51 51Q67 45 67 29"
                fill={shade}
                stroke="none"
              />
              <path
                d="M34 30Q43 35 45 45Q47 35 56 30"
                strokeWidth="2.7"
                fill="none"
              />
              <path d="M27 49Q45 45 63 49Q67 53 62 55Q45 52 28 55Q23 53 27 49Z" />
            </g>
          )}
          {role === "q" && (
            <g>
              <path d="M22 66L25 53L13 25L31 42L28 17L41 40L45 11L49 40L62 17L59 42L77 25L65 53L68 66Z" />
              <path
                d="M64 51L73 32L54 51L55 65H66Z"
                fill={shade}
                stroke="none"
              />
              {[
                [13, 24],
                [28, 17],
                [45, 11],
                [62, 17],
                [77, 24],
              ].map(([x, y]) => (
                <circle key={x} cx={x} cy={y} r="4.5" />
              ))}
              <path d="M25 51Q45 44 65 51L64 56Q45 51 26 56Z" />
              <path d="M25 61Q45 56 65 61" stroke={detail} fill="none" />
            </g>
          )}
          <path d="M21 66Q45 63 69 66L75 73V79H15V73Z" />
          <path d="M17 73H73V77H17Z" fill={shade} stroke="none" />
          <path d="M18 72H72" fill="none" strokeWidth="1.7" />
        </>
      )}
    </svg>
  );
}
