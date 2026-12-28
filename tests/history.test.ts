import test from "node:test";
import assert from "node:assert/strict";
import { begin, dig, halted, reached, shareOf } from "../src/history";
import { waiting } from "../src/inbox";
import { Online } from "../src/online";
import type { Study } from "../src/store";
import { look, readAccounts, switched, type Account } from "../src/sync";
const DAY = 86400000,
  START = Date.UTC(2024, 0, 10);
const answer = (body: unknown, status = 200) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
  });
/** A made-up player with a game every two days, and a library beside it. */
function player(site: Account["site"], count: number) {
  const list = Array.from({ length: count }, (_, i) => ({
      id: "g" + i,
      end: START + i * 2 * DAY,
      speed: i % 5 === 4 ? "bullet" : "blitz",
      odd: i % 11 === 7,
    })),
    asked: URL[] = [],
    path = (t: number) =>
      new Date(t).toISOString().slice(0, 7).replace("-", "/"),
    text = (id: string) =>
      `[White "Arden"]\n[Black "Foe"]\n[Round "${id}"]\n[Result "1-0"]\n\n1. e4 e5 1-0`;
  let broken = 0;
  const net = new Online(async (url) => {
    const u = new URL(url);
    asked.push(u);
    if (broken) return answer({}, broken);
    if (site === "lichess") {
      if (u.pathname === "/api/user/Arden")
        return answer({ username: "Arden", createdAt: START - 9 * DAY });
      // Lichess goes by the beginning of a game, ten minutes before its end.
      const began = (g: { end: number }) => g.end - 600000,
        since = Number(u.searchParams.get("since") || 0),
        until = Number(u.searchParams.get("until") || Infinity);
      return answer(
        list
          .filter((g) => began(g) >= since && began(g) <= until)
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
    }
    if (u.pathname.endsWith("archives"))
      return answer({
        archives: [...new Set(list.map((g) => "/" + path(g.end)))],
      });
    return answer({
      games: list
        .filter((g) => u.pathname.endsWith(path(g.end)))
        .map((g) => ({
          uuid: g.id,
          pgn: text(g.id),
          end_time: g.end / 1000,
          time_class: g.speed,
          rules: g.odd ? "chess960" : "chess",
          white: { username: "Arden" },
          black: { username: "Foe" },
        })),
    });
  });
  const me = {
    list,
    asked,
    account: {
      site,
      name: "Arden",
      speeds: ["bullet", "blitz", "rapid", "daily"],
      gaps: [],
    } as Account | undefined,
    items: [] as Study[],
    dropped: new Set<string>(),
    meanwhile: () => {},
    fail: (status: number) => (broken = status),
    keep(account: Account, added: Study[]) {
      me.account = account;
      me.items = [...added, ...me.items];
    },
    check: () =>
      look({
        account: () => me.account,
        items: () => me.items,
        dropped: () => me.dropped,
        ask: (a, range) => net.games(a.site, a.name, range),
        keep: me.keep,
      }),
    step: () =>
      dig({
        account: () => me.account,
        items: () => me.items,
        dropped: () => me.dropped,
        async ask(a, at) {
          const page = await net.older(a.site, a.name, at);
          me.meanwhile();
          return page;
        },
        keep: me.keep,
        breathe: async () => {},
      }),
    async all() {
      for (let i = 0; i < 500; i++) {
        const how = await me.step();
        if (how !== "more") return how;
      }
      assert.fail("It never ends");
    },
    missing(kinds = ["bullet", "blitz"]) {
      const have = new Set(me.items.map((s) => s.source!.id));
      assert.equal(have.size, me.items.length, "No game twice");
      return list
        .filter((g) => !g.odd && kinds.includes(g.speed) && !have.has(g.id))
        .map((g) => g.id);
    },
    /** Saves the account and reads it again, as a start of the app does. */
    restart: () => (me.account = readAccounts(JSON.stringify([me.account]))[0]),
  };
  return me;
}
for (const site of ["chess.com", "lichess"] as const)
  test("every game of an account on " + site + " comes in once", async () => {
    const me = player(site, 460);
    await me.check();
    const first = me.items.length;
    assert.ok(first >= 15 && me.missing().length > 300);
    me.dropped.add(site + ":g3");
    me.account = begin(me.account!);
    let last = shareOf(me.account!);
    assert.equal(last, 0);
    for (let i = 0; i < 2; i++) {
      assert.equal(await me.step(), "more");
      const now = shareOf(me.account!);
      assert.ok(now >= last && now < 1);
      last = now;
    }
    assert.match(reached(me.account!), /^[A-Z][a-z]+ 202\d$/);
    // A pause, and the app closed in the middle of it.
    me.account = halted(me.account!);
    me.restart();
    assert.ok(me.account!.past!.paused);
    assert.equal(await me.step(), "stopped");
    me.account = begin(me.account!);
    assert.equal(await me.all(), "done");
    me.restart();
    assert.equal(shareOf(me.account!), 1);
    // What was deleted stays away, and the variants never come.
    assert.deepEqual(me.missing(), ["g3"]);
    assert.equal(me.account!.past!.came, me.items.length - first);
    // Only the first games review themselves.
    assert.equal(waiting(me.items).length, first);
    // It is over, and the check for new games is as short as ever.
    assert.equal(await me.step(), "stopped");
    const before = me.items.length;
    me.asked.length = 0;
    await me.check();
    assert.equal(me.items.length, before);
    assert.ok(me.asked.length <= 2);
  });
test("Chess.com is asked for each month once", async () => {
  const me = player("chess.com", 200);
  await me.check();
  me.account = begin(me.account!);
  me.asked.length = 0;
  await me.all();
  const paths = me.asked.map((u) => u.pathname);
  assert.equal(new Set(paths).size, paths.length);
  assert.equal(paths.filter((p) => p.endsWith("archives")).length, 1);
});
test("an account without any game is done at once", async () => {
  for (const site of ["chess.com", "lichess"] as const) {
    const me = player(site, 0);
    me.account = begin(me.account!);
    assert.equal(await me.all(), "done");
    assert.equal(me.items.length, 0);
  }
});
test("a failure loses nothing, and changes on the way are kept", async () => {
  const me = player("chess.com", 200);
  await me.check();
  me.account = begin(me.account!);
  await me.step();
  const { at } = me.account!.past!;
  me.fail(503);
  await assert.rejects(me.step(), /503/);
  assert.equal(me.account!.past!.at, at);
  me.fail(0);
  // A kind goes off while a month is on its way: the month is read again.
  me.meanwhile = () => {
    me.account = switched(me.account!, "bullet");
    me.meanwhile = () => {};
  };
  const had = me.items.length;
  assert.equal(await me.step(), "more");
  assert.equal(me.items.length, had);
  assert.equal(await me.all(), "done");
  assert.deepEqual(me.missing(["blitz"]), []);
  // Switched on again, years of them come in, and wait with their reviews.
  const waits = waiting(me.items).length;
  me.account = switched(me.account!, "bullet");
  for (let i = 0; i < 9; i++) await me.check();
  assert.deepEqual(me.missing(), []);
  assert.equal(waiting(me.items).length, waits);
  // Pressing Pause while a month is on its way keeps that month.
  const other = player("chess.com", 200);
  other.account = begin(other.account!);
  other.meanwhile = () => (other.account = halted(other.account!));
  assert.equal(await other.step(), "stopped");
  assert.ok(other.items.length > 0 && other.account!.past!.paused);
  // And nothing comes in for an account that has gone.
  other.account = begin(other.account!);
  other.meanwhile = () => (other.account = undefined);
  const kept = other.items.length;
  assert.equal(await other.step(), "stopped");
  assert.equal(other.items.length, kept);
});
test("what was saved of it is read with care", () => {
  const past = (x: unknown) =>
    readAccounts(
      JSON.stringify([{ site: "lichess", name: "Arden", past: x }]),
    )[0].past;
  assert.equal(past(undefined), undefined);
  assert.equal(past({ from: "x", at: 5 }), undefined);
  assert.deepEqual(past({ from: 9, at: 5, came: -1, done: 1 }), {
    from: 9,
    at: 5,
    to: undefined,
    came: 0,
    paused: undefined,
    done: undefined,
  });
});
