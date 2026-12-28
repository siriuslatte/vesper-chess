// Lessons and puzzles come from the internet. Nothing is written to disk here:
// an opening goes straight to its lesson and is gone with it, and stash.ts
// keeps a stock of puzzles. Only chess moves, a puzzle level or a lesson position are sent,
// never games, names or ratings of the student. The one exception is a
// chess account the student connects: its public games are asked for by the
// user name they typed in, from the site it belongs to.
import { z } from "zod";
import { parseSan } from "chessops/san";
import { INITIAL_FEN, makeFen, play, position, uci } from "./game";
export type Get = (
  url: string,
  init: {
    signal: AbortSignal;
    cache: "no-store";
    credentials: "omit";
    headers?: Record<string, string>;
  },
) => Promise<Response>;
export const sites = ["chess.com", "lichess"] as const;
export type Site = (typeof sites)[number];
export const speeds = ["bullet", "blitz", "rapid", "daily"] as const;
export type Speed = (typeof speeds)[number];
/** A finished game of a connected account. */
export type Fetched = {
  /** Unique on its site, and part of the game's own PGN. */
  id: string;
  pgn: string;
  white: string;
  black: string;
  /** When it ended, in milliseconds. */
  when: number;
  /** A variant has none. It is not imported and only counts as seen. */
  speed?: Speed;
  /** Accuracy of White and Black as the site worked it out, if it did. */
  theirs?: [number, number];
};
export type Range = { since?: number; until?: number; max: number };
/** A piece of the games an account played before some moment. */
export type Older = {
  games: Fetched[];
  /** Everything from here on has been handed out. */
  at: number;
  /** When the first game may have been played. */
  to: number;
  /** There is nothing before these games. */
  done: boolean;
};
export type Reply = { uci: string; san: string; games: number };
/** What masters played in a position, most popular first. */
export type Node = { total: number; moves: Reply[] };
export type Note = { text: string; page: string };
const count = z.number().int().min(0);
const answer = z.object({
  white: count,
  draws: count,
  black: count,
  moves: z.array(
    z.object({
      uci: z.string().max(5),
      san: z.string().max(10),
      white: count,
      draws: count,
      black: count,
    }),
  ),
});
const pages = z.object({
  query: z.object({
    normalized: z
      .array(z.object({ from: z.string(), to: z.string() }))
      .optional(),
    redirects: z
      .array(z.object({ from: z.string(), to: z.string() }))
      .optional(),
    pages: z.array(
      z.object({
        title: z.string(),
        revisions: z
          .array(
            z.object({
              slots: z.object({ main: z.object({ content: z.string() }) }),
            }),
          )
          .optional(),
      }),
    ),
  }),
});
/** The Wikibooks page about the position after these moves. */
export const pageOf = (sans: string[]) =>
  "Chess Opening Theory/" +
  sans
    .map(
      (s, i) => (i >> 1) + 1 + (i % 2 ? "..." : ". ") + s.replace(/[+#]/g, ""),
    )
    .join("/");
export const linkTo = (page: string) =>
  "https://en.wikibooks.org/wiki/" +
  page.replaceAll(" ", "_").split("/").map(encodeURIComponent).join("/");
/** The first plain sentences of a wiki page, without tables, boards or lists. */
export function lead(wiki: string, own = "", limit = 260): string | undefined {
  let s = wiki
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>/gi, "")
    .replace(/<ref[\s\S]*?<\/ref>/gi, "")
    .replace(/<(table|gallery|math)[\s\S]*?(<\/\1>|$)/gi, "");
  // Templates can hold other templates, so peel them from the inside.
  for (let old = ""; old !== s;) {
    old = s;
    s = s.replace(/\{\{[^{}]*\}\}/g, "");
  }
  s = s
    .replace(/\{\|[\s\S]*?(\n\|\}|$)/g, "")
    .replace(/\[\[(File|Image|Category):[^\]]*\]\]/gi, "")
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1")
    .replace(/\[\[([^\]]*)\]\]/g, (_, x: string) =>
      x
        .replace(/^\/|\/$/g, "")
        .split("/")
        .at(-1)!,
    )
    .replace(/\[https?:\S+ ([^\]]*)\]/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/'{2,}/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&ndash;/g, "–")
    .replace(/&amp;/g, "&");
  let tried = 0;
  for (const raw of s.split("\n")) {
    if (/theory table|references/i.test(raw) && /^=/.test(raw)) return;
    if (/^[\s]*[=*#:;|!{}]/.test(raw)) continue;
    const row = raw.replace(/\s+/g, " ").trim();
    if (row.length < 25) continue;
    // Later paragraphs are about other moves and make no sense on their own.
    if (++tried > 2) return;
    if (
      /^([^A-Z0-9“"]|(Or|And|But|However|Also|Instead|If|Otherwise|Then)\b)/.test(
        row,
      )
    )
      continue;
    const about = row.match(/^(\d+)(\.\.\.|\. ?)([A-Za-z0-9=-]+)/);
    if (
      about &&
      own &&
      clean(about[1] + about[2].trim() + about[3]) !== clean(own)
    )
      continue;
    let out = "";
    // "5. Nf3" and "vs." do not end a sentence.
    for (const part of row.split(
      /(?<=[.!?)])(?<!\d\.)(?<!\b[A-Z]\.)(?<!\b(?:vs|cf|etc|e\.g|i\.e)\.)\s+(?=[A-Z0-9“"])/,
    )) {
      if (!/[.!?]\)?$/.test(part)) break;
      if (out && out.length + part.length > limit) break;
      out += (out ? " " : "") + part;
    }
    if (out.length >= 25 && out.length <= 2 * limit && !/[{}[\]|]/.test(out))
      return out;
  }
}
const clean = (s: string) => s.replace(/[\s+#]/g, "");
export type Puzzle = {
  id: string;
  /** The position before the move that sets the puzzle. */
  fen: string;
  /** That move, then the solution with the replies to it. */
  moves: string[];
  rating: number;
  themes: string[];
  /** How unsure that rating still is. Few plays make it large. */
  rd?: number;
};
export type Verdict = "win" | "draw" | "loss" | "unknown";
/** What the tablebase knows about a position with at most seven pieces. */
export type Table = {
  /** For the side to move. */
  verdict: Verdict;
  /** Plies to mate with best play, when the tablebase has them. */
  dtm: number | null;
  moves: {
    uci: string;
    san: string;
    /** For the side that plays the move. */
    verdict: Verdict;
    /** Plies to mate afterwards, when the tablebase has them. */
    dtm: number | null;
    dtz: number | null;
  }[];
};
const side = z.object({ username: z.string().max(60) });
const month = z.object({
  games: z.array(
    z
      .object({
        uuid: z.string().max(60),
        pgn: z.string().max(400000),
        end_time: z.number(),
        time_class: z.string().max(20),
        rules: z.string().max(30),
        white: side,
        black: side,
        // Only games someone has reviewed on the site carry these.
        accuracies: z
          .object({ white: z.number(), black: z.number() })
          .optional(),
      })
      .or(z.object({}).transform(() => undefined)),
  ),
});
const who = z
  .object({
    user: z.object({ name: z.string().max(60) }).optional(),
    // The site's own computer opponent has a level instead of a name.
    aiLevel: z.number().optional(),
  })
  .optional();
const called = (p: z.infer<typeof who>) =>
  p?.user?.name || (p?.aiLevel ? "Stockfish level " + p.aiLevel : "");
const played = z.object({
  id: z.string().max(20),
  variant: z.string().max(30),
  speed: z.string().max(30),
  lastMoveAt: z.number(),
  pgn: z.string().max(400000),
  players: z.object({ white: who, black: who }),
});
const set = z.object({
  num_rows_total: count,
  rows: z.array(
    z.object({
      row: z.object({
        PuzzleId: z.string().max(12),
        FEN: z.string().max(100),
        Moves: z.string().max(500),
        Rating: z.number(),
        RatingDeviation: z.number().optional(),
        Themes: z.array(z.string().max(40)).nullable(),
      }),
    }),
  ),
});
const single = z.object({
  game: z.object({ pgn: z.string().max(8000) }),
  puzzle: z.object({
    id: z.string().max(12),
    rating: z.number(),
    solution: z.array(z.string().max(5)).min(1).max(60),
    themes: z.array(z.string().max(40)),
  }),
});
const steps = z.number().nullable().optional();
const table = z.object({
  category: z.string().max(20),
  dtm: steps,
  moves: z.array(
    z.object({
      uci: z.string().max(5),
      san: z.string().max(10),
      category: z.string().max(20),
      dtm: steps,
      dtz: steps,
    }),
  ),
});
/** A puzzle whose every move is legal, or nothing. */
export function puzzleOf(
  id: string,
  fen: string,
  moves: string[],
  rating: number,
  themes: string[],
  rd?: number,
): Puzzle | undefined {
  try {
    const p = position(fen);
    if (moves.length < 2 || moves.length % 2) return;
    for (const m of moves) play(p, m);
    return {
      id,
      fen,
      moves,
      rating: Math.round(rating),
      themes,
      ...(rd !== undefined && { rd: Math.round(rd) }),
    };
  } catch {}
}
/** Lichess sends the game up to the puzzle. The last move of it sets the task. */
export function fromGame(
  id: string,
  pgn: string,
  solution: string[],
  rating: number,
  themes: string[],
) {
  try {
    const p = position(INITIAL_FEN),
      sans = pgn.trim().split(/\s+/);
    for (const san of sans.slice(0, -1)) p.play(parseSan(p, san)!);
    const last = parseSan(p, sans.at(-1)!);
    if (!last) return;
    return puzzleOf(
      id,
      makeFen(p.toSetup()),
      [uci(p, last), ...solution],
      rating,
      themes,
    );
  } catch {}
}
const verdictOf = (category: string): Verdict =>
  /^(win|syzygy-win|maybe-win)$/.test(category)
    ? "win"
    : /^(loss|syzygy-loss|maybe-loss)$/.test(category)
      ? "loss"
      : /^(draw|cursed-win|blessed-loss)$/.test(category)
        ? "draw"
        : "unknown";
const turned = (v: Verdict): Verdict =>
  v === "win" ? "loss" : v === "loss" ? "win" : v;
const letters =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
/** Themes frequent enough to be picked out of a hundred puzzles. */
const usual = new Set([
  "",
  "fork",
  "pin",
  "skewer",
  "discoveredAttack",
  "sacrifice",
  "hangingPiece",
  "trappedPiece",
  "attraction",
  "deflection",
  "quietMove",
  "defensiveMove",
  "advancedPawn",
  "kingsideAttack",
  "mateIn2",
  "mateIn3",
  "endgame",
  "middlegame",
  "opening",
  "rookEndgame",
  "pawnEndgame",
]);
const places = {
  masters: "https://explorer.lichess.org/masters",
  books: "https://en.wikibooks.org/w/api.php",
  /** The Lichess puzzle set, free of rights, as a table that can be filtered. */
  puzzles: "https://datasets-server.huggingface.co/filter",
  next: "https://lichess.org/api/puzzle/next",
  tables: "https://tablebase.lichess.ovh/standard",
  /** Public games of a player, by user name. */
  chesscom: "https://api.chess.com/pub",
  lichess: "https://lichess.org/api",
};
const DAY = 86400000;
/** A month of games on Chess.com, from its first moment to the next one. */
type Month = { path: string; from: number; to: number };
/** Puzzles handed out per call. */
const PORTION = 5;
export class Online {
  private turn: Promise<unknown> = Promise.resolve();
  private rest = new Map<string, number>();
  private spare = new Map<string, Puzzle[]>();
  private at: typeof places;
  /** Where the games of an account begin, for the way back through them. */
  private starts = new Map<string, number>();
  private lists = new Map<string, { when: number; months: Month[] }>();
  constructor(
    private get: Get,
    at: Partial<typeof places> = {},
    private random = Math.random,
  ) {
    this.at = { ...places, ...at };
  }
  private async text(
    url: string,
    wait = 9000,
    limit = 4000000,
    headers?: Record<string, string>,
  ) {
    const { host } = new URL(url);
    if (Date.now() < (this.rest.get(host) || 0))
      throw Error("Waiting for the server");
    const r = await this.get(url, {
      signal: AbortSignal.timeout(wait),
      cache: "no-store",
      credentials: "omit",
      ...(headers && { headers }),
    });
    // A minute off when a server says it has had enough.
    if (r.status === 429) this.rest.set(host, Date.now() + 60000);
    if (r.status === 404) throw Error("Not found");
    if (!r.ok) throw Error("The server answered " + r.status);
    const text = await r.text();
    if (text.length > limit) throw Error("Answer too large");
    return text;
  }
  private async json(url: string, wait = 9000, limit = 4000000) {
    return JSON.parse(await this.text(url, wait, limit));
  }
  /** One request at a time, as Lichess asks. */
  private queued<T>(job: () => Promise<T>): Promise<T> {
    const next = this.turn.then(job);
    this.turn = next.catch(() => {});
    return next;
  }
  moves(ucis: string[]): Promise<Node> {
    return this.queued(async () => {
      const a = answer.parse(
        await this.json(
          this.at.masters +
            "?" +
            new URLSearchParams({
              play: ucis.join(","),
              topGames: "0",
              moves: "12",
            }),
        ),
      );
      const games = (x: { white: number; draws: number; black: number }) =>
        x.white + x.draws + x.black;
      return {
        total: games(a),
        moves: a.moves
          .map((m) => ({ uci: m.uci, san: m.san, games: games(m) }))
          .sort((x, y) => y.games - x.games),
      };
    });
  }
  /** What Wikibooks says about each move of the line, in one request. */
  async notes(sans: string[]): Promise<(Note | null)[]> {
    const titles = sans
      .slice(0, 50)
      .map((_, i) => pageOf(sans.slice(0, i + 1)));
    const { query: q } = pages.parse(
      await this.json(
        this.at.books +
          "?" +
          new URLSearchParams({
            action: "query",
            format: "json",
            formatversion: "2",
            redirects: "1",
            prop: "revisions",
            rvprop: "content",
            rvslots: "main",
            titles: titles.join("|"),
          }),
      ),
    );
    const moved = new Map(
      [...(q.normalized || []), ...(q.redirects || [])].map((m) => [
        m.from,
        m.to,
      ]),
    );
    const found = new Map(
      q.pages.map((p) => [p.title, p.revisions?.[0].slots.main.content]),
    );
    return titles.map((t) => {
      for (let i = 0; i < 3 && moved.has(t); i++) t = moved.get(t)!;
      const text = lead(found.get(t) || "", t.split("/").at(-1));
      return text ? { text, page: t } : null;
    });
  }
  private async page(where: string) {
    return set.parse(
      await this.json(
        this.at.puzzles +
          "?" +
          new URLSearchParams({
            dataset: "Lichess/chess-puzzles",
            config: "default",
            split: "train",
            where,
            length: "100",
          }),
        7000,
      ),
    ).rows;
  }
  /**
   * A hundred puzzles close to one level, out of every puzzle in the set.
   * Nothing is left out for being new or seldom played.
   */
  private async near(level: number, theme: string) {
    const lo = Math.round(level - (theme ? 220 : 60)),
      hi = Math.round(level + (theme ? 120 : 60));
    const where = `"Rating">=${lo} AND "Rating"<${hi}`;
    // Puzzle names are random letters, so any place in their order is a
    // random start, and one request brings a hundred different puzzles.
    const letter = () => letters[Math.floor(this.random() * letters.length)];
    const out: Puzzle[] = [],
      tries = theme ? 3 : 2;
    for (let i = 0; i < tries && out.length < 8; i++) {
      // The last try starts at the first name, for levels with few puzzles.
      const from = i < tries - 1 ? letter() + letter() : "";
      const rows = await this.page(
        from ? where + ` AND "PuzzleId">='${from}'` : where,
      );
      for (const { row: r } of rows) {
        const p = puzzleOf(
          r.PuzzleId,
          r.FEN,
          r.Moves.trim().split(/\s+/),
          r.Rating,
          r.Themes || [],
          r.RatingDeviation,
        );
        if (
          p &&
          (!theme || p.themes.includes(theme)) &&
          !out.some((x) => x.id === p.id)
        )
          out.push(p);
      }
    }
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  /** One puzzle from Lichess itself, which knows five levels and every theme. */
  private one(level: number, theme: string) {
    const difficulty =
      level < 950
        ? "easiest"
        : level < 1300
          ? "easier"
          : level < 1620
            ? "normal"
            : level < 1800
              ? "harder"
              : "hardest";
    return this.queued(async () => {
      const { game, puzzle: x } = single.parse(
        await this.json(
          this.at.next +
            "?" +
            new URLSearchParams({ angle: theme || "mix", difficulty }),
        ),
      );
      const p = fromGame(x.id, game.pgn, x.solution, x.rating, x.themes);
      if (!p) throw Error("Unreadable puzzle");
      return p;
    });
  }
  /**
   * Puzzles near a level, about one theme if wanted. At least one. The big
   * set gives a hundred at the exact level in one request. They are handed
   * out a few at a time, because the level moves while they are solved, and
   * the rest waits here for the next call. The set is sometimes slow, so
   * Lichess is asked for a single puzzle when it takes too long.
   */
  puzzles(level: number, theme = ""): Promise<Puzzle[]> {
    const wanted = Math.max(450, Math.min(3100, level)),
      key = theme + ":" + Math.round(wanted / 50);
    const kept = this.spare.get(key);
    if (kept?.length) {
      const part = kept.splice(0, PORTION);
      if (!kept.length) this.spare.delete(key);
      return Promise.resolve(part);
    }
    return new Promise((resolve, reject) => {
      let done = false,
        asked = false,
        failed = 0;
      const fail = (e: unknown) => {
        if (++failed < 2) return;
        const left = this.left(wanted, theme);
        if (left) resolve(left);
        else reject(e);
      };
      const single = () => {
        if (asked || done) return;
        asked = true;
        this.one(wanted, theme).then((p) => {
          if (!done) resolve([p]);
          done = true;
        }, fail);
      };
      const timer = setTimeout(single, 2500);
      (usual.has(theme)
        ? this.near(wanted, theme)
        : Promise.reject(Error("Rare theme"))
      )
        .then((list) => {
          if (list.length < (theme ? 3 : 1)) throw Error("Too few");
          clearTimeout(timer);
          if (!done) resolve(list.splice(0, PORTION));
          if (list.length) this.spare.set(key, list);
          done = true;
          // A single puzzle that was never asked for counts as failed, so a
          // broken second source cannot leave the caller waiting.
          if (!asked) failed++;
        })
        .catch((e) => {
          clearTimeout(timer);
          single();
          fail(e);
        });
    });
  }
  /** Puzzles still here from a level close by, for a lost connection. */
  private left(wanted: number, theme: string) {
    const off = (key: string) => {
      const at = key.lastIndexOf(":");
      return key.slice(0, at) === theme
        ? Math.abs(Number(key.slice(at + 1)) * 50 - wanted)
        : Infinity;
    };
    const [key] = [...this.spare.keys()].sort((a, b) => off(a) - off(b));
    if (key === undefined || off(key) > 300) return;
    const kept = this.spare.get(key)!,
      part = kept.splice(0, PORTION);
    if (!kept.length) this.spare.delete(key);
    return part;
  }
  /** The name of an account as its site writes it. Fails if there is none. */
  async player(site: Site, name: string): Promise<string> {
    const user = encodeURIComponent(name);
    if (site === "lichess")
      return this.queued(
        async () =>
          z
            .object({ username: z.string().max(60) })
            .parse(await this.json(this.at.lichess + "/user/" + user)).username,
      );
    const p = z
      .object({ username: z.string().max(60), url: z.string().max(200) })
      .parse(await this.json(this.at.chesscom + "/player/" + user));
    // The profile has the name in lower case. Its page has it as it is written.
    const shown = p.url.split("/").at(-1) || "";
    return shown.toLowerCase() === p.username.toLowerCase()
      ? shown
      : p.username;
  }
  /**
   * Finished games of an account, the newest first. Chess.com keeps them by
   * month, so a few months may be read to find enough, and variants come on
   * top of `max` there. Fewer than `max` after a moment are always all there
   * are, however long ago that moment is.
   */
  async games(site: Site, name: string, range: Range): Promise<Fetched[]> {
    const user = encodeURIComponent(name),
      { since = 0, until = Infinity, max } = range,
      out: Fetched[] = [];
    if (site === "lichess") {
      const text = await this.queued(() =>
        this.text(
          this.at.lichess +
            "/games/user/" +
            user +
            "?" +
            new URLSearchParams({
              max: String(max),
              pgnInJson: "true",
              clocks: "true",
              ...(since && { since: String(since + 1) }),
              ...(until < Infinity && { until: String(until - 1) }),
            }),
          30000,
          40000000,
          { Accept: "application/x-ndjson" },
        ),
      );
      for (const line of text.split("\n")) {
        if (!line.trim()) continue;
        let g: z.infer<typeof played>;
        try {
          g = played.parse(JSON.parse(line));
        } catch {
          continue;
        }
        out.push({
          id: g.id,
          pgn: g.pgn,
          white: called(g.players.white),
          black: called(g.players.black),
          when: g.lastMoveAt,
          speed:
            g.variant !== "standard"
              ? undefined
              : /bullet/i.test(g.speed)
                ? "bullet"
                : g.speed === "blitz"
                  ? "blitz"
                  : g.speed === "correspondence"
                    ? "daily"
                    : "rapid",
        });
      }
    } else {
      let read = 0;
      for (const m of await this.months(user)) {
        // A day of slack on both ends covers every time zone.
        if (m.from - DAY > until) continue;
        if (m.to + DAY < since) break;
        for (const g of await this.month(user, m))
          if (g.when > since && g.when < until) out.push(g);
        const found = out.filter((g) => g.speed).length;
        if (found >= max || (!since && ++read >= 4)) break;
      }
    }
    out.sort((a, b) => b.when - a.when);
    const last = out.filter((g) => g.speed)[max - 1];
    return last ? out.slice(0, out.indexOf(last) + 1) : out;
  }
  /** The months an account has games in on Chess.com, the newest first. */
  private async months(user: string): Promise<Month[]> {
    const { archives } = z
      .object({ archives: z.array(z.string().max(200)) })
      .parse(
        await this.json(
          this.at.chesscom + "/player/" + user + "/games/archives",
        ),
      );
    // Only the year and month are taken from the list, never an address.
    return archives
      .map((a) => a.match(/\/(\d{4})\/(\d{2})$/))
      .filter((m) => !!m)
      .map((m) => ({
        path: m[1] + "/" + m[2],
        from: Date.UTC(+m[1], +m[2] - 1, 1),
        to: Date.UTC(+m[1], +m[2], 1),
      }))
      .reverse();
  }
  private async month(user: string, { path }: Month): Promise<Fetched[]> {
    const { games } = month.parse(
      await this.json(
        this.at.chesscom + "/player/" + user + "/games/" + path,
        30000,
        40000000,
      ),
    );
    return games.flatMap((g) =>
      g
        ? [
            {
              id: g.uuid,
              pgn: g.pgn,
              white: g.white.username,
              black: g.black.username,
              when: g.end_time * 1000,
              speed:
                g.rules !== "chess"
                  ? undefined
                  : speeds.includes(g.time_class as Speed)
                    ? (g.time_class as Speed)
                    : "rapid",
              ...(g.accuracies && {
                theirs: [g.accuracies.white, g.accuracies.black] as [
                  number,
                  number,
                ],
              }),
            },
          ]
        : [],
    );
  }
  /**
   * One step back through all games of an account: the newest month that
   * begins before this moment, or on Lichess the hundred games before it.
   */
  async older(site: Site, name: string, at: number): Promise<Older> {
    const user = encodeURIComponent(name),
      key = site + ":" + user.toLowerCase(),
      newest = (list: Fetched[]) => list.sort((a, b) => b.when - a.when);
    if (site === "chess.com") {
      // The list is asked for again only now and then: it hardly changes.
      let list = this.lists.get(key);
      if (!list || Date.now() - list.when > 3600000)
        this.lists.set(
          key,
          (list = { when: Date.now(), months: await this.months(user) }),
        );
      const before = list.months.filter((m) => m.from < at),
        [next] = before,
        to = list.months.at(-1)?.from ?? at;
      if (!next) return { games: [], at, to: Math.min(to, at), done: true };
      const games = await this.month(user, next).catch((e) => {
        // A month the list names and the site does not have holds nothing.
        if (/Not found/.test(String(e))) return [];
        throw e;
      });
      return {
        games: newest(games),
        at: next.from,
        to,
        done: before.length === 1,
      };
    }
    let to = this.starts.get(key);
    if (to === undefined) {
      to = await this.queued(
        async () =>
          z
            .object({ createdAt: z.number().optional() })
            .parse(await this.json(this.at.lichess + "/user/" + user))
            .createdAt ?? 0,
      );
      this.starts.set(key, to);
    }
    const most = 100,
      games = await this.games(site, name, { until: at, max: most }),
      low = Math.min(at, ...games.map((g) => g.when)),
      // Lichess goes by the beginning of a game, so the last one of a page
      // can come again with the next. Only that one means there are no more.
      done = low >= at && games.length < most;
    return {
      games,
      at: done ? Math.min(at, to || at) : low < at ? low : at - DAY,
      to: Math.min(to || low, low),
      done,
    };
  }
  /** The exact result of a small endgame and of every move in it. */
  tablebase(fen: string): Promise<Table> {
    return this.queued(async () => {
      const t = table.parse(
        await this.json(this.at.tables + "?fen=" + fen.replaceAll(" ", "_")),
      );
      return {
        verdict: verdictOf(t.category),
        dtm: t.dtm ?? null,
        moves: t.moves.map((m) => ({
          uci: m.uci,
          san: m.san,
          verdict: turned(verdictOf(m.category)),
          dtm: m.dtm ?? null,
          dtz: m.dtz ?? null,
        })),
      };
    });
  }
}
