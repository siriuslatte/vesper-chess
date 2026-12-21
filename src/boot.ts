// Installed entry point. Starts the newest working version of the app code.
import { app } from "electron";
import { join } from "node:path";
import { home, updates } from "./home";
import { appendFileSync } from "node:fs";
const log = (e: unknown) => {
  try {
    appendFileSync(
      join(home, "updates.log"),
      new Date().toISOString() + " " + String(e) + "\n",
    );
  } catch {}
};
if (!app.requestSingleInstanceLock()) app.quit();
else {
  try {
    updates.pull(app.getVersion());
  } catch (e) {
    log(e);
  }
  let chosen: ReturnType<typeof updates.pick>;
  try {
    chosen = updates.pick();
  } catch (e) {
    log(e);
  }
  const installed = join(app.getAppPath(), "dist/main.cjs");
  if (!chosen) require(installed);
  else
    try {
      require(join(chosen.dir, "dist/main.cjs"));
    } catch (e) {
      log("Update " + chosen.version + " did not start. " + e);
      updates.reject(chosen.version);
      app.relaunch();
      app.exit();
    }
}
