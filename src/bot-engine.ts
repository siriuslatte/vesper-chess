import { existsSync } from "node:fs";
import type { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import { makeFen } from "chessops/fen";
import { parseSquare } from "chessops/util";
import { attacks } from "chessops/attacks";
import { Uci, parseInfo } from "./engine";
import { INITIAL_FEN, legal, replay, play, terminal, uci, sans } from "./game";
import { defaults, type Mood, type Paths } from "./shared";
import { features, names, utilities, type Model, type Scored } from "./human";
import { overlook, theory } from "./oversight";
import { poolRating, rivalById, type Rival } from "./rivals";
export type Replies = Record<string, [string, number, number][]>;

export function repertoire(
  b: Rival,
  moves: string[],
  p: Chess,
  rand = Math.random,
) {
  if (moves.length >= 8) return;
  if (!moves.length && b.first) {
    const all = Object.entries(b.first);
    let at = rand() * all.reduce((sum, [, n]) => sum + n, 0);
    const [san] = all.find(([, n]) => (at -= n) <= 0) ?? all[0],
      m = parseSan(p, san);
    return m && uci(p, m);
  }
  const prefix = sans(replay({ fen: INITIAL_FEN, moves: [] }).p, moves);
  const choices = [
    ...new Set(
      b.lines
        .map((line) => line.split(" "))
        .filter(
          (line) =>
            line.length > moves.length && prefix.every((m, i) => line[i] === m),
        )
        .map((line) => line[moves.length]),
    ),
  ];
  if (!choices.length) return;
  // Now and then it answers the first move with something else people play.
  if (moves.length === 1 && rand() < 0.25) return;
  const m = parseSan(
    p,
    p.turn === "white"
      ? choices[0]
      : choices[Math.floor(rand() * choices.length)],
  );
  return m && uci(p, m);
}

// Only use observable board features. For club and stronger bots, a style
// preference may break a close tie but never override a forced mate score.
export function preference(b: Rival, p: Chess, m: string) {
  const at = parseSquare(m.slice(2, 4))!,
    file = at % 8,
    rank = p.turn === "white" ? at >> 3 : 7 - (at >> 3);
  const copy = p.clone(),
    san = play(copy, m),
    piece = copy.board.get(at)!;
  const hit = +san.includes("x"),
    check = +san.includes("+"),
    castle = +san.startsWith("O-");
  const targets = attacks(piece, at, copy.board.occupied).intersect(
    copy.board[copy.turn],
  );
  const fork = +[...targets].filter((s) => copy.board.getRole(s) !== "pawn")
    .length;
  const enemy = copy.board.kingOf(copy.turn)!;
  const near =
    Math.max(
      Math.abs((enemy % 8) - file),
      Math.abs((enemy >> 3) - (at >> 3)),
    ) <= 2;
  const pawn = +(piece.role === "pawn"),
    minor = +(piece.role === "bishop" || piece.role === "knight");
  const center = +(file >= 2 && file <= 5 && rank >= 2 && rank <= 4);
  switch (b.style) {
    case "collector":
      return hit * 4 + +(piece.role === "queen");
    case "builder":
      return pawn * 2 + center * 2;
    case "trickster":
      return +(piece.role === "knight") * 2 + fork * 2 + check;
    case "racer":
      return minor * 2 + +(piece.role === "bishop") + check + center;
    case "guardian":
      return (
        castle * 6 + minor + +(rank < 3) + +(piece.role === "pawn" && file < 5)
      );
    case "gambiteer":
      return check * 3 + +(rank > 3) + center + pawn;
    case "squeezer":
      return hit * (p.board.getRole(at) === piece.role ? 5 : 3) + castle;
    case "hunter":
      return check * 3 + +near * 2 + fork;
    case "strategist":
      return (
        +(piece.role === "bishop") * 2 +
        +([1, 6].includes(file) && rank === 1) * 2 +
        center
      );
    case "calculator":
      return fork + check * 2 + hit;
    case "echo":
      return 0;
  }
}
/** Scores every legal move the way a player of this strength would see it. */
export function chooseReply(
  b: Rival,
  p: Chess,
  last: string,
  all: Scored[],
  model: Model,
  rand = Math.random,
) {
  if (all.length === 1) return all[0].m;
  // From here on only what it notices counts.
  const { scored, ignored } = overlook(b.elo, p, last, all, rand),
    rows = features(p, last, scored);
  // Nobody saves a piece whose danger they have not seen.
  if (ignored.size)
    for (const [i, { m }] of scored.entries()) {
      if (ignored.has(parseSquare(m.slice(0, 2))!))
        rows[i][names.indexOf("escape")] = 0;
      rows[i][names.indexOf("idle")] = 0;
    }
  const elo = poolRating(b.elo),
    top = Math.max(...scored.map((s) => s.deep)),
    // Past the ratings in the data, the strongest bots also choose more firmly.
    firm = 1 + Math.max(0, elo - 2300) / 700,
    plain = utilities(model, rows, elo).map((u) => u * firm);
  const weights = plain.map((u, i) => {
    const { m, deep } = scored[i];
    // Winning chances barely change once a game is won. Players still make
    // progress there, so a faster win has to count for something.
    const finish =
      top >= 600 ? ((deep - top) / (top >= 1100 ? 25 : 180)) * (elo / 1800) : 0;
    return u + finish + 0.09 * preference(b, p, m);
  });
  const best = Math.max(...weights),
    odds = weights.map((w) => Math.exp(w - best));
  let at = rand() * odds.reduce((a, x) => a + x, 0);
  for (const [i, x] of odds.entries()) if ((at -= x) <= 0) return scored[i].m;
  return scored[weights.indexOf(best)].m;
}
/** A move people really play here, as often as they play it. */
export function habit(
  b: Rival,
  p: Chess,
  ply: number,
  replies: Replies,
  rand = Math.random,
) {
  if (ply >= theory(b.elo)) return;
  const node = replies[makeFen(p.toSetup(), { epd: true })];
  if (!node) return;
  // Stronger players avoid openings that score badly.
  const floor = b.elo >= 1900 ? 46 : b.elo >= 1300 ? 42 : 35;
  const good = node.filter(([, , score]) => score >= floor),
    total = good.reduce((s, r) => s + r[1], 0);
  if (total < 60) return;
  let at = rand() * total;
  for (const [san, n] of good)
    if ((at -= n) <= 0) {
      const m = parseSan(p, san);
      return m && uci(p, m);
    }
}

// This process has its own hash table and no review cache. Stockfish always
// analyzes at full strength here. Only the choice afterwards is human.
export class BotSession {
  private engine?: Uci;
  private pending = false;
  constructor(
    private paths: Paths,
    private model: Model,
    private replies: Replies = {},
  ) {}
  close() {
    this.engine?.close("Bot turn canceled");
    this.engine = undefined;
    this.pending = false;
  }
  /** Strength tests pass their own opponent. The app always goes by id. */
  async turn(id: string, moves: string[], b: Rival = rivalById(id)) {
    return (await this.think(id, moves, b)).move;
  }
  /** The move, and how the search behind it saw the position. */
  async think(
    id: string,
    moves: string[],
    b: Rival = rivalById(id),
    /** The longest it may think, in milliseconds. Less in a fast game. */
    time = 1100,
    /** Where the game began, when that was not the usual position. */
    fen = INITIAL_FEN,
  ): Promise<{ move: string; mood?: Mood }> {
    const { p, history } = replay({ fen, moves }),
      usual = fen === INITIAL_FEN;
    if (terminal(p, history)) throw Error("Game already over");
    if (this.pending || this.engine?.key !== id || this.engine.closed)
      this.close();
    const book =
      !b.plain &&
      ((usual && repertoire(b, moves, p)) ||
        habit(b, p, moves.length, this.replies));
    if (book) return { move: book };
    if (!existsSync(this.paths.sf))
      throw Error(
        "Bot play needs the bundled Stockfish executable. Restore the engines folder.",
      );
    const fresh = !this.engine;
    const u = (this.engine ??= new Uci(id, this.paths.sf, false, false));
    this.pending = true;
    try {
      if (fresh) {
        await u.init({ ...defaults, threads: 1, hash: 48 }, this.paths);
        if (!u.options.has("UCI_Elo") || !u.options.has("UCI_LimitStrength"))
          throw Error("Restore bundled Stockfish for bot difficulty controls.");
        await u.wait(
          [
            ...(b.plain
              ? [
                  "setoption name UCI_LimitStrength value true",
                  "setoption name UCI_Elo value " + b.elo,
                ]
              : ["setoption name MultiPV value 220"]),
            "ucinewgame",
            "isready",
          ].join("\n"),
          (s) => s === "readyok",
        );
      }
      let choice = "";
      const depths = new Map<number, Map<string, number>>();
      // A clean start each turn keeps the first glance a real first glance.
      await u.wait(
        (b.plain ? "" : "ucinewgame\n") +
          (usual ? "position startpos" : "position fen " + fen) +
          (moves.length ? " moves " + moves.join(" ") : "") +
          "\ngo nodes " +
          b.nodes +
          (b.plain ? "" : " movetime " + time),
        (s) => {
          if (s.startsWith("bestmove ")) {
            choice = s.split(" ")[1];
            return true;
          }
          const row = s.startsWith("info ") ? parseInfo(s) : undefined;
          if (row) {
            if (!depths.has(row.depth)) depths.set(row.depth, new Map());
            depths
              .get(row.depth)!
              .set(
                row.pv[0],
                row.mate
                  ? Math.sign(row.mate) *
                      (1500 - 10 * Math.min(40, Math.abs(row.mate)))
                  : Math.max(-1200, Math.min(1200, row.cp || 0)),
              );
          }
          return false;
        },
      );
      const all = legal(p);
      if (!all.includes(choice))
        throw Error("Invalid bot response. Retry the move.");
      if (b.plain) return { move: choice };
      const full = [...depths]
        .filter(([, seen]) => seen.size >= all.length)
        .sort((x, y) => x[0] - y[0]);
      if (!full.length) return { move: choice };
      const level = (d: number) =>
        (full.find(([k]) => k >= d) || full.at(-1)!)[1];
      const [glance, look, deep] = [level(1), level(3), full.at(-1)![1]];
      const move = chooseReply(
        b,
        p,
        moves.at(-1) || "",
        all.map((m) => ({
          m,
          glance: glance.get(m)!,
          look: look.get(m)!,
          deep: deep.get(m)!,
        })),
        this.model,
      );
      return {
        move,
        mood: { top: Math.max(...deep.values()), picked: deep.get(move)! },
      };
    } catch (e) {
      if (this.engine === u) this.close();
      throw e;
    } finally {
      if (this.engine === u) this.pending = false;
    }
  }
}
