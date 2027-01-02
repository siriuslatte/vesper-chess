// Years of games from an account and from a file, the weekly backup, the
// message about a finished review, and settings that count at once.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { misfits, moment } from "../test-window.mjs";
const DAY = 86400000,
  first = Date.UTC(2025, 0, 10, 12);
const text = (white, black, n) =>
  `[Event "Live Chess"]\n[White "${white}"]\n[Black "${black}"]\n[Date "2025.01.10"]\n[Round "${n}"]\n[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0`;
// Three games in every month for a year and a half.
const list = Array.from({ length: 54 }, (_, n) => {
  const end = first + n * 10 * DAY;
  return {
    month: new Date(end).toISOString().slice(0, 7).replace("-", "/"),
    game: {
      uuid: "g" + n,
      pgn: text("Blake", "Foe" + n, n),
      end_time: end / 1000,
      time_class: "blitz",
      rules: "chess",
      white: { username: "Blake" },
      black: { username: "Foe" + n },
    },
  };
});
const months = [...new Set(list.map((g) => g.month))];
export const start = {
  season: true,
  env: { VESPER_ASKS: "weekly" },
  serve(url, res) {
    const path = url.pathname.replace("/chesscom/player/", "");
    if (/^blake$/i.test(path))
      res.end(
        '{"username":"blake","url":"https://www.chess.com/member/Blake"}',
      );
    else if (path === "Blake/games/archives")
      res.end(JSON.stringify({ archives: months.map((m) => "/" + m) }));
    else if (path.startsWith("Blake/games/"))
      res.end(
        JSON.stringify({
          games: list.filter((g) => path.endsWith(g.month)).map((g) => g.game),
        }),
      );
    else return false;
    return true;
  },
};
const sizes = [
  [1044, 681],
  [1440, 900],
  [3440, 1392],
];
export default async function check(t) {
  const { app, page, home, room, button, shot, size, requests, assert } = t;
  const own = join(home, "Vesper Chess QA"),
    toast = (what) =>
      page.locator(".toast", { hasText: what }).first().waitFor(),
    dialog = (name) => page.getByRole("dialog", { name, exact: true }),
    saved = (key) => page.evaluate((k) => localStorage.getItem(k), key);
  /** Waits for something outside the page. */
  const until = async (what, test) => {
    const end = performance.now() + moment;
    while (!test()) {
      assert.ok(performance.now() < end, what);
      await new Promise((ok) => setTimeout(ok, 100));
    }
  };
  /** Everything is in sight, whatever the size of the window. */
  const fits = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(150);
      assert.deepEqual(await page.evaluate(misfits), [], what + " at " + w);
      await shot(what + "-" + w);
    }
    await size(1440, 900);
  };
  const count = async () => {
    await room("Games");
    await page.getByLabel("Show", { exact: true }).selectOption("all");
    const sum = await page.locator(".band .lead").innerText();
    return Number(sum.replaceAll(",", ""));
  };
  const adding = dialog("Add games"),
    accounts = dialog("Accounts");
  const add = async () => {
    await room("Games");
    await button("Add games").click();
    await adding.waitFor();
  };
  const openAccounts = async () => {
    await add();
    await adding.getByRole("button", { name: /^Accounts/ }).click();
    await accounts.waitFor();
  };
  const had = await count();
  // Text for a field stays there. Anywhere else it is a game.
  const paste = (where, what) =>
    page.locator(where).evaluate((e, what) => {
      const data = new DataTransfer();
      data.setData("text", what);
      return e.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      );
    }, what);
  assert.equal(await paste('[aria-label="Search games"]', "Blake"), true);
  assert.equal(await page.locator(".toast").count(), 0);
  await room("Home");
  assert.equal(await paste(".stage.home .panel", "nothing like a game"), false);
  await toast("Check PGN");
  await page.locator(".toast").click();

  // The account: the newest games, then all of them.
  await openAccounts();
  await accounts.getByLabel("User name").fill("blake");
  await accounts.getByRole("button", { name: "Connect", exact: true }).click();
  await toast("new games imported");
  await accounts.getByRole("button", { name: "Import all games" }).click();
  await accounts.getByRole("button", { name: "Pause" }).click();
  await accounts.getByRole("button", { name: "Resume" }).waitFor();
  assert.equal(await accounts.locator("progress").count(), 1);
  await fits("history");
  // Closed and opened again, it is still paused.
  await page.reload();
  await page.locator(".stage.home").waitFor();
  await openAccounts();
  await accounts.getByRole("button", { name: "Resume" }).click();
  await toast("All games of Blake are here");
  await accounts.getByText("All games are here").waitFor();
  await fits("history-done");
  await button("Close").click();
  assert.equal(await count(), had + list.length);
  assert.equal(
    requests.filter((r) => r.url.pathname.endsWith("/2025/01")).length,
    1,
  );

  // A file with many games, one of which is no game.
  const many = Array.from({ length: 600 }, (_, n) =>
      text("Arden", "Club " + n, n),
    ),
    file = {
      name: "many.pgn",
      mimeType: "text/plain",
      buffer: Buffer.from(
        [...many, '[Event "x"]\n\n1. e4 e5 2. Ke3 *'].join("\n\n"),
      ),
    };
  await add();
  await adding.locator('input[type="file"]').setInputFiles(file);
  await adding.getByRole("heading", { name: "601 new games" }).waitFor();
  const first = adding.getByRole("group", { name: "Games in the file" });
  assert.equal(await first.getByRole("button").count(), 60);
  await fits("file");
  await adding.getByRole("button", { name: "Import all" }).click();
  await toast("600 games imported · 1 could not be read");
  assert.equal(await count(), had + list.length + 600);
  // The same games again, after they were put away.
  file.buffer = Buffer.from(many.slice(0, 3).join("\n\n"));
  await add();
  await adding.locator('input[type="file"]').setInputFiles(file);
  await toast("in your library already");
  await button("Close").click();

  // Every setting counts at once, and an impossible one does not count.
  await button("Settings").click();
  const modal = dialog("Settings");
  await modal.getByRole("button", { name: "Review", exact: true }).click();
  await modal.getByRole("switch", { name: "Evaluation bar" }).click();
  assert.equal(JSON.parse(await saved("options")).bar, false);
  await modal.getByRole("button", { name: "Engines", exact: true }).click();
  const hash = modal.getByLabel("Hash MB each");
  await hash.fill("96");
  assert.equal(JSON.parse(await saved("config")).hash, 96);
  await hash.fill("6");
  assert.equal(JSON.parse(await saved("config")).hash, 96);
  await hash.blur();
  assert.equal(await hash.inputValue(), "96");
  assert.equal(await modal.getByText("Save settings").count(), 0);
  await modal.getByRole("button", { name: "General", exact: true }).click();
  const notice = modal.getByRole("switch", { name: /Windows message/ });
  await notice.click();
  assert.equal(await saved("reviewNotice"), "off");
  await notice.click();
  await fits("settings");
  await button("Close").click();

  // A review is ready while the student looks elsewhere.
  await page.evaluate(() =>
    window.desk.reviewReady("season-3", "Arden – Somebody"),
  );
  const title = await app.evaluate(() => {
    const { title, click } = globalThis.notice;
    click();
    return title;
  });
  assert.equal(title, "Your review is ready");
  await page.locator(".stage.review").waitFor();
  assert.equal(await saved("recent"), "season-3");

  // The size of the window is remembered.
  await size(1210, 790);
  await until("The window is not remembered", () => {
    try {
      const at = JSON.parse(readFileSync(join(own, "window.json"), "utf8"));
      return Math.abs(at.width - 1210) < 60 && at.maximized === false;
    } catch {
      return false;
    }
  });

  // A week is over: a backup appears without a word.
  await page.clock.install();
  await page.reload();
  await page.locator(".stage.home").waitFor();
  await page.clock.fastForward(100000);
  const weekly = () =>
    existsSync(join(own, "backups"))
      ? readdirSync(join(own, "backups")).filter((n) =>
          /^Vesper weekly .*\.vesper$/.test(n),
        )
      : [];
  await until("No weekly backup", () => weekly().length === 1);
  assert.equal(await page.locator(".toast").count(), 0);
  assert.equal(await page.evaluate(() => window.desk.weeklyDue()), false);
  await button("Settings").click();
  await modal
    .locator(".backup-weekly")
    .getByText(/20\d\d/)
    .waitFor();
  await fits("weekly");
}
