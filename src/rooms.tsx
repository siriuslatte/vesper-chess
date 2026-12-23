// Colored icons for the rooms of the app.
const art = {
  home: (
    <>
      <path
        d="M6.500 12.500V22.800a1.700 1.700 0 0 0 1.700 1.700h11.600a1.700 1.700 0 0 0 1.700-1.700V12.500L14 6z"
        fill="#f6efe0"
      />
      <path
        d="M2.600 13.600 14 3.400l11.400 10.200-1.900 2.100L14 7.300l-9.500 8.400z"
        fill="#be584a"
      />
      <rect
        x="11.400"
        y="16"
        width="5.200"
        height="8.500"
        rx="1.300"
        fill="#558e6f"
      />
    </>
  ),
  puzzles: (
    <>
      <path
        d="M6.200 9.500H9.900a2.700 2.700 0 1 1 3.200 0H16.800a2.200 2.200 0 0 1 2.200 2.200V15.400a2.700 2.700 0 1 1 0 3.200V22.300a2.200 2.200 0 0 1-2.200 2.200H13.100a2.700 2.700 0 1 0-3.200 0H6.200A2.200 2.200 0 0 1 4 22.300V18.600a2.700 2.700 0 1 0 0-3.200V11.700a2.200 2.200 0 0 1 2.200-2.200z"
        fill="#daa84a"
      />
      <path
        d="M9.300 6.700a2.300 2.300 0 0 1 3.100-1.700"
        stroke="#f7e6ba"
        strokeWidth="1.500"
      />
    </>
  ),
  endgames: (
    <>
      <circle cx="14" cy="14" r="12" fill="#4f8ba3" />
      <path
        d="M14 4.600v4.800M11.700 6.900h4.600"
        stroke="#f6efe0"
        strokeWidth="1.900"
      />
      <path
        d="M9.200 21.300h9.600l-1.100-2.100c1.900-1.300 3-3.100 3-4.900 0-2.200-1.700-3.700-3.600-3.700-1.300 0-2.400.6-3.100 1.600-.7-1-1.800-1.600-3.100-1.600-1.900 0-3.600 1.500-3.600 3.700 0 1.800 1.100 3.600 3 4.900z"
        fill="#f6efe0"
      />
      <rect
        x="8.300"
        y="21"
        width="11.400"
        height="2.500"
        rx="1.250"
        fill="#e0d2b7"
      />
    </>
  ),
  review: (
    <>
      <rect x="3" y="3.5" width="18" height="21" rx="3.4" fill="#e9edde" />
      <path d="M7 9.2h10M7 13h6" stroke="#9ba48f" strokeWidth="2" />
      <circle cx="19" cy="19" r="7.3" fill="#81b24e" />
      <path
        d="M19 14.6l1.35 2.8 3.05.4-2.2 2.1.5 3-2.7-1.4-2.7 1.4.5-3-2.2-2.1 3.05-.4z"
        fill="#fff"
      />
    </>
  ),
  bots: (
    <>
      <path d="M14 2.6v4" stroke="#95b7d2" strokeWidth="2" />
      <circle cx="14" cy="3" r="2" fill="#edbe47" />
      <rect x="1.6" y="12" width="4" height="7.5" rx="2" fill="#6587a2" />
      <rect x="22.4" y="12" width="4" height="7.5" rx="2" fill="#6587a2" />
      <rect x="4" y="6.4" width="20" height="18" rx="5.4" fill="#95b7d2" />
      <rect x="7" y="10.2" width="14" height="7.6" rx="3.8" fill="#22313b" />
      <circle cx="11" cy="14" r="1.9" fill="#a7eed6" />
      <circle cx="17" cy="14" r="1.9" fill="#a7eed6" />
      <path d="M11 21h6" stroke="#52718b" strokeWidth="2" />
    </>
  ),
  openings: (
    <>
      <path
        d="M14 7.4C10.800 5 6.800 4.200 2.600 4.700v17.200c4.200-.5 8.200.3 11.400 2.700 3.200-2.400 7.200-3.200 11.400-2.700V4.700C21.200 4.200 17.200 5 14 7.400z"
        fill="#a37349"
      />
      <path
        d="M13.200 8.100C10.800 6.300 7.800 5.600 4.600 5.800v13.900c3.200-.2 6.200.5 8.600 2.200zM14.800 8.100c2.400-1.800 5.400-2.500 8.600-2.300v13.900c-3.200-.2-6.200.5-8.600 2.200z"
        fill="#f6efe0"
      />
      <path
        d="M19 8.600a1.900 1.900 0 0 1 1 3.500c.1 1.700.7 2.600 1.600 3.500h-5.200c.9-.9 1.500-1.800 1.600-3.500a1.900 1.900 0 0 1 1-3.500z"
        fill="#584434"
      />
      <path
        d="M7 10.200h3.600M7 13.200h3.600"
        stroke="#c6b495"
        strokeWidth="1.5"
      />
    </>
  ),
  analysis: (
    <>
      <path d="M17.600 17.600l7 7" stroke="#c28d56" strokeWidth="4.600" />
      <circle cx="11.800" cy="11.800" r="9.300" fill="#e0e7e9" />
      <circle cx="11.800" cy="11.800" r="6.900" fill="#487fa0" />
      <path
        d="M7.700 13.700l2.700-2.900 2.200 1.700 3.300-3.800"
        fill="none"
        stroke="#fff"
        strokeWidth="2"
      />
    </>
  ),
  library: (
    <>
      <rect x="3" y="18" width="21" height="6" rx="1.600" fill="#be584a" />
      <path d="M8 18.200h13.500v5.600H8z" fill="#f6efe0" />
      <rect
        x="4.600"
        y="11.200"
        width="20"
        height="6"
        rx="1.600"
        fill="#558e6f"
      />
      <path d="M6 11.400h12.600V17H6z" fill="#f6efe0" />
      <rect
        x="2.600"
        y="4.400"
        width="20"
        height="6"
        rx="1.600"
        fill="#daa84a"
      />
      <path d="M7.600 4.600h12.600v5.600H7.600z" fill="#f6efe0" />
    </>
  ),
  insights: (
    <>
      <rect
        x="2.600"
        y="3"
        width="22.800"
        height="22"
        rx="4.600"
        fill="#5d5a8c"
      />
      <path
        d="M7.400 20v-4.600M12 20v-7.400M16.600 20v-5.600M21 20V9.800"
        stroke="#cfcbf0"
        strokeWidth="2.700"
      />
      <path
        d="M6.600 11.600 11.600 7.800l4.800 2.400 5-4.400"
        stroke="#edbe47"
        strokeWidth="2"
      />
    </>
  ),
  mistakes: (
    <>
      <circle cx="12.600" cy="15.400" r="10.400" fill="#d45449" />
      <circle cx="12.600" cy="15.400" r="7.300" fill="#faf3e8" />
      <circle cx="12.600" cy="15.400" r="4.200" fill="#d45449" />
      <path d="M12.600 15.400l8.200-8.200" stroke="#3d3a35" strokeWidth="2" />
      <path
        d="M19.200 8.800l.3-4.200 3.200-3 .5 3.200 3.200.5-3 3.200z"
        fill="#edbe47"
      />
    </>
  ),
};
export function RoomIcon({ name }: { name: keyof typeof art }) {
  return (
    <svg
      className="room-icon"
      viewBox="0 0 28 28"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {art[name]}
    </svg>
  );
}
