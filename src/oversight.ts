// What a beginner does not see. The model in human.ts was fitted to players
// from 1050 up and says little about weaker ones, so below that the easiest
// opponents also overlook things, the way people at that level do: a piece
// that is attacked, a square that is not safe, a guard that walks away, a free
// piece, a mate on the next move. What they do not see does not count when
// they choose. Everything else they judge as before, so no move is random.
import type { Chess } from "chessops/chess";
import { exchange, loose, worth } from "./explain";
import { play } from "./game";
import type { Scored } from "./human";
import { parseSquare } from "chessops/util";

/** From this label on an opponent overlooks nothing here. */
export const SEES = 1100;
/** 1 for the weakest opponent, 0 from `SEES` on. */
export const blindness = (elo: number) =>
  Math.max(0, Math.min(1, (SEES - elo) / 650));
/**
 * How often the weakest opponent overlooks each thing, per turn. A piece that
 * already stands attacked is forgotten more often than one that is just being
 * moved, and hardly anyone misses a recapture. These are reasoned, not
 * measured: scripts/bot-elo.ts tells what they come to.
 */
export const rates = {
  /** A piece of its own that is attacked where it stands. */
  ignored: 0.6,
  /** The piece it moves can be taken on its new square. */
  careless: 0.4,
  /** The move takes a guard away or opens a line. */
  uncovered: 0.65,
  /** Any of these, when it is the queen. */
  queen: 0.25,
  /** Something of the other side is there to be taken. */
  missed: 0.45,
  recapture: 0.12,
  /** A mate on the next move, against it and for it. */
  mated: 0.5,
  mate: 0.45,
};
/** A pawn in the scores of the engine, with a little for what comes with it. */
const PAWN = 115;
const to = (m: string) => parseSquare(m.slice(2, 4))!;

/**
 * The moves as this player sees them this turn. A free piece it misses is not
 * among them, and a danger it misses is not in the scores.
 */
export function overlook(
  elo: number,
  p: Chess,
  last: string,
  scored: Scored[],
  rand: () => number,
): { scored: Scored[]; ignored: Set<number> } {
  const blind = blindness(elo),
    nothing = { scored, ignored: new Set<number>() };
  if (!blind || scored.length < 2) return nothing;
  const slips = (rate: number) => rand() < rate * blind,
    me = p.turn,
    came = last && to(last);

  // What there is to take, square by square.
  const missed = new Set<number>();
  for (const s of p.board[me === "white" ? "black" : "white"]) {
    if (exchange(p, s) < 1) continue;
    const queen = p.board.getRole(s) === "queen";
    if (
      slips(s === came ? rates.recapture : queen ? rates.queen : rates.missed)
    )
      missed.add(s);
  }
  const noMate = slips(rates.mate);
  let seen = scored.filter(
    (x) => !missed.has(to(x.m)) && !(noMate && x.deep >= 1490),
  );
  if (!seen.length) seen = scored;

  const ignored = new Set(
    loose(p, me)
      .filter((x) => slips(x.role === "queen" ? rates.queen : rates.ignored))
      .map((x) => x.s),
  );
  const careless = slips(rates.careless),
    uncovered = slips(rates.uncovered),
    queen = slips(rates.queen),
    mated = slips(rates.mated);
  const top = (k: "glance" | "look" | "deep") =>
      Math.max(...seen.map((x) => x[k])),
    best = { glance: top("glance"), look: top("look"), deep: top("deep") };
  const was = new Set(loose(p, me).map((x) => x.s));
  const out = seen.map((x) => {
    const { m } = x;
    const see = (v: (k: "glance" | "look" | "deep") => number) => ({
      m,
      // Never better than the best move really is.
      glance: Math.max(x.glance, Math.min(best.glance, v("glance"))),
      look: Math.max(x.look, Math.min(best.look, v("look"))),
      deep: Math.max(x.deep, Math.min(best.deep, v("deep"))),
    });
    // Mated on the very next move.
    if (x.deep <= -1490) return mated ? see((k) => best[k] - 60) : x;
    const q = p.clone();
    play(q, m);
    const all = loose(q, me);
    if (!all.length) return x;
    const lost = (list: typeof all) =>
      list.reduce((most, y) => Math.max(most, y.gain), 0);
    const hidden =
      lost(all) -
      lost(
        all.filter((y) =>
          y.s === to(m)
            ? !(worth[y.role] >= 9 ? careless && queen : careless)
            : was.has(y.s)
              ? !ignored.has(y.s)
              : !(worth[y.role] >= 9 ? uncovered && queen : uncovered),
        ),
      );
    return hidden > 0 ? see((k) => x[k] + hidden * PAWN) : x;
  });
  return { scored: out, ignored };
}
/** How many half-moves of an opening a player of this level has seen before. */
export const theory = (elo: number) => 16 - Math.round(12 * blindness(elo));
