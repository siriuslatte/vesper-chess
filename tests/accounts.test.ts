import test from "node:test";
import assert from "node:assert/strict";
import { Online, type Fetched } from "../src/online";
import type { Study } from "../src/store";
import {
  ago,
  fingerprint,
  look,
  rangeFor,
  readAccounts,
  sameAccount,
  switched,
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
        gaps: [],
        checked: undefined,
      },
      {
        site: "chess.com",
        name: "Sam",
        speeds: ["bullet", "blitz", "rapid", "daily"],
        newest: undefined,
        oldest: undefined,
        gaps: [],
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
    ["dec2", "odd", "dec1", "nov2", "nov1", "oct", "sep"],
  );
  // The variant is only there to be passed over, and takes no place.
  assert.equal(first.splice(1, 1)[0].speed, undefined);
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
  assert.deepEqual(
    (await net.games("chess.com", "Arden", { max: 2 })).map((g) => g.id),
    ["dec2", "odd", "dec1"],
  );
  assert.equal(asked.length, 2);
  // Later looks only read what can hold something new.
  asked.length = 0;
  const since = Date.parse("2026-12-02T10:00:00Z");
  assert.deepEqual(
    (await net.games("chess.com", "Arden", { since, max: 50 })).map(
      (g) => g.id,
    ),
    ["dec2", "odd"],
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
      // A variant fills a place in the answer, so it is not left out here.
      ["b", undefined, "Blake_L", "Stockfish level 3", 400],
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
/** A made-up player with games on both sites, and a library beside it. */
function player(site: Account["site"], count: number) {
  const list: { id: string; end: number; speed: string; odd?: boolean }[] = [],
    asked: URL[] = [];
  const play = (n: number, speed = "blitz", gap = 6 * HOUR) => {
    for (let i = 0; i < n; i++)
      list.push({
        id: "g" + list.length,
        end: (list.at(-1)?.end ?? Date.UTC(2026, 0, 1)) + gap,
        speed,
      });
  };
  play(count);
  const text = (id: string) =>
    `[White "Arden"]\n[Black "Foe"]\n[Round "${id}"]\n[Result "1-0"]\n\n1. e4 e5 1-0`;
  const net = new Online(async (url) => {
    const u = new URL(url),
      since = Number(u.searchParams.get("since") || 0),
      until = Number(u.searchParams.get("until") || Infinity);
    asked.push(u);
    if (site === "lichess")
      return answer(
        list
          .filter((g) => g.end >= since && g.end <= until)
          .reverse()
          .slice(0, Number(u.searchParams.get("max")))
          .map((g) =>
            JSON.stringify({
              id: g.id,
              variant: g.odd ? "chess960" : "standard",
              speed: g.speed,
              lastMoveAt: g.end,
              pgn: text(g.id),
              players: { white: { user: { name: "Arden" } }, black: {} },
            }),
          )
          .join("\n"),
      );
    const month = (g: { end: number }) =>
      new Date(g.end).toISOString().slice(0, 7).replace("-", "/");
    return u.pathname.endsWith("archives")
      ? answer({ archives: [...new Set(list.map((g) => "/" + month(g)))] })
      : answer({
          games: list
            .filter((g) => u.pathname.endsWith(month(g)))
            .map((g) =>
              record(g.id, new Date(g.end).toISOString(), {
                pgn: text(g.id),
                time_class: g.speed,
                rules: g.odd ? "chess960" : "chess",
              }),
            ),
        });
  });
  const me = {
    account: {
      site,
      name: "Arden",
      speeds: ["bullet", "blitz", "rapid", "daily"],
      gaps: [],
    } as Account | undefined,
    items: [] as Study[],
    list,
    asked,
    play,
    /** Runs when a site was asked, before its answer is used. */
    meanwhile: () => {},
    /** One check. Says how many games came. */
    async check(older = false) {
      const before = me.items.length;
      me.more = await look(
        {
          account: () => me.account,
          items: () => me.items,
          dropped: () => new Set<string>(),
          async ask(a, range) {
            assert.ok(range.max <= 100, "The window allows no more");
            const games = await net.games(a.site, a.name, range);
            me.meanwhile();
            return games;
          },
          keep(account, added) {
            me.account = account;
            me.items = [...added, ...me.items];
          },
        },
        older,
      );
      return me.items.length - before;
    },
    more: false,
    /** Games that never came in, by number. */
    missing: () => {
      const have = new Set(me.items.map((s) => s.source!.id));
      assert.equal(have.size, me.items.length, "No game twice");
      return list.filter((g) => !have.has(g.id) && !g.odd).map((g) => g.id);
    },
    /** Saves the account and reads it again, as a start of the app does. */
    restart(change: object = {}) {
      me.account = readAccounts(
        JSON.stringify([{ ...me.account, ...change }]),
      )[0];
    },
  };
  return me;
}
for (const site of ["chess.com", "lichess"] as const)
  test("nothing is lost after a long time away from " + site, async () => {
    const me = player(site, 30);
    assert.equal(await me.check(), 20);
    assert.equal(await me.check(true), 10);
    assert.equal(me.more, false);
    me.play(120);
    assert.equal(await me.check(), 120);
    assert.deepEqual(me.missing(), []);
    assert.deepEqual(me.account!.gaps, []);
    // With nothing left to fetch, a check is as short as ever.
    me.asked.length = 0;
    assert.equal(await me.check(), 0);
    assert.equal(me.asked.length, site === "lichess" ? 1 : 2);
    // More than one check should ask for. The newest come first, and the
    // next checks bring the rest, also after a restart.
    me.play(500, "bullet", HOUR);
    const [first, last] = [me.list.at(-1)!, me.list[150]];
    me.asked.length = 0;
    const came = await me.check();
    assert.ok(came >= 340 && came <= 350, String(came));
    assert.equal(me.items.filter((s) => s.source!.id === first.id).length, 1);
    assert.ok(me.missing().includes(last.id));
    assert.ok(me.asked.length <= 12, String(me.asked.length));
    me.restart();
    me.play(60);
    await me.check();
    assert.deepEqual(me.missing(), []);
    assert.deepEqual(me.account!.gaps, []);
  });
test("months with few games are read as far back as the last look", async () => {
  const me = player("chess.com", 20);
  await me.check();
  me.play(10, "blitz", 30 * 24 * HOUR);
  assert.equal(await me.check(), 10);
  assert.deepEqual(me.missing(), []);
});
test("variants among the new games on Lichess hide none of the others", async () => {
  const me = player("lichess", 20);
  await me.check();
  me.play(70);
  for (const g of me.list.slice(-30)) g.odd = +g.id.slice(1) % 3 === 0;
  await me.check();
  assert.deepEqual(me.missing(), []);
  // A row of variants does not end the older games either.
  const old = player("lichess", 60);
  for (const g of old.list.slice(-40)) g.odd = true;
  assert.equal(await old.check(), 0);
  assert.equal(await old.check(true), 20);
});
test("months of nothing but variants on Chess.com are read only once", async () => {
  const me = player("chess.com", 30),
    month = 30 * 24 * HOUR;
  me.play(9, "blitz", month);
  for (const g of me.list.slice(-9)) g.odd = true;
  // The first look goes four months back, and older games are behind them.
  assert.equal(await me.check(), 0);
  assert.equal(await me.check(true), 20);
  assert.equal(await me.check(true), 10);
  assert.deepEqual(me.missing(), []);
  me.play(9, "blitz", month);
  for (const g of me.list.slice(-9)) g.odd = true;
  assert.equal(await me.check(), 0);
  me.asked.length = 0;
  assert.equal(await me.check(), 0);
  assert.equal(me.asked.length, 2);
});
test("a gap an older version left is filled in", async () => {
  const me = player("chess.com", 30);
  await me.check();
  await me.check(true);
  me.play(120);
  // What was saved back then: the newest 50, and marks around everything.
  me.items = me.items.concat(
    take([], me.account!, [], 1).added,
    me.list.slice(-50).map((g) => ({
      ...me.items[0],
      id: g.id,
      source: { site: "chess.com", id: g.id },
    })),
  );
  me.restart({
    newest: me.list.at(-1)!.end,
    oldest: me.list[0].end,
    gaps: undefined,
  });
  assert.equal(me.missing().length, 70);
  assert.equal(await me.check(), 70);
  assert.deepEqual(me.missing(), []);
  // That look back happens once.
  me.restart();
  me.asked.length = 0;
  await me.check();
  assert.equal(me.asked.length, 2);
});
test("games of a kind that is off are passed over, and come when it is on", async () => {
  const me = player("chess.com", 40);
  me.play(60, "bullet");
  me.account = switched(me.account!, "bullet");
  assert.deepEqual(me.account.speeds, ["blitz", "rapid", "daily"]);
  assert.equal(await me.check(), 0);
  // Sixty games of bullet lie before the first one of blitz.
  assert.equal(await me.check(true), 20);
  assert.equal(await me.check(true), 20);
  assert.equal(await me.check(true), 0);
  assert.equal(me.more, false, "There are no older games");
  me.restart();
  me.account = switched(me.account!, "bullet");
  assert.deepEqual(me.account.speeds, ["bullet", "blitz", "rapid", "daily"]);
  assert.equal(await me.check(), 60);
  assert.deepEqual(me.missing(), []);
  // A very long row of them takes several goes, and nobody says it is over.
  const long = player("chess.com", 20);
  long.play(400, "bullet", HOUR);
  long.account = switched(long.account!, "bullet");
  assert.equal(await long.check(), 0);
  assert.equal(await long.check(true), 0);
  assert.equal(long.more, true);
  assert.equal(await long.check(true), 20);
});
test("what is changed while a site answers stays changed", async () => {
  const me = player("chess.com", 10);
  me.play(10, "bullet");
  me.meanwhile = () => {
    me.account = switched(me.account!, "bullet");
    me.meanwhile = () => {};
  };
  assert.equal(await me.check(), 10);
  assert.deepEqual(me.account!.speeds, ["blitz", "rapid", "daily"]);
  // Switched on while the missing games are read: all of them are read again.
  me.play(300);
  me.play(80, "bullet");
  let asked = 0;
  me.meanwhile = () => {
    if (++asked === 2) me.account = switched(me.account!, "bullet");
  };
  await me.check();
  assert.ok(me.account!.speeds.includes("bullet"));
  await me.check();
  await me.check();
  assert.deepEqual(me.missing(), []);
  assert.deepEqual(me.account!.gaps, []);
  // Nothing comes in for an account that was disconnected.
  me.play(5);
  me.meanwhile = () => (me.account = undefined);
  assert.equal(await me.check(), 0);
  assert.equal(me.account, undefined);
});
