import { app } from "electron";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Updates, type Channel } from "./updates";
export const testing = app.commandLine.hasSwitch("vesper-test");
export const home = join(
  process.env.LOCALAPPDATA || app.getPath("appData"),
  testing ? "Vesper Chess QA" : "Vesper Chess",
);
mkdirSync(home, { recursive: true });
app.setPath("userData", home);
/** A test's stand-in for GitHub, which never sees a test. */
export const releaseHost =
  (testing && process.env.VESPER_RELEASES) || undefined;
function channel(): Channel | undefined {
  let c: Channel | undefined;
  try {
    c = JSON.parse(readFileSync(join(app.getAppPath(), "update.json"), "utf8"));
  } catch {}
  if (!testing) return c;
  // Tests point at their own folder or server and never at published updates.
  const shell = c?.shell || "test",
    folder = process.env.VESPER_CHANNEL;
  return folder
    ? { folder, shell }
    : releaseHost
      ? { repository: "test/app", shell }
      : undefined;
}
/** Keeps what went wrong with an update, for whoever has to find out why. */
export function log(e: unknown) {
  try {
    appendFileSync(
      join(home, "updates.log"),
      new Date().toISOString() + " " + String(e) + "\n",
    );
  } catch {}
}
export const updates = new Updates(home, app.getVersion(), channel());
