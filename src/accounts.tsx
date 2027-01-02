// Connecting a chess account and keeping the library up to date with it.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { breather } from "./breathe";
import { Guide } from "./coach";
import { Face } from "./figures";
import { begin, dig, digging, halted, reached, shareOf } from "./history";
import { Rest, Row, Say, Seg, Switch } from "./kit";
import { names, same } from "./mistakes";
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
import "./accounts.css";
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
/**
 * A site and a user name. That is all a connection takes. Whoever speaks above
 * it also says what went wrong.
 */
export function Connect({
  connect,
  says = (wrong) => wrong,
  lead,
  eager = true,
  children,
}: {
  connect: Linked["connect"];
  says?: (wrong?: ReactNode) => ReactNode;
  /** What stands in front of the name. */
  lead?: ReactNode;
  /** Whether the keyboard goes to the name at once. */
  eager?: boolean;
  /** A quiet button beside the yellow one. */
  children?: ReactNode;
}) {
  const [site, pick] = useState<Site>("chess.com"),
    [name, type] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  return (
    <>
      {says(
        error && (
          <p className="connect-error bad" role="alert">
            {error}
          </p>
        ),
      )}
      <Seg
        label="Site"
        value={site}
        options={sites.map((s) => [s, siteName[s]] as const)}
        choose={(s) => {
          pick(s);
          fail("");
        }}
      />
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
        <label className="entry">
          {lead}
          <input
            autoFocus={eager}
            aria-label="User name"
            placeholder={"Your " + siteName[site] + " user name"}
            value={name}
            maxLength={31}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => type(e.target.value)}
          />
        </label>
        <div className="acts">
          {children}
          <button className="go" disabled={busy || !name.trim()}>
            {busy ? "Connecting…" : "Connect"}
          </button>
        </div>
      </form>
    </>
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
  const past = a.past!,
    games =
      past.came.toLocaleString("en") + (past.came === 1 ? " game" : " games"),
    // The field is small, so "March 2019" is Mar 2019 in it.
    to = reached(a).replace(/^(...)\w+/, "$1");
  return (
    <>
      <div className="past" role="status">
        {!past.done && (
          <progress aria-label="Import" value={shareOf(a)} max={1} />
        )}
        <b>{past.done ? "All games are here" : games}</b>
        {past.done ? (
          <span className="soft">{past.came > 0 && games}</span>
        ) : (
          <span>{to && "back to " + to}</span>
        )}
      </div>
      {!past.done && (
        <button onClick={past.paused ? go : stop}>
          {past.paused ? "Resume" : "Pause"}
        </button>
      )}
    </>
  );
}
/** One account: when it was checked, and which of its games come in. */
function One({ a, x }: { a: Account; x: Linked }) {
  // What went wrong names the site it went wrong with.
  const wrong = x.problem.includes(siteName[a.site]) && x.problem;
  return (
    <section className="account">
      <div className="account-head">
        <Face name={a.name} />
        <div>
          <b>{a.name}</b>
          <span className="soft">{siteName[a.site]}</span>
          <span className={wrong ? "bad" : "soft"} role="status">
            {wrong ||
              (a.checked ? "Checked " + ago(a.checked) : "Not checked yet")}
          </span>
        </div>
        <button
          aria-label="Check for new games"
          disabled={x.busy}
          onClick={() => void x.sync(a)}
        >
          Check
        </button>
        <button
          title={"Disconnect " + a.name + ". Imported games stay."}
          onClick={() => x.remove(a)}
        >
          Disconnect
        </button>
      </div>
      <div className="choice" role="group" aria-label="Games to import">
        <span aria-hidden>Games</span>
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
      <div className="choice" role="group" aria-label="Older games">
        <span aria-hidden>Import</span>
        {a.past ? (
          <Past a={a} go={() => x.fetchAll(a)} stop={() => x.halt(a)} />
        ) : (
          <>
            <button
              aria-label="Import 20 older games"
              disabled={x.busy}
              onClick={() => void x.sync(a, true)}
            >
              20 older games
            </button>
            <button aria-label="Import all games" onClick={() => x.fetchAll(a)}>
              All games
            </button>
          </>
        )}
      </div>
    </section>
  );
}
/** Every connected account with its settings, and room for one more. */
export function Accounts({
  x,
  auto,
  setAuto,
  items,
  me,
  choose,
}: {
  x: Linked;
  /** Whether games review themselves in the background. */
  auto: boolean;
  setAuto: (on: boolean) => void;
  items: Study[];
  /** The student's own name in imported games. */
  me: string;
  choose: (name: string) => void;
}) {
  const people = useMemo(() => names(items), [items]);
  const list = x.accounts.map((a) => (
      <One key={a.site + a.name} {...{ a, x }} />
    )),
    // The coach has room beside one account.
    many = list.length > 1;
  return (
    <div className="accounts">
      <Switch on={auto} turn={setAuto}>
        Review my games by themselves
      </Switch>
      {people.length > 0 && (
        <label className="entry">
          <b>You play as</b>
          <select
            aria-label="You play as"
            title="Your name in imported games"
            value={people.find(([name]) => same(name, me))?.[0] ?? ""}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Not sure</option>
            {people
              .filter(([name], i) => i < 40 || same(name, me))
              .map(([name]) => (
                <option key={name}>{name}</option>
              ))}
          </select>
        </label>
      )}
      {many ? (
        <Rest label="Connected accounts" unit="calc(var(--rank) * 2)">
          {list}
        </Rest>
      ) : (
        list
      )}
      <Connect
        connect={x.connect}
        eager={!list.length}
        says={(wrong) =>
          many ? (
            wrong ? (
              <div className="entry">{wrong}</div>
            ) : (
              <Row note="No password needed">Add another account</Row>
            )
          ) : (
            <Say
              who={<Guide mood={wrong ? "oops" : "calm"} />}
              title={list.length ? "Add another account" : "Where do you play?"}
            >
              {wrong || "No password needed. Only the user name is sent."}
            </Say>
          )
        }
      />
    </div>
  );
}
