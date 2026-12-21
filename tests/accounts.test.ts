import test from "node:test";
import assert from "node:assert/strict";
import { Online, type Fetched } from "../src/online";
import type { Study } from "../src/store";
import {
  ago,
  fingerprint,
  rangeFor,
  readAccounts,
  sameAccount,
  take,
  trouble,
  validName,
  type Account,
} from "../src/sync";
const NOW = 1_800_000_000_000,
  HOUR = 3600000;
const pgn = (white: string, black: string, id: string) =>
  `[White "${white}"]\n[Black "${black}"]\n[Result "1-0"]\n[Link "https://www.chess.com/game/live/${id}"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;
const fetched = (
  id: string,
  white: string,
  black: string,
  hours: number,
  over: Partial<Fetched> = {},
): Fetched => ({
  id,
  pgn: pgn(white, black, id),
  white,
  black,
  when: NOW + hours * HOUR,
  speed: "blitz",
  ...over,
});
const arden: Account = {
  site: "chess.com",
  name: "Arden",
  speeds: ["blitz", "rapid", "daily"],
};
test("saved accounts are read back with care", () => {
  const good = { site: "lichess", name: "Blake_L", speeds: ["rapid", "x"] };
  assert.deepEqual(
    readAccounts(
      JSON.stringify([
        good,
        { ...good, name: "blake_l" },
        { site: "elsewhere", name: "Sam" },
        { site: "chess.com", name: "two words" },
        { site: "chess.com", name: "Sam", newest: "soon", checked: 5 },
        null,
      ]),
    ),
    [
      {
        site: "lichess",
        name: "Blake_L",
        speeds: ["rapid"],
        newest: undefined,
        oldest: undefined,
        checked: undefined,
      },
      {
        site: "chess.com",
        name: "Sam",
        speeds: ["bullet", "blitz", "rapid", "daily"],
        newest: undefined,
        oldest: undefined,
        checked: 5,
      },
    ],
  );
  assert.equal(
    fingerprint(
      '[White "A"]\n[Black "B"]\n\n1. e4 {[%clk 0:03:00]} 1... e5 2. Nf3 (2. f4 exf4) 2... Nc6 $1 1-0',
    ),
    "a|b|e4 e5 Nf3 Nc6",
  );
  assert.equal(
    fingerprint(
      '[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1.e4 e5 2.Nf3 Nc6 1-0\n',
    ),
    "a|b|e4 e5 Nf3 Nc6",
  );
  assert.deepEqual(readAccounts("{broken"), []);
  assert.deepEqual(readAccounts(null), []);
  assert.ok(validName("a_b-9") && !validName("a") && !validName("a b"));
  assert.ok(!validName("x".repeat(31)) && !validName("mail@site"));
  assert.ok(sameAccount(arden, { site: "chess.com", name: "ARDEN" }));
  assert.ok(!sameAccount(arden, { site: "lichess", name: "Arden" }));
});
test("only games the library lacks come in, on the owner's side", () => {
  const have: Study[] = [
    {
      id: "s1",
      pgn: "",
      original: "",
      saved: [],
      attempts: [],
      date: 1,
      source: { site: "chess.com", id: "known" },
    },
    // Pasted in by hand some day, from a page that writes it differently.
    {
      id: "s2",
      pgn: "",
      original:
        '[Event "Live Chess"]\n[White "arden"]\n[Black "Paste"]\n[Link "https://www.chess.com/game/live/123"]\n\n1. e4 {[%clk 0:02:59]} 1... e5 {[%clk 0:02:58]} 2. Qh5 $6 Nc6 3. Bc4 Nf6?? 4. Qxf7# 1-0',
      saved: [],
      attempts: [],
      date: 2,
    },
    // The same id on another site is another game.
    {
      id: "s3",
      pgn: "",
      original: "",
      saved: [],
      attempts: [],
      date: 3,
      source: { site: "lichess", id: "white" },
    },
  ];
  const games = [
    fetched("white", "arden", "Foe", 5, { theirs: [80.5, 61] }),
    fetched("fast", "Arden", "Foe", 4, { speed: "bullet" }),
    fetched("known", "Arden", "Foe", 3),
    fetched("pasted", "Arden", "Paste", 2),
    fetched("broken", "Arden", "Foe", 1, { pgn: "1. e4 e5 2. Ke3 *" }),
    fetched("black", "Foe", "ARDEN", -1),
    fetched("other", "Foe", "Friend", -2),
    fetched("white", "arden", "Foe", 5),
  ];
  const { added, account } = take(have, arden, games, NOW);
  assert.deepEqual(
    added.map((s) => [s.source!.id, s.own, s.date - NOW]),
    [
      ["white", "White", 5 * HOUR],
      ["black", "Black", -HOUR],
      ["other", undefined, -2 * HOUR],
    ],
  );
  assert.ok(added.every((s) => s.source!.site === "chess.com" && !s.report));
  assert.ok(
    added.every((s) => s.pgn === s.original && s.pgn.includes("Qxf7#")),
  );
  assert.equal(new Set(added.map((s) => s.id)).size, 3);
  // What the site made of the game travels with it.
  assert.deepEqual(added[0].source, {
    site: "chess.com",
    id: "white",
    accuracy: [80.5, 61],
  });
  assert.deepEqual(added[1].source, { site: "chess.com", id: "black" });
  // Every game that was seen moves the marks, also the ones left out.
  assert.deepEqual(
    [account.newest, account.oldest, account.checked],
    [NOW + 5 * HOUR, NOW - 2 * HOUR, NOW],
  );
  // A second look brings nothing twice.
  assert.equal(take([...added, ...have], account, games, NOW).added.length, 0);
  const none = take([], arden, [], NOW).account;
  assert.deepEqual([none.newest, none.oldest], [undefined, undefined]);
  const older = take(
    [],
    account,
    [fetched("x", "Arden", "Foe", -50)],
    NOW,
  ).account;
  assert.deepEqual(
    [older.newest, older.oldest],
    [NOW + 5 * HOUR, NOW - 50 * HOUR],
  );
});
test("what to ask for, and how a problem is put into words", () => {
  assert.deepEqual(rangeFor(arden), { max: 20 });
  assert.deepEqual(rangeFor(arden, true), { max: 20 });
  const seen = { ...arden, newest: 900, oldest: 100 };
  assert.deepEqual(rangeFor(seen), { since: 900, max: 50 });
  assert.deepEqual(rangeFor(seen, true), { until: 100, max: 20 });
  assert.equal(ago(NOW - 20000, NOW), "just now");
  assert.equal(ago(NOW - 60000, NOW), "1 minute ago");
  assert.equal(ago(NOW - 30 * 60000, NOW), "30 minutes ago");
  assert.equal(ago(NOW - 70 * 60000, NOW), "1 hour ago");
  assert.equal(ago(NOW - 5 * HOUR, NOW), "5 hours ago");
  assert.equal(ago(NOW - 26 * HOUR, NOW), "1 day ago");
  assert.equal(ago(NOW - 72 * HOUR, NOW), "3 days ago");
  assert.match(trouble(Error("Not found"), "lichess"), /no Lichess player/);
  assert.match(trouble(Error("The server answered 429"), "chess.com"), /break/);
  assert.match(trouble(Error("The server answered 503"), "chess.com"), /later/);
  assert.match(trouble(TypeError("fetch failed"), "lichess"), /^No connection/);
});
const answer = (body: unknown, status = 200) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
  });
const record = (id: string, end: string, over = {}) => ({
  uuid: id,
  pgn: pgn("Arden", "Foe", id),
  end_time: Date.parse(end) / 1000,
  time_class: "blitz",
  rules: "chess",
  white: { username: "Arden" },
  black: { username: "Foe" },
  ...over,
});
const months: Record<string, unknown[]> = {
  "2026/09": [record("sep", "2026-09-10T10:00:00Z")],
  "2026/10": [record("oct", "2026-10-10T10:00:00Z")],
  "2026/11": [
    record("nov1", "2026-11-05T10:00:00Z"),
    record("nov2", "2026-11-25T10:00:00Z", { time_class: "daily" }),
  ],
  "2026/12": [
    record("dec1", "2026-12-02T10:00:00Z", {
      accuracies: { white: 88.1, black: 71.4 },
    }),
    record("odd", "2026-12-03T10:00:00Z", { rules: "chess960" }),
    { uuid: "no-moves", rules: "chess" },
    record("dec2", "2026-12-20T10:00:00Z", { time_class: "bullet" }),
  ],
};
function chesscom() {
  const asked: string[] = [];
  const net = new Online(async (url) => {
    const path = new URL(url).pathname.replace("/pub/player/", "");
    asked.push(path);
    if (path === "Arden")
      return answer({
        username: "arden",
        url: "https://www.chess.com/member/Arden",
      });
    if (path === "Arden/games/archives")
      return answer({
        // An address from the list is never followed as it is.
        archives: Object.keys(months).map(
          (k) => "https://elsewhere.example/steal/" + k,
        ),
      });
    const found = months[path.replace("Arden/games/", "")];
    return found ? answer({ games: found }) : answer({ message: "no" }, 404);
  });
  return { net, asked };
}
test("Chess.com games are read month by month, newest first", async () => {
  const { net, asked } = chesscom();
  assert.equal(await net.player("chess.com", "Arden"), "Arden");
  await assert.rejects(net.player("chess.com", "nobody"), /Not found/);
  asked.length = 0;
  // The first look goes back until there are enough, four months at most.
  const first = await net.games("chess.com", "Arden", { max: 20 });
  assert.deepEqual(
    first.map((g) => g.id),
    ["dec2", "dec1", "nov2", "nov1", "oct", "sep"],
  );
  assert.deepEqual(asked, [
    "Arden/games/archives",
    "Arden/games/2026/12",
    "Arden/games/2026/11",
    "Arden/games/2026/10",
    "Arden/games/2026/09",
  ]);
  assert.deepEqual(
    [first[0].speed, first[2].speed, first[0].white, first[0].black],
    ["bullet", "daily", "Arden", "Foe"],
  );
  assert.equal(first[1].when, Date.parse("2026-12-02T10:00:00Z"));
  assert.deepEqual(first[1].theirs, [88.1, 71.4]);
  assert.equal(first[0].theirs, undefined);
  // Enough in the newest month, and no other is read.
  asked.length = 0;
  assert.equal((await net.games("chess.com", "Arden", { max: 2 })).length, 2);
  assert.equal(asked.length, 2);
  // Later looks only read what can hold something new.
  asked.length = 0;
  const since = Date.parse("2026-12-02T10:00:00Z");
  assert.deepEqual(
    (await net.games("chess.com", "Arden", { since, max: 50 })).map(
      (g) => g.id,
    ),
    ["dec2"],
  );
  assert.deepEqual(asked, ["Arden/games/archives", "Arden/games/2026/12"]);
  // Older games skip the months after them.
  asked.length = 0;
  const until = Date.parse("2026-11-05T10:00:00Z");
  assert.deepEqual(
    (await net.games("chess.com", "Arden", { until, max: 20 })).map(
      (g) => g.id,
    ),
    ["oct", "sep"],
  );
  assert.deepEqual(asked, [
    "Arden/games/archives",
    "Arden/games/2026/11",
    "Arden/games/2026/10",
    "Arden/games/2026/09",
  ]);
});
test("Lichess games come as one stream", async () => {
  const asked: { url: URL; accept?: string }[] = [];
  const game = (id: string, variant: string, speed: string, end: number) => ({
    id,
    variant,
    speed,
    lastMoveAt: end,
    pgn: pgn("Blake_L", "Guest", id),
    players: { white: { user: { name: "Blake_L" } }, black: { aiLevel: 3 } },
  });
  const net = new Online(async (url, init) => {
    const u = new URL(url);
    asked.push({ url: u, accept: init.headers?.Accept });
    if (u.pathname === "/api/user/blake_l")
      return answer({ username: "Blake_L" });
    if (u.pathname === "/api/user/nobody")
      return answer({ error: "Not found" }, 404);
    return answer(
      [
        game("a", "standard", "ultraBullet", 500),
        game("b", "chess960", "blitz", 400),
        "this line is damaged",
        game("c", "standard", "correspondence", 300),
        game("d", "standard", "classical", 200),
      ]
        .map((x) => (typeof x === "string" ? x : JSON.stringify(x)))
        .join("\n") + "\n",
    );
  });
  assert.equal(await net.player("lichess", "blake_l"), "Blake_L");
  await assert.rejects(net.player("lichess", "nobody"), /Not found/);
  const list = await net.games("lichess", "Blake_L", {
    since: 1000,
    until: 9000,
    max: 30,
  });
  assert.deepEqual(
    list.map((g) => [g.id, g.speed, g.white, g.black, g.when]),
    [
      // The site's computer opponent has a level, and gets a name from it.
      ["a", "bullet", "Blake_L", "Stockfish level 3", 500],
      ["c", "daily", "Blake_L", "Stockfish level 3", 300],
      ["d", "rapid", "Blake_L", "Stockfish level 3", 200],
    ],
  );
  const { url, accept } = asked.at(-1)!;
  assert.equal(url.pathname, "/api/games/user/Blake_L");
  assert.equal(accept, "application/x-ndjson");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    max: "30",
    pgnInJson: "true",
    clocks: "true",
    since: "1001",
    until: "8999",
  });
  await net.games("lichess", "Blake_L", { max: 20 });
  assert.deepEqual(
    [...asked.at(-1)!.url.searchParams.keys()],
    ["max", "pgnInJson", "clocks"],
  );
});
