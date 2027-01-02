// Publishes good and broken updates and checks what the installed app does
// with them, once from a folder on this PC and once from a local stand-in for
// the releases on GitHub. Never touches release/updates.
//   node scripts/update-smoke.mjs [folder|releases] [--packed]
// Without --packed it runs the app as it was just built.
import { moment, painting, patience } from "./test-window.mjs";
import { _electron } from "playwright-core";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import assert from "node:assert/strict";
import { filesOf, manifestOf } from "./bundle.mjs";
import { BUNDLE, MANIFEST, pack } from "../src/bundle.ts";
const packed = process.argv.includes("--packed"),
  asked = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const exe = resolve(
    packed
      ? "release/Vesper-Bots/Vesper.exe"
      : "node_modules/electron/dist/electron.exe",
  ),
  app = packed ? "release/Vesper-Bots/resources/app" : ".";
const base = JSON.parse(
  readFileSync(join(app, "package.json"), "utf8"),
).version;
const shell = packed
  ? JSON.parse(readFileSync(join(app, "update.json"), "utf8")).shell
  : "test";
const next = (n) => base.replace(/\d+$/, (p) => +p + n);
// Other copies may be running on this PC. This one is known by its mark.
const mark = "--vesper-run=" + process.pid + "-" + Date.now();
const args = [
  ...(packed ? [] : [resolve(".")]),
  "--vesper-test",
  mark,
  ...painting,
];
const running = () =>
  execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      "Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'Vesper.exe','electron.exe' -and $_.CommandLine -notmatch '--type=' -and \"$($_.CommandLine)\".Contains('" +
        mark +
        "') } | ForEach-Object { $_.ProcessId }",
    ],
    { encoding: "utf8", windowsHide: true },
  )
    .split(/\s+/)
    .filter(Boolean)
    .map(Number);
const stop = async () => {
  for (const pid of running())
    try {
      process.kill(pid);
    } catch {}
  await until("exit", () => !running().length);
};
const until = async (what, test) => {
  for (const end = Date.now() + patience; Date.now() < end;) {
    try {
      if (test()) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw Error("Timed out: " + what);
};
const version = (page) =>
  page.evaluate(async () => (await window.desk.env()).version);
/** Where versions come from, and how a running app gets to hear of them. */
const ways = {
  folder(work) {
    const channel = join(work, "channel");
    mkdirSync(channel, { recursive: true });
    return {
      env: { VESPER_CHANNEL: channel },
      publish(version, files, list) {
        for (const [name, data] of files) {
          const to = join(channel, version, name);
          mkdirSync(dirname(to), { recursive: true });
          writeFileSync(to, data);
        }
        writeFileSync(join(channel, "latest.json"), list);
      },
      // An open app sees it within seconds.
      look: async () => {},
      // The folder is read at the start.
      bring: async () => {},
    };
  },
  async releases() {
    let answers = {};
    const server = createServer((req, res) => {
      res.statusCode = answers[req.url] ? 200 : 404;
      res.end(answers[req.url]);
    });
    await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
    server.unref();
    const page = "/test/app/releases/";
    return {
      env: { VESPER_RELEASES: "http://127.0.0.1:" + server.address().port },
      publish(version, files, list) {
        answers = {
          [page + "latest/download/" + MANIFEST]: list,
          [page + "download/v" + version + "/" + BUNDLE]: pack(files),
        };
      },
      async look(page) {
        await page.getByTitle("Settings").first().click();
        await page.getByRole("button", { name: "Check for updates" }).click();
        await page
          .locator(".updates button", { hasText: "Restart to update" })
          .waitFor();
        await page.getByTitle("Close").first().click();
      },
      // Fetched while the app is open, and used by the start after that.
      async bring(open, there) {
        const { a } = await open();
        await until("download", there);
        await a.close();
      },
    };
  },
};
async function run(name) {
  const work = resolve(".tmp/update-smoke-" + name);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  const way = await ways[name](work);
  const env = { ...process.env, LOCALAPPDATA: work, ...way.env };
  const state = () =>
    JSON.parse(
      readFileSync(join(work, "Vesper Chess QA/updates/state.json"), "utf8"),
    );
  /** The app as it is, under another number and with one file replaced. */
  function publish(version, file, text) {
    const files = filesOf(app),
      pkg = JSON.parse(files.get("package.json"));
    files.set("package.json", Buffer.from(JSON.stringify({ ...pkg, version })));
    if (file) files.set(file, Buffer.from(text));
    way.publish(
      version,
      files,
      manifestOf(files, { version, notes: "Test " + version, shell }),
    );
  }
  const open = async () => {
    const a = await _electron.launch({ executablePath: exe, args, env });
    const page = await a.firstWindow();
    page.setDefaultTimeout(moment);
    await page.locator(".home").waitFor();
    return { a, page };
  };
  const bring = (v) => way.bring(open, () => state().active === v);
  // A broken start hands over to a new process, which is nobody's child.
  const launch = () =>
    void _electron
      .launch({ executablePath: exe, args, env, timeout: 8000 })
      .catch(() => {});
  let { a, page } = await open();
  assert.equal(await version(page), base);
  publish(next(1));
  await way.look(page);
  // It stands in the bar, whatever page is open.
  const update = page.getByRole("button", { name: "Update", exact: true });
  await update.waitFor();
  await page.screenshot({ path: ".tmp/v-update-" + name + ".png" });
  const first = running();
  assert.equal(first.length, 1);
  await update.click().catch(() => {});
  await until("restart", () => {
    const now = running();
    return now.length && !now.some((p) => first.includes(p));
  });
  await until("confirmation", () => state().good === next(1));
  await stop();
  console.log(
    name + ": found while running, installed and restarted by itself",
  );

  publish(next(2), "dist/main.cjs", "throw Error('broken')");
  await bring(next(2));
  launch();
  await until("crash rollback", () => state().bad.includes(next(2)));
  assert.equal(state().active, next(1));
  // The process that takes over starts the version before it.
  await until("second start", () => running().length);
  await new Promise((r) => setTimeout(r, 9000));
  assert.equal(state().good, next(1));
  await stop();
  console.log(
    name + ": an update that crashes is dropped for the last good one",
  );

  publish(next(3), "dist/ui.js", "throw Error('blank window')");
  await bring(next(3));
  launch();
  await until("blank window rollback", () => state().bad.includes(next(3)));
  assert.equal(state().active, next(1));
  await new Promise((r) => setTimeout(r, 4000));
  await stop();
  console.log(name + ": an update with a dead window is dropped too");

  publish(next(4));
  await bring(next(4));
  ({ a, page } = await open());
  await page.getByText("Updated to " + next(4)).waitFor();
  assert.equal(await version(page), next(4));
  await page.screenshot({ path: ".tmp/v-updated-" + name + ".png" });
  await a.close();
  console.log(name + ": the next good update is used at the next start");
}
try {
  for (const name of asked.length ? asked : Object.keys(ways)) await run(name);
} finally {
  await stop();
}
process.exit();
