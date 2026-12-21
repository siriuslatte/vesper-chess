// The coach, a little robot whose face follows the move.
import { useId, type ReactNode } from "react";
import type { Mood } from "./voice";
const faces: Record<Mood, { glow: string; face: ReactNode }> = {
  calm: {
    glow: "#a8ecd2",
    face: (
      <>
        <g className="blink">
          <rect x="33" y="36" width="8" height="13" rx="4" />
          <rect x="55" y="36" width="8" height="13" rx="4" />
        </g>
        <path d="M43 54q5 3.600 10 0" className="stroke" />
      </>
    ),
  },
  happy: {
    glow: "#bfe68a",
    face: (
      <>
        <path
          d="M31.500 45q5.500-9 11 0M53.500 45q5.500-9 11 0"
          className="stroke"
        />
        <path d="M41.500 51.500q6.500 9 13 0z" />
      </>
    ),
  },
  wow: {
    glow: "#f2d27a",
    face: (
      <>
        <path d="M37 33.500l2.400 5.300 5.800.6-4.300 3.900 1.200 5.700-5.100-2.900-5.100 2.900 1.200-5.700-4.300-3.900 5.800-.6zM59 33.500l2.400 5.300 5.800.6-4.300 3.900 1.200 5.700-5.100-2.900-5.100 2.900 1.200-5.700-4.300-3.900 5.800-.6z" />
        <ellipse cx="48" cy="54.500" rx="3.800" ry="4" />
      </>
    ),
  },
  oops: {
    glow: "#eea08c",
    face: (
      <>
        <path
          d="M31.500 39.500l9-3.500M64.500 39.500l-9-3.500"
          className="stroke"
        />
        <circle cx="37.500" cy="45" r="3.600" />
        <circle cx="58.500" cy="45" r="3.600" />
        <path
          d="M41.500 55.500q2.200-3.600 4.400-1.200t4.300 0 4.300-.2"
          className="stroke"
        />
      </>
    ),
  },
};
export function Guide({ mood = "calm" }: { mood?: Mood }) {
  const id = useId(),
    { glow, face } = faces[mood];
  return (
    <svg className={"guide " + mood} viewBox="0 0 96 96" aria-hidden>
      <defs>
        <linearGradient id={id + "a"} x1=".2" y1="0" x2=".7" y2="1">
          <stop stopColor="#f3f5f0" />
          <stop offset="1" stopColor="#b9c5c0" />
        </linearGradient>
        <linearGradient id={id + "b"} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#2c3a39" />
          <stop offset="1" stopColor="#1a2322" />
        </linearGradient>
        <radialGradient id={id + "c"}>
          <stop stopColor={glow} stopOpacity=".75" />
          <stop offset="1" stopColor={glow} stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* Antenna */}
      <circle cx="48" cy="9" r="9" fill={"url(#" + id + "c)"} />
      <path d="M48 12v9" stroke="#8b9a95" strokeWidth="3.400" />
      <circle cx="48" cy="9" r="4.600" fill={glow} />
      {/* Body with a pawn on the chest */}
      <path
        d="M22 96c0-13 8-21 18-22h16c10 1 18 9 18 22z"
        fill={"url(#" + id + "a)"}
      />
      <path
        d="M22 96c0-6 1.700-11 4.600-14.600L31 96zM74 96c0-6-1.700-11-4.600-14.600L65 96z"
        fill="#86a972"
      />
      <path d="M40 69h16v7.500q-8 4-16 0z" fill="#7d8c88" />
      <circle cx="48" cy="88" r="8.200" fill="#86a972" />
      <path
        d="M48 81.800a2.700 2.700 0 0 1 1.500 4.950c.1 2.300.9 3.500 2.300 4.850h-7.600c1.400-1.350 2.200-2.550 2.300-4.850A2.700 2.700 0 0 1 48 81.800z"
        fill="#f5f6ef"
      />
      {/* Head */}
      <rect x="9" y="36" width="9" height="18" rx="4.500" fill="#86a972" />
      <rect x="78" y="36" width="9" height="18" rx="4.500" fill="#86a972" />
      <rect
        x="14"
        y="19"
        width="68"
        height="52"
        rx="20"
        fill={"url(#" + id + "a)"}
      />
      <path
        d="M26 25.500q5-3 12-3"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <rect
        x="21.500"
        y="28"
        width="53"
        height="35"
        rx="14"
        fill={"url(#" + id + "b)"}
      />
      <g className="face" fill={glow} stroke={glow}>
        {face}
      </g>
    </svg>
  );
}
