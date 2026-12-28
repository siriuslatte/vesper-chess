// Saves a backup, loses everything, restores it and compares. Then a release
// appears on a stand-in for GitHub and the app finds it by itself.
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { filesOf, manifestOf } from "../bundle.mjs";
import { BUNDLE, MANIFEST, pack } from "../../src/bundle.ts";
import { patience } from "../test-window.mjs";
const asked = [];
let answers = {};
const releases = createServer((req, res) => {
  asked.push({ path: req.url, headers: req.headers });
  const body = answers[req.url];
  res.statusCode = body ? 200 : 404;
  res.end(body);
});
await new Promise((ok) => releases.listen(0, "127.0.0.1", ok));
releases.unref();
const at = "http://127.0.0.1:" + releases.address().port;
/** A release with the app as it is built now, under another number. */
function publish(version, shell) {
  const files = filesOf(".");
  files.set(
    "package.json",
    Buffer.from(
      JSON.stringify({ ...JSON.parse(files.get("package.json")), version }),
    ),
  );
  const page = "/test/app/releases/";
  answers = {
    [page + "latest/download/" + MANIFEST]: manifestOf(files, {
      version,
      notes: "Test",
      shell,
    }),
    [page + "download/v" + version + "/" + BUNDLE]: pack(files),
  };
}
export const start = {
  season: true,
  env: { VESPER_RELEASES: at },
  storage: {
    puzzles: JSON.stringify({ rating: 1310, played: 12840 }),
    activity: JSON.stringify({ "2026-10-02": { puzzles: 12 } }),
    config: JSON.stringify({ preset: "Quick", threads: 2, rev: 2 }),
    "a later key": "“kept”",
  },
};
export default async function check(t) {
  const { app, page, home, room, button, shot, size, assert } = t;
  const file = resolve(home, "my games.vesper"),
    own = join(home, "Vesper Chess QA");
  /** Puts an answer in the place of the two dialogs, which no test can click. */
  const choose = (path) =>
    app.evaluate(({ dialog }, path) => {
      dialog.showSaveDialog = async () =>
        path ? { canceled: false, filePath: path } : { canceled: true };
      dialog.showOpenDialog = async () =>
        path
          ? { canceled: false, filePaths: [path] }
          : { canceled: true, filePaths: [] };
    }, path);
  /** Everything that is saved, in one comparable text. */
  const state = async () => {
    const [games, text, values] = await page.evaluate(async () => {
      const db = await new Promise((ok, fail) => {
        const r = indexedDB.open("vesper", 1);
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error);
      });
      const games = await new Promise((ok) => {
        const r = db.transaction("studies").objectStore("studies").getAll();
        r.onsuccess = () => ok(r.result);
      });
      db.close();
      // As objects, because a gap in a list is not the same as a null.
      const text = JSON.stringify(games, (_, v) =>
        Array.isArray(v) ? { ...v } : v,
      );
      return [games.length, text, { ...localStorage }];
    });
    // The puzzles kept for later belong to one PC and are not in a backup.
    const { bot, "pc.stock": stock, ...rest } = values;
    return {
      games,
      values: rest,
      hash: createHash("sha256").update(text).digest("hex"),
    };
  };
  const settings = async () => {
    await page.getByTitle("Settings").first().click();
    await page.locator(".backup").waitFor();
  };
  const holdings = async () =>
    (await page.locator(".backup-holdings li span").allInnerTexts()).map((s) =>
      s.replace(/\s+/g, " ").trim(),
    );
  const toast = (text) =>
    page.locator(".toast", { hasText: text }).first().waitFor();
  const quit = () => page.locator(".toast").first().click();
  const sizes = [
    [1044, 681],
    [1394, 900],
    [1920, 1080],
  ];
  // Fonts, icons and the tiles have to fit at every size.
  const looks = async (what) => {
    for (const [w, h] of sizes) {
      await size(w, h);
      await page.waitForTimeout(150);
      await shot(what + "-" + w);
      assert.ok(
        await page
          .locator(".modal")
          .evaluate(
            (m) =>
              m.scrollWidth <= m.clientWidth &&
              [...m.querySelectorAll(".backup *, .updates *")].every(
                (x) =>
                  x.scrollWidth <= Math.max(1, x.clientWidth) || !x.clientWidth,
              ),
          ),
        "clipped at " + w,
      );
    }
  };
  // Next to the reviewed games: one whose review was stopped, one against a
  // bot and one from a position of its own.
  await page.evaluate(async () => {
    const db = await new Promise((ok) => {
        const r = indexedDB.open("vesper", 1);
        r.onsuccess = () => ok(r.result);
      }),
      tx = db.transaction("studies", "readwrite"),
      store = tx.objectStore("studies");
    store.get("season-0").onsuccess = (e) => {
      const { source, report, ...game } = e.target.result,
        rows = [];
      for (const i of [0, 1, 4]) rows[i] = report.rows[i];
      store.put({
        ...game,
        id: "stopped",
        report: { ...report, rows, complete: false },
      });
      store.put({
        ...game,
        id: "bot",
        match: { bot: "pip", side: "White", result: "1-0" },
      });
      const pgn =
        '[SetUp "1"]\n[FEN "8/8/8/4k3/8/8/4P3/4K3 w - - 0 1"]\n\n1. Kd2 *';
      store.put({ ...game, id: "position", pgn, original: pgn });
    };
    await new Promise((ok) => (tx.oncomplete = ok));
    db.close();
  });
  await page.reload();
  await page.locator(".home").waitFor();
  await settings();
  const [games, reviews, puzzles, days] = await holdings();
  assert.deepEqual([games, reviews, puzzles], ["33", "30", "12,840"]);
  assert.ok(+days > 5);
  await looks("card");
  // Nothing happens when the person closes the dialog.
  await choose();
  await button("Save a backup").click();
  await button("Save a backup").waitFor();
  assert.ok(!existsSync(file));
  await choose(file);
  await button("Save a backup").click();
  await toast("Backup saved");
  await quit();
  assert.ok(existsSync(file) && !existsSync(file + ".part"));
  const before = await state();
  // Lose everything, and collect a little on the way.
  await page.evaluate(async () => {
    localStorage.clear();
    localStorage.setItem("me", "Blake");
    localStorage.setItem("config", '{"mode":"sf","threads":1,"rev":2}');
    localStorage.setItem("pc.only", "here");
    await new Promise((ok, fail) => {
      const r = indexedDB.open("vesper", 1);
      r.onsuccess = () => {
        const tx = r.result.transaction("studies", "readwrite");
        tx.objectStore("studies").clear();
        tx.oncomplete = () => (r.result.close(), ok());
        tx.onabort = fail;
      };
    });
  });
  await page.reload();
  await page.locator(".home").waitFor();
  const lost = await state();
  assert.equal(lost.games, 1);
  await settings();
  assert.deepEqual(await holdings(), ["0", "0", "0", "0"]);
  await shot("empty");
  // A file that is no backup changes nothing.
  const wrong = resolve(home, "wrong.vesper");
  writeFileSync(wrong, "1. e4 e5");
  await choose(wrong);
  await button("Restore").click();
  await toast("not a Vesper backup");
  await quit();
  writeFileSync(wrong, readFileSync(file).subarray(0, 90000));
  await button("Restore").click();
  await toast("This backup is damaged.");
  await quit();
  // A backup shows what it holds, and can still be left alone.
  await choose(file);
  await button("Restore").click();
  await button("Replace everything").waitFor();
  assert.deepEqual(await holdings(), [
    "0 " + games,
    "0 " + reviews,
    "0 " + puzzles,
    "0 " + days,
  ]);
  await looks("offer");
  // The keyboard stays with the card.
  const focused = () =>
    page.evaluate(() => document.activeElement.textContent.trim());
  assert.equal(await focused(), "Cancel");
  await page.keyboard.press("Enter");
  await button("Restore").waitFor();
  assert.equal(await focused(), "Restore");
  assert.deepEqual(await state(), lost);
  // A failure half way leaves the old state as it was.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    let n = 0;
    IDBObjectStore.prototype.put = function (...args) {
      if (++n > 28) {
        IDBObjectStore.prototype.put = put;
        throw new Error("The disk is full.");
      }
      return put.apply(this, args);
    };
  });
  await button("Restore").click();
  await button("Replace everything").click();
  await toast("The disk is full.");
  await quit();
  assert.deepEqual(await state(), lost);
  // And the app can still save after it.
  await page.keyboard.press("Tab");
  await button("Cancel").click();
  await page.getByTitle("Close").first().click();
  // An open bot game saves itself when the window goes. The backup wins.
  await room("Play bots");
  await page.evaluate(() => localStorage.setItem("bot.live", "late"));
  await settings();
  await button("Restore").click();
  await button("Replace everything").click();
  await toast("Restored 33 games");
  await page.locator(".home").waitFor();
  const after = await state();
  assert.equal(after.games, before.games);
  assert.equal(after.hash, before.hash);
  // This PC keeps its own engine settings and takes the others.
  assert.deepEqual(JSON.parse(after.values.config), {
    preset: "Quick",
    mode: "sf",
    threads: 1,
    rev: 2,
  });
  const { config, ...values } = before.values;
  assert.deepEqual(
    { ...after.values, config },
    { ...values, config, "pc.only": "here" },
  );
  await shot("restored");
  // Values that were still on their way when the app went are taken up at the
  // next start, and win over what the old window saved last.
  await page.evaluate(async () => {
    localStorage.setItem("me", "Late");
    const db = await new Promise((ok) => {
      const r = indexedDB.open("vesper", 1);
      r.onsuccess = () => ok(r.result);
    });
    const { me, ...rest } = localStorage;
    const tx = db.transaction("studies", "readwrite");
    tx.objectStore("studies").put({
      id: "restored-progress",
      pgn: "*",
      storage: { ...rest, me: "Arden" },
    });
    await new Promise((ok) => (tx.oncomplete = ok));
    db.close();
  });
  await page.reload();
  await page.locator(".home").waitFor();
  assert.deepEqual(await state(), after);
  // What was replaced can come back.
  const kept = readdirSync(join(own, "backups"));
  assert.equal(kept.length, 2, "one copy for each try");
  await settings();
  await page.getByRole("button", { name: /^Undo restore/ }).click();
  await button("Replace everything").waitFor();
  assert.deepEqual((await holdings())[0], "33 0");
  await button("Replace everything").click();
  await toast("Restored 0 games");
  assert.deepEqual((await state()).values.me, "Blake");
  copyFileSync(join(own, "backups", kept[0]), wrong);
  await choose(file);
  await settings();
  await button("Restore").click();
  await button("Replace everything").click();
  await toast("Restored 33 games");
  assert.equal((await state()).hash, before.hash);
  assert.equal(readdirSync(join(own, "backups")).length, 3);
  // Two long numbers side by side still fit.
  await page.evaluate(() =>
    localStorage.setItem("puzzles", '{"rating":1310,"played":12901}'),
  );
  await settings();
  await button("Restore").click();
  await button("Replace everything").waitFor();
  assert.equal((await holdings())[2], "12,901 12,840");
  // What stays the same is one number.
  assert.equal((await holdings())[0], "33");
  await looks("wide");
  await button("Cancel").click();
  await page.getByTitle("Close").first().click();
  // The window may not write where nobody asked it to.
  await assert.rejects(
    page.evaluate(() =>
      window.desk.backupWrite("x", new Uint8Array([31, 139])),
    ),
    /Choose where/,
  );
  // Two saves at once end up where each of them was meant to go.
  const other = resolve(home, "other.vesper");
  await page.evaluate(async () => {
    globalThis.first = await window.desk.backupPlace();
  });
  await choose(other);
  await page.evaluate(async () => {
    const second = await window.desk.backupPlace();
    await window.desk.backupWrite(first, new Uint8Array([31, 139, 1]));
    await window.desk.backupWrite(second, new Uint8Array([31, 139, 2]));
  });
  assert.deepEqual(
    [file, other].map((f) => readFileSync(f).at(-1)),
    [1, 2],
  );
  await assert.rejects(
    page.evaluate(() => window.desk.backupKeep(new Uint8Array([1, 2]))),
  );

  // Updates. Until now every look has found nothing and disturbed nobody.
  assert.equal(await page.locator("header .update").count(), 0);
  const base = await page.evaluate(
      async () => (await window.desk.env()).version,
    ),
    next = base.replace(/\d+$/, (n) => +n + 1);
  await settings();
  await button("Check for updates").click();
  await toast("Could not look for updates. Try again later.");
  await quit();
  publish(base, "test");
  await button("Check for updates").click();
  await page.locator(".updates-latest").waitFor();
  await size(1394, 900);
  await shot("latest");
  // Another Electron or engine: the page with the installer, in the browser.
  await app.evaluate(({ shell }) => {
    shell.openExternal = async (url) => void (globalThis.opened = url);
  });
  publish(next, "other");
  // The app may look by itself at this very moment. Then the button is gone.
  await button("Check for updates")
    .click({ timeout: 2000 })
    .catch(() => {});
  await page
    .locator(".updates")
    .getByRole("button", { name: "Get version " + next })
    .click();
  assert.equal(
    await app.evaluate(() => globalThis.opened),
    at + "/test/app/releases/latest",
  );
  await looks("installer");
  await page.reload();
  await page.locator(".home").waitFor();
  publish(next, "test");
  asked.length = 0;
  // Shortly after the start the app looks by itself.
  await page
    .locator("header")
    .getByRole("button", { name: "Restart to update" })
    .waitFor({ timeout: patience });
  await shot("update");
  // Settings has the same offer, without another look.
  await settings();
  await page.locator(".updates .primary", { hasText: "Restart" }).waitFor();
  await page.getByTitle("Close").first().click();
  assert.ok(existsSync(join(own, "updates", next, "dist/main.cjs")));
  assert.equal(
    JSON.parse(readFileSync(join(own, "updates/state.json"))).active,
    next,
  );
  assert.deepEqual(
    asked.map((a) => a.path),
    Object.keys(answers),
  );
  // Nothing about the person or the PC is in the request.
  for (const { headers } of asked) {
    assert.equal(headers["user-agent"], "app-updater/1.0");
    assert.equal(headers["accept-language"], "en");
    assert.ok(!headers.cookie && !headers.referer && !headers.origin);
  }
}
