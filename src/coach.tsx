// The coach, a little robot whose face follows the move.
import { useEffect, useRef, type CSSProperties } from "react";
import { INK } from "./figures";
import type { Mood } from "./voice";
/** `think` is for the time he needs himself. */
export type Look = Mood | "think";
// He stands on the same foot as the pieces. Only his eyes change.
const eyes: Record<Look, [glow: string, art: string]> = {
  calm: [
    "#a8ecd2",
    '<g class="wink"><rect x="43" y="50" width="10" height="16" rx="5"/><rect x="75" y="50" width="10" height="16" rx="5"/></g><path class="pen" d="M58.5,70.5q5.5,3.5,11,0"/>',
  ],
  happy: [
    "#c3e88f",
    '<path class="pen" d="M41,60.5q7-11,14,0M73,60.5q7-11,14,0"/><path d="M55,67q9,11,18,0z"/>',
  ],
  wow: [
    "#f5d67f",
    '<path d="M48,46.5l3.2,6.6,7.2,1-5.2,5,1.3,7.2-6.5-3.5-6.5,3.5,1.3-7.2-5.2-5,7.2-1zM80,46.5l3.2,6.6,7.2,1-5.2,5,1.3,7.2-6.5-3.5-6.5,3.5,1.3-7.2-5.2-5,7.2-1z"/><ellipse cx="64" cy="71" rx="4" ry="4.5"/>',
  ],
  oops: [
    "#f0a48f",
    '<path class="pen" d="M40,51l11-4M88,51l-11-4"/><circle cx="47" cy="58.5" r="4.5"/><circle cx="81" cy="58.5" r="4.5"/><path class="pen" d="M56,72q3-4,5.5-1.5t5.5,0,5-.5"/>',
  ],
  think: [
    "#a8ecd2",
    '<g class="wink"><rect x="40" y="47" width="10" height="14" rx="5"/><rect x="72" y="47" width="10" height="14" rx="5"/></g><path class="pen" d="M57,70.5h10"/>',
  ],
};
export function Guide({ mood = "calm" }: { mood?: Look }) {
  const ref = useRef<SVGSVGElement>(null);
  // He blinks now and then. An animation that never ends would keep the
  // graphics card at work the whole time.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let open = 0;
    const shut = setInterval(() => {
      ref.current?.setAttribute("data-wink", "");
      open = window.setTimeout(
        () => ref.current?.removeAttribute("data-wink"),
        110,
      );
    }, 5000);
    return () => {
      clearInterval(shut);
      clearTimeout(open);
    };
  }, []);
  const [glow, art] = eyes[mood],
    pen: CSSProperties = {
      stroke: INK,
      strokeWidth: 7.6,
      strokeLinejoin: "round",
      paintOrder: "stroke",
    };
  return (
    <svg
      className={"guide " + mood}
      viewBox="0 0 128 136"
      aria-hidden
      ref={ref}
    >
      <g style={pen}>
        <path className="mast" d="M62.5,30V12h3v18z" fill={INK} />
        <circle cx="64" cy="11" r="6.5" fill="#f5c63f" />
        <path
          d="M8,51a5,5,0,0,1,5-5h8v30h-8a5,5,0,0,1-5-5zM120,51a5,5,0,0,0-5-5h-8v30h8a5,5,0,0,0,5-5z"
          fill="#d8d8d1"
        />
        <path d="M44,116c2-8,8-12,8-20h24c0,8,6,12,8,20z" fill="#f4f4f0" />
        <rect x="18" y="28" width="92" height="66" rx="27" fill="#f4f4f0" />
      </g>
      <path
        d="M88,28c14,2,22,13,22,27v12c0,16-11,27-27,27,12-5,19-16,19-33s-5-27-14-33zM70,97h6c0,8,6,12,8,18H72c2-6,0-11-2-18z"
        fill="#d8d8d1"
      />
      <rect x="28" y="39" width="72" height="44" rx="18" fill="#242827" />
      <g
        className="eyes"
        fill={glow}
        stroke={glow}
        strokeWidth="0"
        dangerouslySetInnerHTML={{ __html: art }}
      />
      <path
        style={pen}
        fill="#f4f4f0"
        d="M28,130v-5q0-10,11-10.5q25-3,50,0q11,.5,11,10.5v5z"
      />
    </svg>
  );
}
