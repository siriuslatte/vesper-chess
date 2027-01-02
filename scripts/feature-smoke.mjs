// The newer features in the real app, one short check each.
//   node scripts/feature-smoke.mjs [name…] [--packed] [--part=2/5]
// Every file in scripts/checks is one check. It gets an app of its own with a
// fresh profile, so checks neither share data nor depend on their order:
//   export const start = { season: true, storage: { sound: "off" }, serve }
//   export default async function check(t) { … }
// `season` fills the library with ten weeks of reviewed games of a student
// called Arden, `storage` sets saved values, and `serve(url, res)` answers as
// the internet would, under the paths that src/main.ts gives the test server.
import { moment, painting } from "./test-window.mjs";
import { _electron } from "playwright-core";
import { createServer } from "node:http";
import { mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { season, STUDENT } from "../tests/season.ts";
const packed = process.argv.includes("--packed"),
  asked = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const folder = new URL("checks/", import.meta.url);
let names = readdirSync(folder)
  .filter((f) => f.endsWith(".mjs"))
  .map((f) => f.slice(0, -4))
  .filter((n) => !asked.length || asked.includes(n));
if (!names.length) throw Error("No such check: " + asked.join(", "));
// Several machines share the checks. A long one takes longer, so each goes to
// the part with the least to read so far, the longest first.
const [, part, parts] =
  process.argv
    .join(" ")
    .match(/--part=(\d+)\/(\d+)/)
    ?.map(Number) ?? [];
if (parts) {
  const size = (n) => statSync(new URL(n + ".mjs", folder)).size,
    shares = Array.from({ length: parts }, () => ({ sum: 0, names: [] }));
  for (const n of names.toSorted((a, b) => size(b) - size(a))) {
    const least = shares.reduce((a, b) => (b.sum < a.sum ? b : a));
    least.sum += size(n);
    least.names.push(n);
  }
  names = shares[part - 1].names.sort();
}
async function run(name) {
  const { default: check, start = {} } = await import(
    "./checks/" + name + ".mjs"
  );
  const home = resolve(".tmp/check-" + name);
  rmSync(home, { recursive: true, force: true });
  mkdirSync(home, { recursive: true });
  const requests = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://local");
    requests.push({ url, agent: req.headers["user-agent"] });
    res.setHeader("content-type", "application/json");
    if (start.serve?.(url, res)) return;
    res.statusCode = 404;
    res.end("{}");
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const app = await _electron.launch({
    executablePath: resolve(
      packed
        ? "release/Vesper-Bots/Vesper.exe"
        : "node_modules/electron/dist/electron.exe",
    ),
    args: [...(packed ? [] : ["."]), "--vesper-test", ...painting],
    env: {
      ...process.env,
      LOCALAPPDATA: home,
      VESPER_OPENINGS: "http://127.0.0.1:" + server.address().port,
      ...start.env,
    },
  });
  const errors = [];
  let page;
  try {
    page = await app.firstWindow();
    // "Show desktop" minimizes this window too, though nobody sees it. It then
    // has no size and paints nothing, and whatever waits for it hangs. So it
    // comes back, without taking the focus.
    await app.evaluate(({ BrowserWindow }) => {
      const [win] = BrowserWindow.getAllWindows();
      win.on("minimize", () => setTimeout(() => win.showInactive(), 100));
    });
    page.on("pageerror", (e) => errors.push(String(e)));
    page.setDefaultTimeout(moment);
    // The welcome of the first start is a second one, in front of Home.
    await page.locator(".stage").first().waitFor();
    if (start.season || start.storage) {
      const storage = {
        // No puzzles are fetched ahead, so a check can count its requests.
        "pc.stock": "off",
        ...(start.season && {
          me: STUDENT,
          autoReview: "off",
        }),
        ...start.storage,
      };
      await page.evaluate(
        async ([games, storage]) => {
          for (const [k, v] of Object.entries(storage))
            localStorage.setItem(k, v);
          const db = await new Promise((ok, fail) => {
            const r = indexedDB.open("vesper", 1);
            r.onsuccess = () => ok(r.result);
            r.onerror = () => fail(r.error);
          });
          await new Promise((ok, fail) => {
            const tx = db.transaction("studies", "readwrite");
            for (const g of games) tx.objectStore("studies").put(g);
            tx.oncomplete = ok;
            tx.onabort = () => fail(tx.error);
          });
          db.close();
        },
        [start.season ? season() : [], storage],
      );
      await page.reload();
      await page.locator(".stage").first().waitFor();
    }
    const square = (s) => page.locator("[data-square=" + s + "]").first();
    await check({
      app,
      page,
      home,
      requests,
      errors,
      assert,
      square,
      /** A button by its exact name. */
      button: (name) => page.getByRole("button", { name, exact: true }).first(),
      /** Opens a room by its name in the header. */
      room: (title) => page.locator('header [title^="' + title + '"]').click(),
      /** Opens a game from the list, by something that its row says. */
      game: async (text = "") => {
        const row = page.locator(".game").filter({ hasText: text }).first(),
          name = row.locator(".name");
        // The first click puts it on the board.
        if ((await row.getAttribute("aria-current")) === null)
          await name.click();
        await name.click();
      },
      /** Opens a review as the message of Windows does, by the id of its game. */
      review: async (id) => {
        await app.evaluate(
          ({ BrowserWindow }, id) =>
            BrowserWindow.getAllWindows()[0].webContents.send("openReview", id),
          id,
        );
        await page.locator(".stage.review").waitFor();
      },
      /** Plays a move such as "e2e4" once the piece is the student's to play. */
      move: async (m) => {
        await page.locator("[data-square=" + m.slice(0, 2) + "].own").waitFor();
        await square(m.slice(0, 2)).click();
        await square(m.slice(2, 4)).click();
      },
      /** Saves a picture as .tmp/check-<name>-<what>.png. */
      shot: (what) =>
        page.screenshot({ path: ".tmp/check-" + name + "-" + what + ".png" }),
      /**
       * Gives the page exactly this size. The smallest window leaves it
       * 1044 x 681. A test window loses its frame but still gets the room for
       * one, and a busy PC can lose the request, so it is looked at and asked
       * for again. The same size once more would be no request at all, which
       * is why a retry goes over another one.
       */
      size: async (width, height) => {
        const until = performance.now() + moment;
        let [w, h] = [width, height],
          now;
        for (;;) {
          await app.evaluate(
            ({ BrowserWindow }, [w, h]) => {
              const [win] = BrowserWindow.getAllWindows();
              win.setMinimumSize(1, 1);
              win.setContentSize(w + 7, h + 7);
              win.setContentSize(w, h);
            },
            [w, h],
          );
          for (let n = 0; n < 8; n++) {
            await new Promise((ok) => setTimeout(ok, 50));
            now = await page.evaluate(() => [innerWidth, innerHeight]);
            if (now[0] === width && now[1] === height) return;
          }
          assert.ok(
            performance.now() < until,
            "The page is " +
              now.join(" x ") +
              ", not " +
              width +
              " x " +
              height,
          );
          // The frame is a few pixels. More than that is a lost request.
          const [x, y] = [now[0] - width, now[1] - height],
            frame = Math.abs(x) < 60 && Math.abs(y) < 60;
          w = frame ? w - x : width;
          h = frame ? h - y : height;
        }
      },
    });
    assert.deepEqual(errors, []);
  } catch (e) {
    await page
      ?.screenshot({ path: ".tmp/check-" + name + "-failed.png" })
      .catch(() => {});
    throw e;
  } finally {
    await app.close();
    server.close();
  }
}
// A check that fails does not keep the others from running, so one round tells
// everything that is wrong.
const failed = [];
for (const name of names) {
  const from = performance.now();
  let word = " passed in ";
  try {
    await run(name);
  } catch (e) {
    word = " FAILED after ";
    failed.push(name);
    console.error(e);
  }
  console.log(
    name + word + ((performance.now() - from) / 1000).toFixed(1) + " s",
  );
}
if (failed.length) {
  console.error("Failed: " + failed.join(", "));
  process.exitCode = 1;
}
