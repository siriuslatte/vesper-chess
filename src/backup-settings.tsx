// Saving everything into one file and putting it back, on the General page
// of Settings.
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, Logo } from "./art";
import { about, unpack, type About, type Backup } from "./backup";
import { backup, replace, stored } from "./backup-store";
import { RoomIcon } from "./rooms";
import { Switch } from "./general-rows";
import type { Env, Study } from "./store";
import "./backup.css";
const day = (ms: number) =>
  new Date(ms).toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
/** Whether one is made every week, and how that went the last time. */
function Weekly() {
  const [on, set] = useState(localStorage.getItem("pc.weekly") !== "off"),
    [info, learn] = useState<{ last?: number; failed: boolean }>();
  useEffect(() => {
    window.desk.weeklyInfo().then(learn, () => {});
  }, []);
  return (
    <div className="backup-weekly">
      <b>Every week</b>
      <span className={on && info?.failed ? "failed" : ""}>
        {on && info?.failed
          ? "The last one could not be saved"
          : info?.last && day(info.last)}
      </span>
      <Switch
        name="A backup every week"
        on={on}
        set={(next) => {
          localStorage.setItem("pc.weekly", next ? "on" : "off");
          set(next);
        }}
      />
    </div>
  );
}
/** The reason alone, without the wrapping that comes with a request. */
const reason = (e: unknown) => String(e).replace(/^.*Error: /s, "");
const Calendar = () => (
  <svg className="room-icon" viewBox="0 0 28 28" fill="none" aria-hidden>
    <rect x="3" y="5" width="22" height="20" rx="4" fill="#e9edde" />
    <path d="M3 9a4 4 0 0 1 4-4h14a4 4 0 0 1 4 4v2.500H3z" fill="#c4714f" />
    <path
      d="M9 3v4.500M19 3v4.500"
      stroke="#7d8b84"
      strokeWidth="2.200"
      strokeLinecap="round"
    />
    <path
      d="M9 18l3.400 3.300L19.500 14.500"
      stroke="#6f9a45"
      strokeWidth="2.800"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
const kinds: { key: keyof About; one: string; icon: React.ReactNode }[] = [
  { key: "games", one: "game", icon: <RoomIcon name="library" /> },
  { key: "reviews", one: "review", icon: <RoomIcon name="review" /> },
  { key: "puzzles", one: "puzzle", icon: <RoomIcon name="puzzles" /> },
  { key: "days", one: "day", icon: <Calendar /> },
];
const count = (n: number) => n.toLocaleString("en");
/** What there is now, or what a backup would turn it into. */
function Holdings({ now, next }: { now: About; next?: About }) {
  return (
    <ul className="backup-holdings">
      {kinds.map(({ key, one, icon }) => (
        <li key={key} data-turn={next && Math.sign(next[key] - now[key])}>
          {icon}
          <span>
            {next && next[key] !== now[key] && (
              <>
                <s>{count(now[key])}</s>
                <Icon name="next" size={10} />
              </>
            )}
            <b>{count((next || now)[key])}</b>
          </span>
          <small>{one + ((next || now)[key] === 1 ? "" : "s")}</small>
        </li>
      ))}
    </ul>
  );
}
type Work = { name: "Saving" | "Reading" | "Restoring"; done: number };
export function BackupSettings({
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
    next = useMemo(() => found && about(found.storage, found.games), [found]),
    // On a new PC there is nothing to save yet, but maybe something to bring.
    empty = !now.games && !now.puzzles && !now.days;
  /** One job at a time, with its progress on show and its trouble told. */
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
  const bar = work && (
    <progress aria-label={work.name} value={work.done} max={1} />
  );
  if (work?.name === "Restoring")
    return (
      <div className="backup-cover" role="status">
        <Logo size={64} />
        <b>Restoring</b>
        {bar}
      </div>
    );
  return (
    <section className="backup" aria-label="Backup">
      <h3>
        Backup
        {found && found.head.made > 0 && <time>{day(found.head.made)}</time>}
      </h3>
      <Holdings now={now} next={next} />
      {work ? (
        <div className="backup-work" role="status">
          {work.name}
          {bar}
        </div>
      ) : found ? (
        <div className="backup-actions">
          <button className="backup-replace" onClick={restore}>
            <Icon name="undo" />
            Replace everything
          </button>
          <button className="outline" autoFocus onClick={() => ask(undefined)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="backup-actions">
          <button
            className={empty ? "outline" : "primary"}
            autoFocus={used.current === "save"}
            onClick={save}
          >
            <Icon name="download" />
            Save a backup
          </button>
          <button
            className={empty ? "primary" : "outline"}
            autoFocus={used.current === "open"}
            onClick={() => open()}
          >
            <Icon name="upload" />
            Restore
          </button>
          {kept && (
            <button
              className="backup-undo"
              autoFocus={used.current === "undo"}
              onClick={() => open(true)}
            >
              Undo restore · {day(kept)}
            </button>
          )}
        </div>
      )}
      {!work && !found && <Weekly />}
    </section>
  );
}
