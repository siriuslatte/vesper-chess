// The version of this copy and the search for a newer one.
import { useEffect, useState } from "react";
import { Icon, Logo } from "./art";
import type { Found } from "./releases";
import type { Env } from "./store";
import "./update-settings.css";
// What was found before Settings was opened is still on offer.
let offered: Found | undefined;
window.desk.updated((found) => (offered = found));
export function UpdateSettings({
  env,
  tell,
}: {
  env: Env;
  tell: (text: string) => void;
}) {
  const [found, set] = useState<Found | "looking" | "none" | undefined>(
    offered,
  );
  useEffect(() => window.desk.updated(set), []);
  async function look() {
    set("looking");
    try {
      set((await window.desk.checkUpdate()) || "none");
    } catch (e) {
      set(undefined);
      tell(String(e).replace(/^.*Error: /s, ""));
    }
  }
  return (
    <section className="updates" aria-label="Version">
      <Logo size={34} />
      <b>Vesper {env.version}</b>
      {found === "none" && (
        <span className="updates-latest" role="status">
          Up to date
        </span>
      )}
      {!env.updates ? null : typeof found === "object" ? (
        <button
          className="primary"
          onClick={() =>
            found.page ? window.desk.openRelease() : window.desk.restart()
          }
        >
          <Icon name="download" />
          {found.page ? "Get version " + found.version : "Restart to update"}
        </button>
      ) : (
        <button
          className="outline"
          disabled={found === "looking"}
          onClick={look}
        >
          <Icon name="flip" />
          Check for updates
        </button>
      )}
    </section>
  );
}
