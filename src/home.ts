import { app } from "electron";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Updates, type Channel } from "./updates";
export const testing = app.commandLine.hasSwitch("vesper-test");
export const home = join(
  process.env.LOCALAPPDATA || app.getPath("appData"),
  testing ? "Vesper Chess QA" : "Vesper Chess",
);
mkdirSync(home, { recursive: true });
app.setPath("userData", home);
function channel(): Channel | undefined {
  try {
    const c = JSON.parse(
      readFileSync(join(app.getAppPath(), "update.json"), "utf8"),
    ) as Channel;
    // Tests point at their own folder and never at published updates.
    if (testing)
      return process.env.VESPER_CHANNEL
        ? { ...c, folder: process.env.VESPER_CHANNEL }
        : undefined;
    return c;
  } catch {}
}
export const updates = new Updates(home, app.getVersion(), channel());
