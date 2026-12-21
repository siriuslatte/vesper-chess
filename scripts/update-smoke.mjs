// Publishes good and broken updates to a private test folder and checks what
// the packaged app does with them. Never touches release/updates.
import { _electron } from "playwright-core";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
const exe = resolve("release/Vesper-Bots/Vesper.exe"),
  work = resolve(".tmp/update-smoke"),
  channel = join(work, "channel");
rmSync(work, { recursive: true, force: true });
mkdirSync(channel, { recursive: true });
const app = "release/Vesper-Bots/resources/app/";
const base = JSON.parse(readFileSync(app + "package.json", "utf8")).version;
const { shell } = JSON.parse(readFileSync(app + "update.json", "utf8"));
const next = (n) => base.replace(/\d+$/, (p) => +p + n);
function publish(version, edit = () => {}) {
  const to = join(channel, version);
  for (const d of ["dist", "assets", "package.json"])
    cpSync(app + d, join(to, d), { recursive: true });
  const pkg = JSON.parse(readFileSync(join(to, "package.json"), "utf8"));
  writeFileSync(join(to, "package.json"), JSON.stringify({ ...pkg, version }));
  edit(to);
  const files = {};
  for (const e of readdirSync(to, { recursive: true, withFileTypes: true }))
    if (e.isFile()) {
      const full = join(e.parentPath, e.name);
      files[full.slice(to.length + 1).replaceAll("\\", "/")] = createHash(
        "sha256",
      )
        .update(readFileSync(full))
        .digest("hex");
    }
  writeFileSync(
    join(channel, "latest.json"),
    JSON.stringify({ version, notes: "Test " + version, shell, files }),
  );
}
const env = { ...process.env, LOCALAPPDATA: work, VESPER_CHANNEL: channel };
const open = async () => {
  const a = await _electron.launch({
    executablePath: exe,
    args: ["--vesper-test"],
    env,
  });
  const page = await a.firstWindow();
  page.setDefaultTimeout(30000);
  return { a, page };
};
const running = () =>
  execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      "Get-CimInstance Win32_Process -Filter \"Name='Vesper.exe'\" | Where-Object { $_.ExecutablePath -eq '" +
        exe +
        "' -and $_.CommandLine -notmatch '--type=' -and $_.CommandLine -match 'vesper-test' } | ForEach-Object { $_.ProcessId }",
    ],
    { encoding: "utf8", windowsHide: true },
  )
    .split(/\s+/)
    .filter(Boolean)
    .map(Number);
const stop = () => {
  for (const pid of running())
    try {
      process.kill(pid);
    } catch {}
};
const until = async (what, test, ms = 45000) => {
  for (const end = Date.now() + ms; Date.now() < end;) {
    if (test()) return;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw Error("Timed out: " + what);
};
const state = () =>
  JSON.parse(
    readFileSync(join(work, "Vesper Chess QA/updates/state.json"), "utf8"),
  );
const version = (page) =>
  page.evaluate(async () => (await window.desk.env()).version);
try {
  let { a, page } = await open();
  await page.locator(".board").waitFor();
  assert.equal(await version(page), base);
  publish(next(1));
  await page.getByRole("button", { name: "Restart to update" }).waitFor();
  await page.screenshot({ path: ".tmp/v-update.png" });
  const first = running();
  await page
    .getByRole("button", { name: "Restart to update" })
    .click()
    .catch(() => {});
  await until("restart", () => {
    const now = running();
    return now.length && !now.some((p) => first.includes(p));
  });
  await until("confirmation", () => state().good === next(1));
  stop();
  await until("exit", () => !running().length);
  console.log("Found while running, installed and restarted by itself");

  publish(next(2), (to) =>
    writeFileSync(join(to, "dist/main.cjs"), "throw Error('broken')"),
  );
  // The broken start hands over to a new process, so run it directly.
  const launch = () =>
    _electron
      .launch({
        executablePath: exe,
        args: ["--vesper-test"],
        env,
        timeout: 8000,
      })
      .catch(() => {});
  void launch();
  await until("crash rollback", () => state().bad.includes(next(2)));
  assert.equal(state().active, next(1));
  await new Promise((r) => setTimeout(r, 9000));
  stop();
  await until("exit", () => !running().length);
  console.log("An update that crashes is dropped for the last good version");

  publish(next(3), (to) =>
    writeFileSync(join(to, "dist/ui.js"), "throw Error('blank window')"),
  );
  void launch();
  await until(
    "blank window rollback",
    () => state().bad.includes(next(3)),
    60000,
  );
  assert.equal(state().active, next(1));
  await new Promise((r) => setTimeout(r, 4000));
  stop();
  await until("exit", () => !running().length);
  console.log("An update with a dead window is dropped too");

  publish(next(4));
  ({ a, page } = await open());
  await page.getByText("Updated to " + next(4)).waitFor();
  assert.equal(await version(page), next(4));
  await page.screenshot({ path: ".tmp/v-updated.png" });
  await a.close();
  console.log("The next good update installs at startup");
} finally {
  stop();
}
process.exit();
