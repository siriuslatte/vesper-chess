import type { Rival } from "./rivals";
import type { ReactNode } from "react";

const ink = "#202b2c";

// Each rival has a bespoke silhouette, rather than a shared helmet or chassis.
const portraits: Record<Rival["style"], ReactNode> = {
  // A little salvage rover with a pawn in its magnetic grabber.
  collector: (
    <>
      <rect x="18" y="117" width="119" height="29" rx="13" fill="#344847" />
      <path d="M28 121h98q10 0 10 10v1H25v-5Z" fill="#5f8178" stroke="none" />
      <g fill="#9bb7a5">
        <circle cx="37" cy="131" r="7" />
        <circle cx="61" cy="131" r="7" />
        <circle cx="85" cy="131" r="7" />
        <circle cx="109" cy="131" r="7" />
      </g>
      <path d="M36 115V91l51-7 24 11v20Z" fill="#78a69a" />
      <path d="m87 84 24 11v20H87Z" fill="#4c776d" />
      <rect x="46" y="99" width="29" height="9" rx="3" fill="#d6e5cb" />
      <path
        d="M111 100l19-10V71"
        fill="none"
        stroke="#75988c"
        strokeWidth="8"
      />
      <path d="M121 70h17l-3 10h-11Z" fill="#d6e5cb" />
      <g transform="translate(121 43)" fill="#e9e7d2">
        <circle cx="9" cy="6" r="6" />
        <path d="M6 11h6l1 7 4 4H1l4-4Z" />
        <rect x="0" y="22" width="18" height="5" rx="2" />
      </g>
      <path d="M48 32V18h-9" stroke="#d6e5cb" strokeWidth="4" fill="none" />
      <circle cx="38" cy="17" r="3.5" fill="#8cd8d3" />
      <path d="M31 35 47 26H102L118 38v43l-18 12H30Z" fill="#4f786f" />
      <path d="m31 35 16-9h55l16 12-20 11Z" fill="#c1dfd1" />
      <rect x="25" y="35" width="77" height="58" rx="12" fill="#8dbeb0" />
      <rect x="33" y="43" width="61" height="40" rx="8" fill="#263b3b" />
      <g fill="#a5e4d4" stroke="none">
        <rect x="43" y="54" width="12" height="13" rx="3" />
        <rect x="72" y="54" width="12" height="13" rx="3" />
        <path
          d="M56 72q7 6 14 0"
          fill="none"
          stroke="#a5e4d4"
          strokeWidth="2.5"
        />
      </g>
      <path d="M109 48v24" stroke="#abccbe" fill="none" />
    </>
  ),

  // A tiny glasshouse on two garden legs, cultivating the next pawn.
  builder: (
    <>
      <path d="M48 124 43 143H70l8-17M94 126l5 17h27l-5-23" fill="#697d6b" />
      <path
        d="M42 108Q26 100 19 111l4 13 20-4M119 102l20-13 8 8-13 23-19-1"
        fill="#8d9c8a"
      />
      <path d="M43 94h75l9 19-14 21H50l-15-20Z" fill="#b8a0bb" />
      <path d="M43 94h75l9 19H35Z" fill="#e5d1e0" />
      <path d="M49 122h65" stroke="#88788d" fill="none" />
      <path d="M34 78V57a46 46 0 0 1 92 0v21Z" fill="#b6d4c6" opacity=".92" />
      <path d="M46 57a34 34 0 0 1 68 0v20H46Z" fill="#dce9d4" stroke="none" />
      <path d="M78 68V37" stroke="#637b57" strokeWidth="3.5" fill="none" />
      <path
        d="M78 48q-17-2-19-20 18 0 23 19M78 57q3-21 23-23-2 18-23 23"
        fill="#8aab70"
        stroke="#4e7659"
      />
      <path
        d="M42 54Q42 35 55 27"
        stroke="#eff8eb"
        strokeWidth="3"
        fill="none"
      />
      <path d="M32 77h96v14q0 10-12 10H44q-12 0-12-10Z" fill="#d5c5d4" />
      <rect x="52" y="80" width="56" height="16" rx="8" fill="#354742" />
      <g fill="#d8b8e0" stroke="none">
        <path d="M61 88q4-7 8 0v2h-8Zm30 0q4-7 8 0v2h-8Z" />
        <path d="M76 89q4 4 8 0" fill="none" stroke="#d8b8e0" strokeWidth="2" />
      </g>
      <path d="M65 112h30l-6 7H71Z" fill="#93b58b" stroke="none" />
    </>
  ),

  // An off-kilter floating trickster with a split jester's cap and mismatched optics.
  trickster: (
    <>
      <ellipse
        cx="81"
        cy="144"
        rx="36"
        ry="4"
        fill="#1c242d"
        opacity=".65"
        stroke="none"
      />
      <path d="M58 99 82 91l21 10 8 23-24 10-24-8Z" fill="#777ea9" />
      <path d="m64 103 18 14 20-16-18-10Z" fill="#d1d2ec" />
      <path
        d="M37 106 23 95l-8 13 13 10 12-3M117 96l20-13 9 9-4 13-16 3Z"
        fill="#8c9ac3"
      />
      <g transform="rotate(-10 79 65)">
        <path
          d="M39 45 20 13Q42 18 58 39L78 27 93 10q20 5 38 29l-30 17Z"
          fill="#6677b3"
        />
        <path d="M20 13Q40 19 58 39L40 46Z" fill="#d2c6e7" />
        <path d="M93 10q21 5 38 29l-21 6Z" fill="#a6b0e1" />
        <circle cx="21" cy="14" r="5" fill="#eed99b" />
        <circle cx="130" cy="39" r="5" fill="#eed99b" />
        <path
          d="M37 43 61 30 106 38 127 66 106 94 78 108 45 91 29 64Z"
          fill="#a1a5d7"
        />
        <path d="m106 38 21 28-21 28-8-25Z" fill="#606f9f" />
        <path
          d="M43 51 61 44 102 48 111 65 95 86 65 94 44 79 36 65Z"
          fill="#303947"
        />
        <circle cx="56" cy="63" r="12" fill="#e7dff5" />
        <circle cx="57" cy="63" r="5" fill="#424a7c" stroke="none" />
        <path d="m91 54 9 9-9 9-9-9Z" fill="#adb5e7" stroke="none" />
        <path
          d="M65 78q13 8 24-2"
          fill="none"
          stroke="#e7dff5"
          strokeWidth="2.5"
        />
      </g>
    </>
  ),

  // A low, forward-leaning racing machine. Its visor and air intakes are streamlined.
  racer: (
    <>
      <path d="M19 112 33 96h90l18 15v22H19Z" fill="#5b4e37" />
      <path d="M14 121 39 105h73l34 16-8 18H23Z" fill="#272e2d" />
      <path d="M25 134h110" stroke="#8e7c50" strokeWidth="3" />
      <path
        d="M17 90 30 69 64 62l39 8 32 24-8 20-63 14-45-15Z"
        fill="#c49143"
      />
      <path d="m19 86 26-24 33 1 41 15-43 15Z" fill="#ebc77c" />
      <path d="M106 74l18-30 17 5-13 36 15 13-11 14-28-15Z" fill="#b07b31" />
      <path d="m124 44 17 5-13 36-12-6Z" fill="#f0cf89" />
      <path
        d="M25 67 43 37 81 23l32 12 12 23-16 21-66 15-20-14Z"
        fill="#dda950"
      />
      <path d="m43 37 38-14 32 12-31 13Z" fill="#f4d79b" />
      <path d="m82 48 31-13 12 23-16 21-28 6Z" fill="#aa702c" />
      <path d="M33 61 55 45 99 42l12 11-12 18-60 13-11-11Z" fill="#263232" />
      <path d="m42 65 53-16 8 5-48 21-17 2Z" fill="#f4d18b" stroke="none" />
      <path
        d="m40 104 31 9 28-8"
        fill="none"
        stroke="#f4d18b"
        strokeWidth="3"
      />
      <path d="M117 98h12l-4 5h-12Z" fill="#273231" />
    </>
  ),

  // A broad fortress guardian carrying a tower-shaped shield.
  guardian: (
    <>
      <path d="M16 116 22 97 48 87h57l31 13 10 20v25H16Z" fill="#617557" />
      <path d="M17 106 32 94l25 11-7 23H13Z" fill="#9aa77e" />
      <path d="m112 101 15-10 23 16v25h-34Z" fill="#9aa77e" />
      <path d="M54 98H111L96 145H51Z" fill="#7d956f" />
      <path
        d="M37 33h13v13h13V30h15v16h13V30h14v15h13v44l-19 19H49L32 89V46Z"
        fill="#a8b892"
      />
      <path
        d="m37 33 13-10h13v23H50V33Zm41-3 12-10h15v10Zm27 15 13-13h13v47l-13 10Z"
        fill="#78906e"
      />
      <path d="M48 58 60 49H96l13 11v25L96 96H61L48 86Z" fill="#34473d" />
      <path d="M57 64h19v8H57Zm25 0h19v8H82Z" fill="#d7e5bb" stroke="none" />
      <path d="M65 84h29M59 94h37" stroke="#77916f" fill="none" />
      <path d="M14 106 38 99 69 107v22L42 148l-28-19Z" fill="#c2cda3" />
      <path d="M42 108v40l27-19v-22Z" fill="#81966c" stroke="none" />
      <path d="M33 113h18v5h-3v13H36v-13h-3Z" fill="#526950" stroke="none" />
      <circle cx="132" cy="116" r="7" fill="#becba4" />
      <path d="M132 111v10" stroke="#64794f" strokeWidth="2.7" />
    </>
  ),

  // A slender stunt pilot with vintage goggles, racing jacket, and a swept scarf.
  gambiteer: (
    <>
      <path d="M55 104 39 117 31 146h104l-12-30-22-13Z" fill="#b76040" />
      <path d="M47 116 70 107l12 38H38ZM107 113l-21 34h45Z" fill="#e39161" />
      <path d="M67 109 81 128l21-19-4 24-15 12-16-12Z" fill="#6f3331" />
      <path d="M97 96q19 1 31-13l20 1-12 11 9 7-24 2-20 8Z" fill="#e4af65" />
      <path d="M58 94h43l4 13-19 8-28-8Z" fill="#d5a05b" />
      <path
        d="M42 65Q39 26 76 21q46-3 52 42l-8 19-15 16-39 3-24-17Z"
        fill="#bb6546"
      />
      <path
        d="M43 52q6-26 33-31 35-2 48 20L90 39 80 29 65 34Z"
        fill="#eab08b"
      />
      <path d="M112 46q14-2 16 17l-8 19-15 16V75Z" fill="#88413a" />
      <path d="M48 54 107 50l13 18-8 20-17 13H66L48 85Z" fill="#edd4aa" />
      <path d="m40 57 82-6 6 15-5 7-83 4Z" fill="#543d36" />
      <g fill="#293338">
        <rect x="45" y="52" width="33" height="29" rx="9" />
        <rect x="84" y="50" width="33" height="28" rx="9" />
      </g>
      <g stroke="none" fill="#efc275">
        <path d="M53 60h18v11H53Z" />
        <path d="M92 58h18v11H92Z" />
      </g>
      <path d="M77 64h7M74 86q9 6 18-1" fill="none" stroke="#543d36" />
      <path d="M117 125h11" stroke="#f5c893" fill="none" strokeWidth="3" />
    </>
  ),

  // A porcelain levitating orb; one optical aperture and no unnecessary moving parts.
  squeezer: (
    <>
      <ellipse
        cx="80"
        cy="145"
        rx="46"
        ry="4"
        fill="#24312e"
        opacity=".65"
        stroke="none"
      />
      <path d="M44 122q36-11 72 0l5 8q-41 11-82 0Z" fill="#879f94" />
      <path
        d="M46 121q34-9 68 0"
        fill="none"
        stroke="#dbe8d6"
        strokeWidth="3"
      />
      <circle cx="80" cy="67" r="50" fill="#e6e7d8" />
      <path
        d="M80 17a50 50 0 0 1 0 100q40-12 40-50T80 17Z"
        fill="#a8b9ae"
        stroke="none"
      />
      <path
        d="M35 63q45 13 90 0v10Q80 88 35 73Z"
        fill="#394743"
        stroke="none"
      />
      <circle
        cx="79"
        cy="67"
        r="19"
        fill="#31413e"
        stroke="#879d91"
        strokeWidth="3"
      />
      <circle cx="79" cy="67" r="11" fill="#abd9bf" stroke="none" />
      <circle cx="83" cy="64" r="4" fill="#f2f1e1" stroke="none" />
      <path
        d="M43 44q8-18 27-22"
        fill="none"
        stroke="#f8f7ec"
        strokeWidth="4"
      />
    </>
  ),

  // A hunting falcon with feather-like armor and a sharp beak silhouette.
  hunter: (
    <>
      <path
        d="M66 87 41 71 21 85l-11 44 32-9 11 27h56l9-30 32 10-13-45-23-12-25 17Z"
        fill="#754b62"
      />
      <path d="M20 88 45 82 64 102 26 120 39 103 14 113Z" fill="#ab7894" />
      <path d="M140 84 115 80 98 103l38 18-15-18 25 10Z" fill="#ab7894" />
      <path d="M61 98 81 113l21-16 7 29-28 21-28-21Z" fill="#c198a9" />
      <path
        d="M63 34 26 18l11 34-10 20 21 23 33 23 33-23 21-30-13-21 12-30-38 21Z"
        fill="#a86a83"
      />
      <path
        d="m26 18 37 16-12 19-14-1ZM96 35l38-21-12 30-13 10Z"
        fill="#e5b4c6"
      />
      <path
        d="M47 53 67 44l14 10 15-10 23 12-14 27-24 15-25-17Z"
        fill="#303039"
      />
      <path
        d="m47 57 25 10-3 8-20-8Zm68 0-26 9 3 9 20-9Z"
        fill="#edb6ca"
        stroke="none"
      />
      <path d="M81 75 96 81 81 110 67 81Z" fill="#e7b6c3" />
      <path d="M81 93v15M64 29l17 13 19-13" fill="none" stroke="#754b62" />
      <path d="M72 137h18" fill="none" stroke="#f0c7d2" strokeWidth="3" />
    </>
  ),

  // A precision surveyor on a brass-jointed tripod, always measuring the next diagonal.
  strategist: (
    <>
      <path
        d="M71 108 44 146H29l31-40M88 108l28 39h15L99 107M77 109v39h9v-39"
        fill="#6d8eaa"
      />
      <path d="M55 111h53l-8 9H63Z" fill="#bcd4dc" />
      <path d="M68 87h26v24H68Z" fill="#5c7895" />
      <circle cx="81" cy="106" r="9" fill="#b2cce1" />
      <path d="M44 35 62 22h53l21 19v45l-18 16H44Z" fill="#48637e" />
      <path d="m44 35 18-13h53l21 19-21 16Z" fill="#c1d6e5" />
      <path d="M44 35h66l8 11v46l-12 10H44L28 84V51Z" fill="#85aac0" />
      <path d="M118 46 136 41v45l-18 16-12 0 12-10Z" fill="#496d87" />
      <circle cx="64" cy="69" r="33" fill="#486d87" />
      <circle cx="60" cy="69" r="25" fill="#bed7df" />
      <circle cx="60" cy="69" r="19" fill="#304251" />
      <circle cx="60" cy="69" r="11" fill="#8bbad5" stroke="none" />
      <path
        d="M49 62a12 12 0 0 1 14-6"
        stroke="#e3e9d9"
        fill="none"
        strokeWidth="3"
      />
      <path
        d="M94 56h15v5H94Zm0 12h15v5H94Zm0 12h10v5H94Z"
        fill="#d2dcdb"
        stroke="none"
      />
      <path d="M75 21V12h30v10" fill="none" stroke="#9bb2c9" />
      <path d="M120 55v24m7-27v25" stroke="#abc5d8" fill="none" />
    </>
  ),

  // An imposing obsidian chess monarch, with a crown-shaped casing and a faceted cloak.
  calculator: (
    <>
      <path d="M51 87 20 107 8 148h144l-13-41-30-20Z" fill="#353e4b" />
      <path d="M51 92 27 111 18 146h49l13-30Z" fill="#5b6071" />
      <path d="M107 92 135 111l10 35H95l-15-30Z" fill="#424a5d" />
      <path d="M63 99 80 115l17-16 9 47H54Z" fill="#292f3d" />
      <path
        d="M43 36 35 10 61 21 80 6 99 21 125 10 117 36l10 27-19 34-28 16-28-16-19-34Z"
        fill="#51576a"
      />
      <path
        d="m35 10 26 11L80 6v29L43 36ZM80 6l19 15 26-11-8 26-37-1Z"
        fill="#9294a5"
      />
      <path d="M80 35 117 36l10 27-19 34-28 16Z" fill="#3a4152" stroke="none" />
      <path
        d="M49 46 80 37l31 9 8 21-15 25-24 13-24-13-15-25Z"
        fill="#1c2630"
      />
      <path
        d="m49 63 22 4 9-9 9 9 22-4-8 10-14 3-9-6-9 6-14-3Z"
        fill="#c2b5f3"
        stroke="none"
      />
      <path
        d="M80 83v13M48 107l-13 24m77-24 13 24"
        fill="none"
        stroke="#858399"
        strokeWidth="2.4"
      />
      <path d="m80 123 7 8-7 8-7-8Z" fill="#c2b5f3" stroke="none" />
    </>
  ),

  // A standing mirror with a face in the glass, one half the reflection of the other.
  echo: (
    <>
      <ellipse
        cx="80"
        cy="146"
        rx="38"
        ry="4"
        fill="#1c242d"
        opacity=".65"
        stroke="none"
      />
      <path d="M57 142q2-13 16-15h14q14 2 16 15Z" fill="#6c848b" />
      <path d="M73 112h14v17H73Z" fill="#93abb1" />
      <path
        d="M26 74q-12 3-11 16l9 4 8-9M134 74q12 3 11 16l-9 4-8-9"
        fill="#93abb1"
      />
      <ellipse cx="80" cy="65" rx="52" ry="53" fill="#8ba3aa" />
      <path d="M80 12a52 53 0 0 1 0 106Z" fill="#6c848b" />
      <ellipse cx="80" cy="65" rx="42" ry="43" fill="#263b40" />
      <path d="M80 22a42 43 0 0 1 0 86Z" fill="#35525a" stroke="none" />
      <path
        d="M48 52q7-17 21-22M54 60q4-10 11-15"
        stroke="#dcebee"
        strokeWidth="3.5"
        opacity=".55"
        fill="none"
      />
      <g fill="#b7e0e8" stroke="none">
        <rect x="56" y="60" width="11" height="15" rx="4" />
        <rect x="93" y="60" width="11" height="15" rx="4" fill="#eed9a8" />
      </g>
      <path
        d="M68 85q6 6 12 6"
        fill="none"
        stroke="#b7e0e8"
        strokeWidth="2.8"
      />
      <path
        d="M92 85q-6 6-12 6"
        fill="none"
        stroke="#eed9a8"
        strokeWidth="2.8"
      />
      <path d="M80 27v24M80 99v5" stroke="#8ba3aa" fill="none" />
      <circle cx="80" cy="13" r="5.5" fill="#eed9a8" />
    </>
  ),
};

export function Portrait({ b }: { b: Rival }) {
  return (
    <svg
      className="rival-portrait"
      viewBox="0 0 160 160"
      aria-hidden="true"
      stroke={ink}
      strokeWidth="2.5"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {portraits[b.style]}
    </svg>
  );
}
