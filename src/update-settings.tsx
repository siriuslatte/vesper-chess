// The version of this copy and the search for a newer one.
import type { Env } from "./store";
export function UpdateSettings({
  env,
  tell,
}: {
  env: Env;
  tell: (text: string) => void;
}) {
  return (
    <div className="version">
      <small>
        Vesper {env.version}
        {env.updates && " · Updates install automatically"}
      </small>
      {env.updates && (
        <button
          onClick={async () => {
            const found = await window.desk.checkUpdate();
            tell(
              found
                ? "Version " + found + " is ready. Restart Vesper to use it."
                : "Vesper is up to date.",
            );
          }}
        >
          Check for updates
        </button>
      )}
    </div>
  );
}
