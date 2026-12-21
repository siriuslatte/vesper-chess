// Opening courses. The texts are written for Vesper. Named lines come from
// the CC0 chess-openings data and are picked by scripts/build-openings.ts.
export type Course = {
  id: string;
  name: string;
  side: "white" | "black";
  level: "Easy" | "Medium" | "Hard";
  /** Moves every line of the course starts with. */
  root: string;
  /** Opening names that belong to the course. */
  match: string[];
  idea: string;
  plans: string[];
  /** Reasons for key moves, by the moves played so far. */
  notes: Record<string, string>;
};
export const courses: Course[] = [
  {
    id: "italian",
    name: "Italian Game",
    side: "white",
    level: "Easy",
    root: "e4 e5 Nf3 Nc6 Bc4",
    match: ["Italian Game"],
    idea: "Bring the pieces out fast and point the bishop at f7, the one square near Black's king that only the king defends.",
    plans: [
      "Castle early, then prepare d4 with c3.",
      "Look for Ng5 or Bxf7+ whenever f7 loses a defender.",
      "In quiet lines, bring the b1 knight over to g3 and play on the kingside.",
    ],
    notes: {
      "e4 e5 Nf3":
        "The knight attacks e5 right away, so Black has to react before doing anything else.",
      "e4 e5 Nf3 Nc6 Bc4":
        "The bishop looks straight at f7. Many quick wins in this opening come from that square.",
      "e4 e5 Nf3 Nc6 Bc4 Bc5 c3":
        "This prepares d4. If Black takes there, the c-pawn recaptures and White owns the center.",
      "e4 e5 Nf3 Nc6 Bc4 Bc5 b4":
        "The Evans Gambit. White gives a pawn to win time against the bishop and open the center.",
      "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5":
        "Two pieces now hit f7. Black must block the bishop with d5, or lose material.",
      "e4 e5 Nf3 Nc6 Bc4 Nf6 d3":
        "A patient choice. White protects e4 and keeps every plan available.",
      "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5":
        "Black leaves the pawn and chases the bishop. The lost pawn buys quick development.",
    },
  },
  {
    id: "ruy",
    name: "Ruy Lopez",
    side: "white",
    level: "Medium",
    root: "e4 e5 Nf3 Nc6 Bb5",
    match: ["Ruy Lopez"],
    idea: "Put lasting pressure on the knight that defends e5. White builds slowly and keeps more space for a long game.",
    plans: [
      "Castle, put a rook on e1 and support the center with c3 and d4.",
      "Keep the light-squared bishop. It becomes a strong attacker from c2.",
      "Send the b1 knight on a trip: d2, f1, then g3 or e3.",
    ],
    notes: {
      "e4 e5 Nf3 Nc6 Bb5":
        "The bishop leans on the defender of e5. The threat is small now and grows as the game goes on.",
      "e4 e5 Nf3 Nc6 Bb5 a6":
        "Black asks the bishop what it wants. Taking on c6 does not win e5, because Qd4 gets the pawn back.",
      "e4 e5 Nf3 Nc6 Bb5 a6 Ba4":
        "White keeps the pressure and the good bishop.",
      "e4 e5 Nf3 Nc6 Bb5 a6 Bxc6":
        "The Exchange. White damages Black's pawns and aims for an endgame with a healthy kingside majority.",
      "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O":
        "The e4 pawn can be taken, but a rook on e1 wins it back with a lead in development.",
      "e4 e5 Nf3 Nc6 Bb5 Nf6":
        "The Berlin. Black hits e4 at once and is happy to trade queens early for a very solid game.",
    },
  },
  {
    id: "scotch",
    name: "Scotch Game",
    side: "white",
    level: "Easy",
    root: "e4 e5 Nf3 Nc6 d4",
    match: ["Scotch Game"],
    idea: "Open the center on move three. There is less theory than in other king's pawn games, and the pieces get active at once.",
    plans: [
      "Use the open d-file and the strong square on d4.",
      "Develop quickly. Open positions reward the side with more pieces out.",
      "When Black's pawns get doubled on the c-file, attack them in the endgame.",
    ],
    notes: {
      "e4 e5 Nf3 Nc6 d4":
        "White opens the center before Black is ready to hold it closed.",
      "e4 e5 Nf3 Nc6 d4 exd4 Nxd4":
        "The knight stands well in the middle and can be traded only on White's terms.",
      "e4 e5 Nf3 Nc6 d4 exd4 Bc4":
        "The Scotch Gambit. White lets the pawn go and points at f7.",
      "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5":
        "Black hits the knight on d4 and develops at the same time.",
      "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6":
        "Black attacks e4. White usually trades on c6 and gains space with e5.",
    },
  },
  {
    id: "vienna",
    name: "Vienna Game",
    side: "white",
    level: "Easy",
    root: "e4 e5 Nc3",
    match: ["Vienna Game", "Vienna Gambit"],
    idea: "Protect e4 first and keep the f-pawn free to run. It often becomes a better version of the King's Gambit.",
    plans: [
      "Push f4 when it opens the f-file toward Black's king.",
      "Bring the bishop to c4 and the queen to f3 or h5.",
      "If Black plays slowly, take the center with d3 and f5.",
    ],
    notes: {
      "e4 e5 Nc3": "The knight guards e4 and d5, and leaves the f-pawn free.",
      "e4 e5 Nc3 Nf6 f4":
        "The main idea. If Black takes on f4, e5 chases the knight back home.",
      "e4 e5 Nc3 Nf6 f4 d5":
        "The best answer. Black strikes in the center instead of grabbing the pawn.",
      "e4 e5 Nc3 Nf6 Bc4":
        "White aims at f7 and waits with f4 for a better moment.",
    },
  },
  {
    id: "kings-gambit",
    name: "King's Gambit",
    side: "white",
    level: "Hard",
    root: "e4 e5 f4",
    match: [
      "King's Gambit",
      "King's Gambit Accepted",
      "King's Gambit Declined",
    ],
    idea: "Offer a pawn on move two to pull Black's center pawn away and open the f-file. Fun, sharp and risky for both sides.",
    plans: [
      "Take the center with d4 and win the f4 pawn back later.",
      "Castle so the rook lands on the open f-file.",
      "Keep attacking. If the game slows down, the missing pawn starts to count.",
    ],
    notes: {
      "e4 e5 f4":
        "White offers a pawn. If it is taken, d4 comes with a big center.",
      "e4 e5 f4 exf4 Nf3":
        "This stops Qh4+, which would otherwise be very annoying.",
      "e4 e5 f4 exf4 Nf3 g5":
        "Black holds the extra pawn, but the kingside pawns get loose.",
      "e4 e5 f4 exf4 Nf3 d5": "Black gives the pawn back to free the pieces.",
      "e4 e5 f4 Bc5":
        "Black declines. Now fxe5 would be a mistake, because Qh4+ wins.",
    },
  },
  {
    id: "open-sicilian",
    name: "Open Sicilian",
    side: "white",
    level: "Hard",
    root: "e4 c5 Nf3",
    match: ["Sicilian Defense"],
    idea: "Trade the d-pawn for Black's c-pawn. White gets faster development and attacks. Black gets an extra center pawn and the c-file.",
    plans: [
      "Attack on the kingside with f3, g4 and h4, or with f4 and f5.",
      "Use the d5 square whenever Black has played e5.",
      "Do not wait. In the endgame Black's extra center pawn is useful.",
    ],
    notes: {
      "e4 c5 Nf3":
        "White prepares d4 without letting the queen get dragged out.",
      "e4 c5 Nf3 d6 d4": "White opens the game while ahead in development.",
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3":
        "Protecting e4 with a useful developing move.",
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6":
        "The Najdorf. The little pawn move stops pieces from landing on b5 and prepares b5.",
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6":
        "The Dragon. The bishop on g7 will look all the way down to b2.",
    },
  },
  {
    id: "alapin",
    name: "Alapin against the Sicilian",
    side: "white",
    level: "Easy",
    root: "e4 c5 c3",
    match: ["Sicilian Defense: Alapin", "Sicilian Defense"],
    idea: "Prepare d4 so a pawn can recapture. White gets a classical center and skips most of the Sicilian theory.",
    plans: [
      "Play d4 and take back with the c-pawn.",
      "Develop naturally: knight to f3, bishop to d3 or c4, then castle.",
      "With an isolated d-pawn, use the open lines and aim at the king.",
    ],
    notes: {
      "e4 c5 c3":
        "Simple and sound. The next move is d4 with two pawns side by side.",
      "e4 c5 c3 d5":
        "Black hits the center before it is built. The knight can't come to c3 to chase the queen.",
      "e4 c5 c3 Nf6": "Black invites e5, then plans to attack that pawn.",
    },
  },
  {
    id: "french-white",
    name: "Against the French",
    side: "white",
    level: "Medium",
    root: "e4 e6 d4 d5",
    match: ["French Defense"],
    idea: "Use your extra space. Black's light-squared bishop is stuck behind its own pawns, so keep it there.",
    plans: [
      "Support the pawn chain and play on the kingside, where you have more room.",
      "Expect c5 and f6. Those are the moves Black needs.",
      "Trade the dark-squared bishops when you can. Black's dark squares get weak.",
    ],
    notes: {
      "e4 e6 d4": "White takes the whole center, since Black allowed it.",
      "e4 e6 d4 d5 e5":
        "The Advance. White gains space and locks in Black's bishop on c8.",
      "e4 e6 d4 d5 Nc3":
        "The most ambitious move. It protects e4 and keeps all the tension.",
      "e4 e6 d4 d5 Nd2":
        "The Tarrasch. The knight can't be pinned here, at the price of blocking the bishop for a while.",
      "e4 e6 d4 d5 e5 c5":
        "Black attacks the base of the pawn chain, which is always the right place to hit it.",
    },
  },
  {
    id: "caro-white",
    name: "Against the Caro-Kann",
    side: "white",
    level: "Medium",
    root: "e4 c6 d4 d5",
    match: ["Caro-Kann Defense"],
    idea: "Black is solid but a little slow. Take space or develop quickly before the position settles down.",
    plans: [
      "In the Advance, chase the bishop on f5 and gain space on the kingside.",
      "In the main line, place the pieces well and castle on either side.",
      "Look for c4 to open the center when you are ahead in development.",
    ],
    notes: {
      "e4 c6 d4 d5 e5":
        "White gains space. Unlike in the French, Black's bishop gets out to f5.",
      "e4 c6 d4 d5 exd5 cxd5 c4":
        "The Panov. White opens the game and accepts an isolated pawn for active pieces.",
      "e4 c6 d4 d5 Nc3 dxe4 Nxe4":
        "White has an easy game with more space and free development.",
      "e4 c6 d4 d5 e5 Bf5":
        "The bishop leaves before e6 would lock it in. That is the whole point of the Caro-Kann.",
    },
  },
  {
    id: "queens-gambit",
    name: "Queen's Gambit",
    side: "white",
    level: "Medium",
    root: "d4 d5 c4",
    match: [
      "Queen's Gambit Declined",
      "Queen's Gambit Accepted",
      "Queen's Gambit",
      "Slav Defense",
      "Semi-Slav Defense",
      "Tarrasch Defense",
    ],
    idea: "Offer the c-pawn to pull Black's d-pawn away from the center. It isn't a real gambit, because the pawn is easy to win back.",
    plans: [
      "Pin the knight on f6 and add pressure on d5.",
      "Play the minority attack: push b4 and b5 to weaken Black's queenside.",
      "Prepare e4 to open the center once your pieces are ready.",
    ],
    notes: {
      "d4 d5 c4":
        "White attacks d5 from the side. If Black takes, e4 or e3 wins the pawn back.",
      "d4 d5 c4 e6":
        "Black holds the center firmly, but shuts in the light-squared bishop.",
      "d4 d5 c4 c6":
        "The Slav. Black supports d5 and keeps the bishop's path open.",
      "d4 d5 c4 dxc4":
        "Black takes, planning to use the time White spends on winning the pawn back.",
      "d4 d5 c4 e6 Nc3 Nf6 Bg5":
        "The pin makes the defender of d5 less reliable.",
      "d4 d5 c4 e6 Nc3 Nf6 cxd5":
        "The Exchange. White fixes the pawn structure and gets the minority attack.",
    },
  },
  {
    id: "london",
    name: "London System",
    side: "white",
    level: "Easy",
    root: "d4",
    match: [
      "Queen's Pawn Game: London System",
      "Indian Defense: London System",
      "London System",
      "Queen's Pawn Game: Accelerated London System",
    ],
    idea: "Set up the same way against almost anything: bishop to f4, pawns on d4, e3 and c3, then attack. Easy to learn and hard to break.",
    plans: [
      "Put the knight on e5 and support it with f4.",
      "Point the bishop from d3 at h7 and bring the queen to f3 or h5.",
      "If Black attacks b2 with the queen, answer with Qb3 or Nc3.",
    ],
    notes: {
      "d4 d5 Bf4":
        "The bishop comes out before e3 closes its door. That is the reason for this move order.",
      "d4 d5 Nf3 Nf6 Bf4": "The bishop comes out before e3 closes its door.",
      "d4 Nf6 Nf3 e6 Bf4": "The same setup works against nearly every defense.",
    },
  },
  {
    id: "catalan",
    name: "Catalan Opening",
    side: "white",
    level: "Hard",
    root: "d4 Nf6 c4 e6 g3",
    match: ["Catalan Opening"],
    idea: "Mix the Queen's Gambit with a bishop on g2. That bishop presses on the long diagonal for the whole game.",
    plans: [
      "Win the c4 pawn back with Qa4 or Ne5 if Black takes it.",
      "Keep the long diagonal open and put pressure on b7.",
      "Play e4 when Black has no good way to stop it.",
    ],
    notes: {
      "d4 Nf6 c4 e6 g3":
        "White prepares the bishop that gives this opening its character.",
      "d4 Nf6 c4 e6 g3 d5 Bg2": "The bishop looks at d5 and, behind it, at b7.",
      "d4 Nf6 c4 e6 g3 d5 Bg2 dxc4":
        "Black takes the pawn, and the long diagonal opens for White's bishop.",
    },
  },
  {
    id: "english",
    name: "English Opening",
    side: "white",
    level: "Medium",
    root: "c4",
    match: ["English Opening"],
    idea: "Control d5 from the side and keep the center flexible. White often plays a Sicilian with an extra move.",
    plans: [
      "Put the bishop on g2 and press on d5 and the queenside.",
      "Expand with Rb1 and b4.",
      "Switch to d4 when it gives a good Queen's Gambit.",
    ],
    notes: {
      c4: "White watches d5 without showing a center pawn yet.",
      "c4 e5": "A Sicilian with colors reversed. White has the extra tempo.",
      "c4 e5 Nc3 Nf6 g3": "The bishop will join the fight for d5.",
    },
  },
  {
    id: "najdorf",
    name: "Sicilian Najdorf",
    side: "black",
    level: "Hard",
    root: "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6",
    match: ["Sicilian Defense: Najdorf"],
    idea: "Fight for a win with Black from the start. The move a6 keeps White's pieces out of b5 and prepares queenside play.",
    plans: [
      "Push b5 and use the half-open c-file.",
      "Choose between e5, gaining space, and e6, staying compact.",
      "Strike with d5 when White's attack gets slow.",
    ],
    notes: {
      "e4 c5":
        "Black fights for d4 with a wing pawn, so the game is unbalanced from move one.",
      "e4 c5 Nf3 d6 d4 cxd4":
        "Black trades a wing pawn for a center pawn, which pays off later.",
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6":
        "Hitting e4 forces Nc3, which blocks White's c-pawn.",
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6":
        "No piece may land on b5 now, and b5 itself is coming.",
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5":
        "Black pushes the knight back and takes space. The d6 pawn needs care, but the pieces cover it.",
    },
  },
  {
    id: "dragon",
    name: "Sicilian Dragon",
    side: "black",
    level: "Hard",
    root: "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6",
    match: ["Sicilian Defense: Dragon"],
    idea: "Put the bishop on g7 and let it rake the long diagonal. Both sides often attack the enemy king at full speed.",
    plans: [
      "Use the c-file with a rook on c8 and a knight on c4.",
      "Be ready to give a rook for the knight on c3 to break open White's king.",
      "Answer h4 with h5 when it slows the attack down.",
    ],
    notes: {
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6":
        "The bishop will be at its best on g7.",
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7":
        "Careful with the order: Ng4 here would run into Bb5+.",
      "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3":
        "White stops Ng4 and prepares to castle long and attack with pawns.",
    },
  },
  {
    id: "french",
    name: "French Defense",
    side: "black",
    level: "Medium",
    root: "e4 e6",
    match: ["French Defense"],
    idea: "Let White build a center, then attack it. Black gets a sturdy position and clear targets on d4.",
    plans: [
      "Hit the center with c5 and then f6.",
      "Bring the queen to b6 and a knight to c6 to press on d4.",
      "Find a job for the light-squared bishop, through d7 or b6 and a6.",
    ],
    notes: {
      "e4 e6": "Black prepares d5 and will recapture with a pawn.",
      "e4 e6 d4 d5": "Now White has to decide what to do with e4.",
      "e4 e6 d4 d5 e5 c5": "Attack a pawn chain at its base. Here that is d4.",
      "e4 e6 d4 d5 Nc3 Bb4":
        "The Winawer. The pin puts e4 in danger and leads to sharp play.",
      "e4 e6 d4 d5 Nc3 Nf6":
        "The classical way. Black asks White to push or to pin.",
    },
  },
  {
    id: "caro",
    name: "Caro-Kann Defense",
    side: "black",
    level: "Easy",
    root: "e4 c6",
    match: ["Caro-Kann Defense"],
    idea: "Support d5 without trapping the light-squared bishop. Black gets a sound structure and good endgames.",
    plans: [
      "Get the bishop out to f5 or g4 before playing e6.",
      "Break with c5 against White's center.",
      "Trade pieces when you can. Your pawns are healthier in the endgame.",
    ],
    notes: {
      "e4 c6": "The pawn supports d5 and leaves the bishop on c8 free.",
      "e4 c6 d4 d5": "Black challenges e4 right away.",
      "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5":
        "The bishop comes out with a gain of time against the knight.",
      "e4 c6 d4 d5 e5 Bf5":
        "Out first, then e6. The bishop would be stuck the other way round.",
      "e4 c6 d4 d5 exd5 cxd5":
        "Black takes back toward the center and keeps a solid shape.",
    },
  },
  {
    id: "scandinavian",
    name: "Scandinavian Defense",
    side: "black",
    level: "Easy",
    root: "e4 d5",
    match: ["Scandinavian Defense"],
    idea: "Challenge e4 on move one. White has few ways to avoid it, so you get your own kind of game every time.",
    plans: [
      "Set up with c6, Bf5 and e6. It looks like a Caro-Kann.",
      "Keep the queen safe on a5 or d6 and don't move it again without a reason.",
      "Castle on either side, depending on where White attacks.",
    ],
    notes: {
      "e4 d5": "Black opens the center before White can build anything.",
      "e4 d5 exd5 Qxd5 Nc3 Qa5":
        "The queen steps away and stays active, pinning ideas on c3.",
      "e4 d5 exd5 Nf6":
        "Black wants to take back with the knight and keep the queen at home.",
      "e4 d5 exd5 Qxd5 Nc3":
        "White gains time by attacking the queen. That is the price Black pays.",
    },
  },
  {
    id: "petrov",
    name: "Petrov's Defense",
    side: "black",
    level: "Medium",
    root: "e4 e5 Nf3 Nf6",
    match: ["Petrov's Defense", "Russian Game"],
    idea: "Answer an attack with an attack. Black hits e4 instead of defending e5 and reaches balanced, open positions.",
    plans: [
      "Remember the order: after Nxe5, play d6 first and only then take on e4.",
      "Hold the knight on e4 with d5, or bring it back calmly.",
      "Develop fast and use the open e-file.",
    ],
    notes: {
      "e4 e5 Nf3 Nf6": "Black copies the attack instead of defending.",
      "e4 e5 Nf3 Nf6 Nxe5 d6":
        "Important. Taking on e4 at once loses material to Qe2.",
      "e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4": "Now the pawn can be taken safely.",
    },
  },
  {
    id: "pirc",
    name: "Pirc Defense",
    side: "black",
    level: "Medium",
    root: "e4 d6 d4 Nf6",
    match: ["Pirc Defense"],
    idea: "Let White take the center with pawns and then pick at it with pieces. Flexible, and good for playing to win.",
    plans: [
      "Castle quickly, then strike with e5 or c5.",
      "Press on d4 with the bishop on g7 and a knight on c6.",
      "Expand with c6 and b5 if White castles long.",
    ],
    notes: {
      "e4 d6 d4 Nf6 Nc3 g6":
        "The bishop goes to g7, where it watches White's center.",
      "e4 d6 d4 Nf6 Nc3 g6 f4":
        "The most aggressive setup. White wants e5, so Black must react in time.",
    },
  },
  {
    id: "kings-indian",
    name: "King's Indian Defense",
    side: "black",
    level: "Hard",
    root: "d4 Nf6 c4 g6",
    match: ["King's Indian Defense"],
    idea: "Give White the center, castle, and hit back with e5. Then race: White plays on the queenside, you go for the king.",
    plans: [
      "Play e5. If White closes with d5, move the knight and push f5.",
      "Attack the king with f4, g5 and g4.",
      "Keep the dark-squared bishop. It is the heart of the position.",
    ],
    notes: {
      "d4 Nf6 c4 g6 Nc3 Bg7": "The bishop aims at d4 and will support e5.",
      "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6": "Stops e5 and prepares Black's own e5.",
      "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5":
        "The key move. If White takes twice on e5, Nxe4 wins the pawn back.",
    },
  },
  {
    id: "nimzo",
    name: "Nimzo-Indian Defense",
    side: "black",
    level: "Medium",
    root: "d4 Nf6 c4 e6 Nc3 Bb4",
    match: ["Nimzo-Indian Defense"],
    idea: "Pin the knight to stop e4. You may give up a bishop to damage White's pawns and then play against them.",
    plans: [
      "After trading on c3, block the pawns with d6 and c5, then attack c4.",
      "Control e4 with pieces: b6, Bb7 and Ne4.",
      "Open the center if White loses time with a3 or Qc2.",
    ],
    notes: {
      "d4 Nf6 c4 e6 Nc3 Bb4": "The pin takes away White's control of e4.",
      "d4 Nf6 c4 e6 Nc3 Bb4 e3":
        "White develops calmly and is ready to castle.",
      "d4 Nf6 c4 e6 Nc3 Bb4 Qc2":
        "White wants to take back on c3 with the queen and keep the pawns healthy.",
      "d4 Nf6 c4 e6 Nc3 Bb4 a3 Bxc3+":
        "Black gives the bishop and gets a lasting target on c4.",
    },
  },
  {
    id: "qgd",
    name: "Queen's Gambit Declined",
    side: "black",
    level: "Easy",
    root: "d4 d5 c4 e6",
    match: ["Queen's Gambit Declined"],
    idea: "Hold the center with pawns on d5 and e6, develop, castle, and free yourself with c5. Trusted at every level.",
    plans: [
      "Play c5 or e5 at the right moment to free the position.",
      "Trade a pair of minor pieces. It eases the lack of space.",
      "Solve the light-squared bishop with b6, or dxc4 and b5.",
    ],
    notes: {
      "d4 d5 c4 e6": "Black keeps a pawn on d5 whatever happens.",
      "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7": "Breaks the pin and prepares to castle.",
      "d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5":
        "Taking with the pawn opens the bishop's diagonal at last.",
    },
  },
  {
    id: "slav",
    name: "Slav Defense",
    side: "black",
    level: "Medium",
    root: "d4 d5 c4 c6",
    match: ["Slav Defense", "Semi-Slav Defense"],
    idea: "Support d5 with the c-pawn so the light-squared bishop can still come out. Sound, with active chances.",
    plans: [
      "Take on c4 and develop the bishop to f5 while White wins the pawn back.",
      "Choose e6 for the Semi-Slav when you want a sharper fight.",
      "Break with c5 or e5 once you are developed.",
    ],
    notes: {
      "d4 d5 c4 c6":
        "The center is supported and the bishop on c8 still has a way out.",
      "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4":
        "Black takes now and will hold b5 for a moment. White needs a4.",
      "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5":
        "The bishop comes out before e6, and it watches e4.",
      "d4 d5 c4 c6 Nf3 Nf6 Nc3 e6":
        "The Semi-Slav. Very solid, and ready to grab c4 and expand with b5.",
    },
  },
  {
    id: "grunfeld",
    name: "Grünfeld Defense",
    side: "black",
    level: "Hard",
    root: "d4 Nf6 c4 g6 Nc3 d5",
    match: ["Grünfeld Defense"],
    idea: "Let White build a huge center, then tear it down with the g7 bishop, c5 and Nc6.",
    plans: [
      "Aim everything at d4: bishop, knight, c-pawn and a rook on d8.",
      "Trade pieces when d4 becomes weak.",
      "Use your extra queenside pawn in the endgame.",
    ],
    notes: {
      "d4 Nf6 c4 g6 Nc3 d5": "Black invites White to take the center.",
      "d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3":
        "The trade gives White a big center, and gives Black a big target.",
      "d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7":
        "The bishop starts working on d4.",
    },
  },
  {
    id: "dutch",
    name: "Dutch Defense",
    side: "black",
    level: "Medium",
    root: "d4 f5",
    match: ["Dutch Defense"],
    idea: "Take control of e4 and play for an attack on the kingside. Unbalanced from the first move.",
    plans: [
      "In the Stonewall, put pawns on d5, e6 and f5 and a knight on e4.",
      "In the Leningrad, use the g7 bishop and push e5.",
      "Swing the queen to h5 through e8.",
    ],
    notes: {
      "d4 f5": "Black fights for e4 and shows that the kingside will be busy.",
      "d4 f5 g3 Nf6 Bg2 g6":
        "The Leningrad. The bishop from g7 supports the push e5.",
      "d4 f5 g3 Nf6 Bg2 e6":
        "Black can still choose between the Stonewall and the Classical.",
    },
  },
];
