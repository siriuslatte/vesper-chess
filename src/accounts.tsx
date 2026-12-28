// Connecting a chess account and keeping the library up to date with it.
import { useEffect, useRef, useState } from "react";
import { Icon } from "./art";
import { breather } from "./breathe";
import { begin, dig, digging, halted, reached, shareOf } from "./history";
import { sites, speeds, type Site, type Speed } from "./online";
import type { Study } from "./store";
import {
  ago,
  look,
  readAccounts,
  sameAccount,
  siteName,
  speedName,
  switched,
  trouble,
  validName,
  type Account,
} from "./sync";
const EVERY = 10 * 60000;
/** A break between two steps back, and one when a site has had enough. */
const STEP = 400,
  REST = 65000;
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/** Games the student deleted. They are not fetched a second time. */
function dropped() {
  try {
    return new Set<string>(JSON.parse(localStorage.getItem("dropped") || "[]"));
  } catch {
    return new Set<string>();
  }
}
/**
 * The connected accounts, and the checks for new games: shortly after the
 * app opens, every ten minutes, and when its window comes back to the front,
 * which is what happens right after a game somewhere else.
 */
export function useAccounts(
  items: Study[],
  add: (list: Study[]) => void,
  tell: (text: string) => void,
  /** True while a file fills the library, which a game must not enter twice. */
  held: () => boolean = () => false,
) {
  const [accounts, set] = useState(() =>
    readAccounts(localStorage.getItem("accounts")),
  );
  const [busy, setBusy] = useState(false),
    [problem, setProblem] = useState("");
  const live = useRef({
    items,
    accounts,
    busy: false,
    asked: 0,
    back: false,
    held,
  });
  live.current.items = items;
  live.current.held = held;
  function keep(list: Account[]) {
    live.current.accounts = list;
    set(list);
    try {
      localStorage.setItem("accounts", JSON.stringify(list));
    } catch {}
  }
  /** Brings in new games, or a page of older ones. Returns how many came. */
  async function sync(only?: Account, older = false, quiet = false) {
    const now = live.current;
    if (now.busy || !now.accounts.length) return 0;
    now.busy = true;
    now.asked = Date.now();
    setBusy(true);
    setProblem("");
    let count = 0,
      more = false,
      failed = "";
    // Accounts can come and go while this runs, so the next one is looked up.
    const done: Account[] = [];
    for (;;) {
      const a = now.accounts.find(
        (x) =>
          (!only || sameAccount(x, only)) &&
          !done.some((y) => sameAccount(x, y)),
      );
      if (!a) break;
      done.push(a);
      try {
        const left = await look(
          {
            account: () => now.accounts.find((x) => sameAccount(x, a)),
            items: () => now.items,
            dropped,
            ask: (x, range) => window.desk.games(x.site, x.name, range),
            keep(account, added) {
              if (added.length) {
                now.items = [...added, ...now.items];
                add(added);
                count += added.length;
              }
              keep(now.accounts.map((x) => (sameAccount(x, a) ? account : x)));
            },
          },
          older,
        );
        more ||= left;
      } catch (e) {
        failed = trouble(e, a.site);
      }
    }
    now.busy = false;
    setBusy(false);
    setProblem(failed);
    if (count)
      tell(count + (count === 1 ? " new game" : " new games") + " imported");
    else if (!quiet)
      tell(
        failed ||
          (more ? "None found yet" : older ? "No older games" : "No new games"),
      );
    return count;
  }
  /** Goes back through the older games, for as long as nobody pauses it. */
  async function goBack() {
    const now = live.current;
    if (now.back) return;
    now.back = true;
    const breathe = breather();
    for (;;) {
      while (now.held()) await pause(1000);
      const a = now.accounts.find(digging);
      if (!a) break;
      try {
        const how = await dig({
          account: () => now.accounts.find((x) => sameAccount(x, a)),
          items: () => now.items,
          dropped,
          ask: (x, at) => window.desk.older(x.site, x.name, at),
          keep(account, added) {
            if (added.length) {
              now.items = [...added, ...now.items];
              add(added);
            }
            keep(now.accounts.map((x) => (sameAccount(x, a) ? account : x)));
          },
          breathe,
        });
        setProblem("");
        if (how === "done") tell("All games of " + a.name + " are here");
        await pause(STEP);
      } catch (e) {
        setProblem(trouble(e, a.site));
        // Without a connection the next check for new games tries again.
        if (!/Waiting for the server|answered 429/.test(String(e))) break;
        await pause(REST);
      }
    }
    now.back = false;
  }
  const change = (a: Account, to: (x: Account) => Account) =>
    keep(live.current.accounts.map((x) => (sameAccount(x, a) ? to(x) : x)));
  /** Starts the way back through all games, or goes on with it. */
  function fetchAll(a: Account) {
    change(a, (x) => begin(x));
    void goBack();
  }
  const halt = (a: Account) => change(a, halted);
  /** Looks the name up on its site, keeps it and fetches the first games. */
  async function connect(site: Site, typed: string) {
    const name = typed.trim().replace(/^@/, "");
    if (!validName(name))
      throw Error("Type the user name only, without spaces.");
    if (live.current.accounts.some((a) => sameAccount(a, { site, name })))
      throw Error("That account is already connected.");
    let shown: string;
    try {
      shown = await window.desk.player(site, name);
    } catch (e) {
      throw Error(trouble(e, site));
    }
    const account: Account = {
      site,
      name: shown,
      speeds: [...speeds],
      gaps: [],
    };
    keep([...live.current.accounts, account]);
    await sync(account, false, true);
  }
  const remove = (a: Account) =>
    keep(live.current.accounts.filter((x) => !sameAccount(x, a)));
  const toggle = (a: Account, k: Speed) => change(a, (x) => switched(x, k));
  useEffect(() => {
    const check = () =>
      void sync(undefined, false, true).finally(() => void goBack());
    const first = setTimeout(check, 2500),
      timer = setInterval(check, EVERY),
      back = () => Date.now() - live.current.asked > 120000 && check();
    window.addEventListener("focus", back);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("focus", back);
    };
  }, []);
  return {
    accounts,
    busy,
    problem,
    sync,
    connect,
    remove,
    toggle,
    fetchAll,
    halt,
  };
}
export type Linked = ReturnType<typeof useAccounts>;
/** A site and a user name. That is all a connection takes. */
export function Connect({ connect }: { connect: Linked["connect"] }) {
  const [site, pick] = useState<Site>("chess.com"),
    [name, type] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  return (
    <form
      className="connect"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !name.trim()) return;
        wait(true);
        fail("");
        try {
          await connect(site, name);
          type("");
        } catch (x) {
          fail(String(x).replace(/^Error: /, ""));
        }
        wait(false);
      }}
    >
      <div className="sides" role="group" aria-label="Site">
        {sites.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === site}
            onClick={() => {
              pick(s);
              fail("");
            }}
          >
            {siteName[s]}
          </button>
        ))}
      </div>
      <input
        aria-label="User name"
        placeholder={"Your " + siteName[site] + " user name"}
        value={name}
        maxLength={31}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => type(e.target.value)}
      />
      <button className="primary" disabled={busy || !name.trim()}>
        {busy ? "Connecting…" : "Connect"}
      </button>
      {error && (
        <p className="connect-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
/** The way back through all games of an account, and how far it has come. */
function Past({
  a,
  go,
  stop,
}: {
  a: Account;
  go: () => void;
  stop: () => void;
}) {
  const { past } = a;
  if (!past)
    return (
      <button className="outline" onClick={go}>
        <Icon name="download" size={16} />
        Import all games
      </button>
    );
  const games =
      past.came.toLocaleString("en") +
      (past.came === 1 ? " older game" : " older games"),
    to = reached(a);
  return (
    <div className="import-past" role="status">
      <b>{past.done ? "All games are here" : games}</b>
      <span>{past.done ? past.came > 0 && games : to && "back to " + to}</span>
      {!past.done && (
        <>
          <button className="outline" onClick={past.paused ? go : stop}>
            <Icon name={past.paused ? "play" : "pause"} size={15} />
            {past.paused ? "Resume" : "Pause"}
          </button>
          <progress aria-label="Import" value={shareOf(a)} max={1} />
        </>
      )}
    </div>
  );
}
/** Every connected account with its settings, and room for one more. */
export function Accounts({
  x,
  auto,
  setAuto,
}: {
  x: Linked;
  /** Whether games review themselves in the background. */
  auto: boolean;
  setAuto: (on: boolean) => void;
}) {
  return (
    <div className="accounts">
      <label className="setting">
        <input type="checkbox" checked={auto} onChange={() => setAuto(!auto)} />
        Review my games by themselves
      </label>
      {x.accounts.map((a) => (
        <div className="account" key={a.site + a.name}>
          <div className="account-head">
            <b>{a.name}</b>
            <span>{siteName[a.site]}</span>
            <small>
              {a.checked ? "Checked " + ago(a.checked) : "Not checked yet"}
            </small>
            <button
              title={"Disconnect " + a.name + ". Imported games stay."}
              onClick={() => x.remove(a)}
            >
              Disconnect
            </button>
          </div>
          <div className="sides" role="group" aria-label="Games to import">
            {speeds.map((k) => (
              <button
                key={k}
                aria-pressed={a.speeds.includes(k)}
                onClick={() => x.toggle(a, k)}
              >
                {speedName[k]}
              </button>
            ))}
          </div>
          <div className="row">
            <button
              className="outline"
              disabled={x.busy}
              onClick={() => void x.sync(a)}
            >
              <Icon name="flip" size={16} />
              Check for new games
            </button>
            {!a.past && (
              <button
                className="outline"
                disabled={x.busy}
                onClick={() => void x.sync(a, true)}
              >
                Import 20 older games
              </button>
            )}
          </div>
          <Past a={a} go={() => x.fetchAll(a)} stop={() => x.halt(a)} />
        </div>
      ))}
      {x.problem && <p className="connect-error">{x.problem}</p>}
      <h3>
        {x.accounts.length ? "Add another account" : "Connect an account"}
      </h3>
      <Connect connect={x.connect} />
      <p className="fine">No password needed. Only the user name is sent.</p>
    </div>
  );
}
