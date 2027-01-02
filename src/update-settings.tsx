// The version of this copy and the search for a newer one.
import { useEffect, useState } from "react";
import { reason } from "./shared";
import { Act } from "./general-rows";
import { Row } from "./kit";
import type { Found } from "./releases";
import type { Env } from "./store";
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
      tell(reason(e));
    }
  }
  const version = "Version " + env.version;
  return (
    <section className="rows updates" aria-label="Version">
      {!env.updates ? (
        <Row note={env.version}>Version</Row>
      ) : typeof found === "object" ? (
        <Act
          name={
            found.page ? "Get version " + found.version : "Restart to update"
          }
          note={version}
          press={() =>
            found.page ? window.desk.openRelease() : window.desk.restart()
          }
        />
      ) : (
        <Act
          name="Check for updates"
          note={
            found === "none" ? (
              <span className="updates-latest" role="status">
                {env.version} is up to date
              </span>
            ) : (
              version
            )
          }
          disabled={found === "looking"}
          press={look}
        />
      )}
    </section>
  );
}
