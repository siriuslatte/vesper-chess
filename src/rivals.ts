// Local practice targets. Strength is approximate and depends on the clock.
export const styles = [
  "collector",
  "builder",
  "trickster",
  "racer",
  "guardian",
  "gambiteer",
  "squeezer",
  "hunter",
  "strategist",
  "calculator",
  "echo",
] as const;
export type Rival = {
  id: string;
  name: string;
  elo: number;
  style: (typeof styles)[number];
  role: string;
  tone: string;
  coat: string;
  intro: string;
  plan: string;
  check: string;
  capture: string;
  endgame: string;
  lines: string[];
  /** How it likes to begin with White, and how often it plays each move. */
  first?: Record<string, number>;
  nodes: number;
  /** Plain Stockfish at a limited level. Only strength tests use this. */
  plain?: boolean;
};
export const rivals: Rival[] = [
  {
    id: "otter",
    name: "Pip",
    elo: 450,
    style: "collector",
    role: "The collector",
    tone: "#8cd8d3",
    coat: "#a56c47",
    intro: "Ooh, a free pawn! Wait… was that a trap?",
    plan: "Grabs loose pieces and brings the queen out early. Try setting up a fork.",
    check: "Look, I found a check!",
    capture: "One more for my collection.",
    endgame: "Where did all the pieces go?",
    lines: ["e4 e5 Qh5 Nc6 Bc4", "e4 e5 Nf3 Nc6", "d4 d5 c4 dxc4"],
    first: { e4: 5, d4: 2, a4: 1 },
    nodes: 120000,
  },
  {
    id: "rabbit",
    name: "Clover",
    elo: 650,
    style: "builder",
    role: "The gardener",
    tone: "#dab7e6",
    coat: "#f1e3d3",
    intro: "One little pawn, then another. Watch my garden grow.",
    plan: "Builds a big pawn center but sometimes forgets the pieces behind it.",
    check: "A little nudge for your king.",
    capture: "More room to grow!",
    endgame: "I want to grow a queen.",
    lines: ["d4 d5 e3 Nf6 Bd3", "e4 d5 exd5 Qxd5", "d4 d5 c4 e6"],
    first: { d4: 4, e4: 3, c4: 1 },
    nodes: 120000,
  },
  {
    id: "raccoon",
    name: "Ziggy",
    elo: 850,
    style: "trickster",
    role: "The prankster",
    tone: "#acbbf4",
    coat: "#757e92",
    intro: "My knights have been practicing their jumps. Mind your queen.",
    plan: "Hunts for knight forks and sneaky checks. Keep an eye on loose pieces.",
    check: "Surprise! Your move.",
    capture: "Did you see that coming?",
    endgame: "Still time for one more trick.",
    lines: ["Nf3 d5 Nc3", "e4 e5 Nf3 Nf6", "d4 Nf6 c4 Nc6"],
    first: { Nf3: 4, Nc3: 3, e4: 1 },
    nodes: 120000,
  },
  {
    id: "cat",
    name: "Saffron",
    elo: 1100,
    style: "racer",
    role: "The sprinter",
    tone: "#f1c781",
    coat: "#d88f4a",
    intro: "My bishops are getting restless. Let’s open this up.",
    plan: "Develops fast and aims bishops at the king. Trade off the attackers.",
    check: "A little faster, please!",
    capture: "That clears the runway.",
    endgame: "Let’s race those pawns.",
    lines: ["e4 e5 Bc4 Nf6 d3", "e4 e5 Nf3 Nc6 Bc4 Bc5", "d4 d5 c4 Nc6"],
    first: { e4: 6, d4: 2 },
    nodes: 200000,
  },
  {
    id: "bear",
    name: "Bram",
    elo: 1320,
    style: "guardian",
    role: "The keeper",
    tone: "#acd5a7",
    coat: "#8e654d",
    intro: "I like a safe king and a warm cup of tea. Take your time.",
    plan: "Castles early and plays solid defenses. Try opening a second front.",
    check: "A quiet moment for me, at least.",
    capture: "That was a little too close to home.",
    endgame: "Fewer pieces, fewer worries.",
    lines: ["d4 d5 Nf3 Nf6 Bf4", "e4 c6 d4 d5", "d4 d5 c4 e6"],
    first: { d4: 5, Nf3: 2, e3: 1 },
    nodes: 250000,
  },
  {
    id: "fox",
    name: "Ember",
    elo: 1500,
    style: "gambiteer",
    role: "The daredevil",
    tone: "#f5ab93",
    coat: "#d97346",
    intro: "I’ll trade a pawn for a head start. How about two?",
    plan: "Offers gambits and chases initiative. Return material when it helps you catch up.",
    check: "That’s what I spent the pawn on!",
    capture: "Time to collect a little interest.",
    endgame: "I’m still looking for sparks.",
    lines: [
      "e4 e5 f4",
      "e4 c5 d4 cxd4 c3",
      "e4 e5 Nf3 Nc6 Bc4 Bc5 b4",
      "d4 Nf6 c4 c5 d5 b5",
    ],
    first: { e4: 6, f4: 2, b4: 1 },
    nodes: 300000,
  },
  {
    id: "panda",
    name: "Miso",
    elo: 1700,
    style: "squeezer",
    role: "The minimalist",
    tone: "#addec3",
    coat: "#f3eddd",
    intro: "A pair of rooks is a crowd. Shall we trade?",
    plan: "Seeks exchanges and clean endings. Keep the tension if you need counterplay.",
    check: "Just moving you along.",
    capture: "One less thing to calculate.",
    endgame: "Now we can see the important squares.",
    lines: ["c4 e5 Nc3 Nf6 g3", "e4 e6 d4 d5", "d4 d5 c4 c6"],
    first: { c4: 4, d4: 2, Nf3: 2 },
    nodes: 400000,
  },
  {
    id: "lynx",
    name: "Vega",
    elo: 1900,
    style: "hunter",
    role: "The attacker",
    tone: "#e5b0c3",
    coat: "#d2a271",
    intro: "Your king gets one quiet evening. Tonight isn’t it.",
    plan: "Likes the Sicilian and sharp attacks on the king. Look for a central break.",
    check: "I can see your king from here.",
    capture: "That defender had to go.",
    endgame: "Kings make good hunters too.",
    lines: [
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4",
      "e4 e5 Nf3 Nc6 d4",
      "d4 Nf6 c4 g6 Nc3 Bg7",
    ],
    first: { e4: 6, d4: 2 },
    nodes: 600000,
  },
  {
    id: "koala",
    name: "Indigo",
    elo: 2150,
    style: "strategist",
    role: "The architect",
    tone: "#9fc7ea",
    coat: "#99a7bd",
    intro: "Give me a long diagonal and I’ll show you a plan.",
    plan: "Fianchettoes and builds pressure from a distance. Contest the center.",
    check: "Everything lines up.",
    capture: "That changes the structure.",
    endgame: "Now the king belongs in the center.",
    lines: ["Nf3 d5 g3 Nf6 Bg2", "e4 g6 d4 Bg7", "d4 Nf6 c4 g6 Nc3 d5"],
    first: { Nf3: 4, g3: 2, d4: 2, b3: 1 },
    nodes: 900000,
  },
  {
    id: "wolf",
    name: "Onyx",
    elo: 2500,
    style: "calculator",
    role: "The tactician",
    tone: "#c2b5f3",
    coat: "#5b677f",
    intro: "Before you move, find my strongest reply. I’ll do the same.",
    plan: "Calculates deeply and punishes tactical oversights. Check every forcing reply.",
    check: "Start with the forcing moves.",
    capture: "Count the recaptures.",
    endgame: "A single tempo matters now.",
    lines: [
      "d4 Nf6 c4 e6 Nc3 Bb4 Qc2",
      "d4 d5 c4 e6 Nc3",
      "e4 e5 Nf3 Nc6 Bb5 a6",
      "e4 c5 Nf3 Nc6",
    ],
    first: { d4: 4, e4: 3, c4: 2, Nf3: 1 },
    nodes: 1500000,
  },
];
/**
 * An opponent beside the ladder, always about as strong as the student. Its
 * strength is part of its id, "mirror:1180", so a game that is saved, resumed
 * or reviewed later still knows whom it was played against.
 */
const echo: Rival = {
  id: "mirror",
  name: "Echo",
  elo: 1200,
  style: "echo",
  role: "Your own level",
  tone: "#b7d0d6",
  coat: "#8ba3aa",
  intro: "I play about as well as you do. Annoying, isn’t it?",
  plan: "Grows with you. Win a few and it gets harder.",
  check: "Check. You’d have played it too.",
  capture: "You’d have taken that as well.",
  endgame: "Let’s see which of us knows our endgames.",
  lines: ["e4 e5 Nf3 Nc6 Bc4", "d4 d5 c4 e6", "e4 c5 Nf3 d6"],
  first: { e4: 4, d4: 4, Nf3: 1, c4: 1 },
  nodes: 200000,
};
/** An opponent without the strength some ids carry: "mirror:1180" is "mirror". */
export const kin = (id: string) => id.split(":")[0];
export const isMirror = (id: string | null | undefined) =>
  !!id && kin(id) === echo.id;
/** The opponent at the student's level, within the range of the others. */
export function mirrorAt(level: number): Rival {
  const [low, high] = [rivals[0].elo, rivals.at(-1)!.elo],
    elo = Math.round(Math.max(low, Math.min(high, level)) / 10) * 10;
  return {
    ...echo,
    id: echo.id + ":" + elo,
    elo,
    // It searches as long as the opponent of that strength.
    nodes: rivals.find((b) => b.elo >= elo)!.nodes,
  };
}
/**
 * Strength dial per label. The player model was fitted to Lichess ratings,
 * which run higher than most for the same strength. A plain conversion
 * left the bots bunched together and the upper ones below their labels, so
 * the dial was stretched until matches between them spread out, see docs/engines-and-bots.md.
 */
const scale = [
  [450, 600],
  [650, 850],
  [850, 1120],
  [1100, 1440],
  [1320, 1830],
  [1500, 2060],
  [1700, 2325],
  [1900, 2420],
  [2150, 2565],
  [2500, 3150],
];
export function poolRating(elo: number) {
  let i = 1;
  while (i < scale.length - 1 && elo > scale[i][0]) i++;
  const [[a, x], [b, y]] = [scale[i - 1], scale[i]];
  return x + ((elo - a) * (y - x)) / (b - a);
}
export const rivalById = (id: string) => {
  const level = /^mirror:(\d{3,4})$/.exec(id)?.[1],
    bot = level ? mirrorAt(+level) : rivals.find((b) => b.id === id);
  if (!bot) throw Error("Unknown opponent");
  return bot;
};
export const band = (b: Rival) =>
  b.elo < 800
    ? "Beginner"
    : b.elo < 1200
      ? "Developing"
      : b.elo < 1600
        ? "Club"
        : b.elo < 2000
          ? "Advanced"
          : "Expert";
