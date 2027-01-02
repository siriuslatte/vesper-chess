// Saving everything into one file and putting it back, on the General page
// of Settings.
import { useEffect, useMemo, useRef, useState } from "react";
import { about, unpack, type About, type Backup } from "./backup";
import { backup, replace, stored } from "./backup-store";
import { done } from "./general-rows";
import { Say } from "./kit";
import { reason } from "./shared";
import type { Env, Study } from "./store";
const day = (ms: number, month: "short" | "long" = "short") =>
  new Date(ms).toLocaleDateString("en", {
    day: "numeric",
    month,
    year: "numeric",
  });
type Work = { name: "Saving" | "Reading" | "Restoring"; done: number };
/** One job at a time. It goes on while the student looks at other pages. */
export function useBackup({
  env,
  items,
  tell,
}: {
  env: Env;
  items: Study[];
  tell: (text: string) => void;
}) {
  const [work, set] = useState<Work>(),
    [found, ask] = useState<Backup>(),
    [kept, keep] = useState<number>();
  // The button that was used gets the focus again when it comes back.
  const used = useRef("");
  useEffect(() => {
    window.desk.backupKept().then(keep, () => {});
  }, []);
  const now = useMemo(() => about(stored(), items), [items]),
    next = useMemo(() => found && about(found.storage, found.games), [found]);
  /** Shows the progress of a job and tells its trouble. */
  async function run(name: Work["name"], job: () => Promise<unknown>) {
    set({ name, done: 0 });
    try {
      await job();
    } catch (e) {
      tell(reason(e));
    }
    set(undefined);
  }
  const step = (name: Work["name"], from: number, to: number) => (n: number) =>
    set({ name, done: from + n * (to - from) });
  const save = () => {
    used.current = "save";
    return run("Saving", async () => {
      const place = await window.desk.backupPlace();
      if (!place) return;
      const bytes = await backup(env.version, step("Saving", 0, 1));
      await window.desk.backupWrite(place, bytes);
      tell("Backup saved");
    });
  };
  const open = (last = false) => {
    used.current = last ? "undo" : "open";
    return run("Reading", async () => {
      const bytes = await (last
        ? window.desk.backupLast()
        : window.desk.backupOpen());
      if (bytes) ask(await unpack(bytes, step("Reading", 0, 1)));
    });
  };
  const restore = () =>
    run("Restoring", async () => {
      // First a copy of what is there now, then the change.
      const undo = used.current === "undo",
        bytes = await backup(env.version, step("Restoring", 0, 0.5));
      await window.desk.backupKeep(bytes, undo);
      await replace(found!, step("Restoring", 0.5, 1));
      if (undo) await window.desk.backupUsed().catch(() => {});
      await window.desk.reload();
      // The window goes away from here on.
      await new Promise(() => {});
    });
  const cancel = () => ask(undefined);
  return { work, found, kept, used, now, next, save, open, restore, cancel };
}
export type Backups = ReturnType<typeof useBackup>;
/** Whether one is made every week, and how that went the last time. */
function Weekly() {
  const [on, set] = useState(localStorage.getItem("pc.weekly") !== "off"),
    [info, learn] = useState<{ last?: number; failed: boolean }>();
  useEffect(() => {
    window.desk.weeklyInfo().then(learn, () => {});
  }, []);
  return (
    <button
      className="entry backup-weekly"
      role="switch"
      aria-checked={on}
      onClick={() => {
        localStorage.setItem("pc.weekly", on ? "off" : "on");
        set(!on);
      }}
    >
      <b>A backup every week</b>
      {on && info?.failed ? (
        <i className="bad">Last one failed</i>
      ) : (
        info?.last && <i className="soft">{day(info.last)}</i>
      )}
      <span className="note">{on ? "On" : "Off"}</span>
    </button>
  );
}
const kinds: [key: keyof About, one: string][] = [
  ["games", "Game"],
  ["reviews", "Review"],
  ["puzzles", "Puzzle"],
  ["days", "Day"],
];
const count = (n: number) => n.toLocaleString("en"),
  kind = (one: string, n: number) => one + (n === 1 ? "" : "s");
/** Stands in the place of the buttons while the work runs, and fills. */
const Working = ({ name, done: share }: Work) => (
  <div
    className="working"
    role="progressbar"
    aria-label={name}
    aria-valuenow={Math.round(share * 100)}
    style={done(share)}
  >
    {name}
  </div>
);
export function BackupSettings({ work, kept, used, now, save, open }: Backups) {
  const buttons = [
    <button key="save" autoFocus={used.current === "save"} onClick={save}>
      Save a backup
    </button>,
    <button
      key="open"
      autoFocus={used.current === "open"}
      onClick={() => open()}
    >
      Restore
    </button>,
  ];
  // On a new PC there is nothing to save yet, but maybe something to bring.
  if (!now.games && !now.puzzles && !now.days) buttons.reverse();
  return (
    <section className="backup" aria-label="Backup">
      <Weekly />
      <div className="seg">
        {work ? (
          <Working {...work} />
        ) : (
          <>
            {buttons}
            {kept && (
              <button
                autoFocus={used.current === "undo"}
                onClick={() => open(true)}
              >
                Undo restore · {day(kept)}
              </button>
            )}
          </>
        )}
      </div>
      <ul className="backup-holdings">
        {kinds.map(([key, one]) => (
          <li key={key}>
            <span>
              <b>{count(now[key])}</b>
            </span>
            {kind(one, now[key])}
          </li>
        ))}
      </ul>
    </section>
  );
}
/** A backup that was opened, and what it would change. */
export function Offer({ work, found, now, next, restore, cancel }: Backups) {
  const { made } = found!.head;
  return (
    <>
      <Say>
        {(made > 0 ? "This backup is from " + day(made, "long") + ". " : "") +
          "I’ll keep a copy of what you have now."}
      </Say>
      <ul className="rows tall backup backup-holdings" aria-label="Backup">
        {kinds.map(([key, one]) => {
          const then = next![key],
            turn = Math.sign(then - now[key]);
          return (
            <li className="entry" key={key} data-turn={turn}>
              <b>{kind(one, then)}</b>
              <span>
                {!!turn && <s>{count(now[key])}</s>} <b>{count(then)}</b>
              </span>
            </li>
          );
        })}
      </ul>
      {work ? (
        // Nothing else can be pressed until the window comes back.
        <div className="acts cover">
          <Working {...work} />
        </div>
      ) : (
        <div className="acts">
          <button autoFocus onClick={cancel}>
            Cancel
          </button>
          <button className="sure" onClick={restore}>
            Replace everything
          </button>
        </div>
      )}
    </>
  );
}
