// The first start: the coach asks who the student is, in three short
// questions. Skip leaves out all that have not been answered.
import { useEffect, useRef, useState } from "react";
import { Connect, type Linked } from "./accounts";
import { Icon } from "./art";
import { Guide } from "./coach";
import { RoomIcon } from "./rooms";
import { goals, levels, nameIn, type Student } from "./student";
import "./welcome.css";
export function Welcome({
  linked,
  rating,
  done,
}: {
  linked: Linked;
  /** What their games say about their level, once an account is connected. */
  rating?: number;
  done: (s: Student) => void;
}) {
  const [step, go] = useState(0),
    [x, set] = useState<Student>({}),
    [typed, type] = useState(""),
    [site, useSite] = useState(false),
    box = useRef<HTMLElement>(null);
  const account = linked.accounts[0],
    name = nameIn(typed) || account?.name;
  // The keyboard goes along to the next question.
  useEffect(() => {
    if (step) box.current?.querySelector<HTMLElement>(".welcome-pick")?.focus();
  }, [step]);
  const next = (s: Student) => {
    set(s);
    // Their games already say how strong they are.
    if (!step && rating) go(2);
    else if (step < 2) go(step + 1);
    else done(s);
  };
  const said = [
    <>
      Hi, I’m your coach.
      <br />
      What should I call you?
    </>,
    <>
      {name ? "Nice to meet you, " + name + "." : "Nice to meet you."}
      <br />
      How much do you play?
    </>,
    <>What do you want to work on first?</>,
  ][step];
  return (
    <section
      className="welcome"
      role="dialog"
      aria-modal
      aria-label="Welcome"
      ref={box}
    >
      <div className="welcome-talk">
        <Guide mood={step === 1 ? "calm" : "happy"} />
        <h1 aria-live="polite">{said}</h1>
      </div>
      <div className="welcome-card" key={step}>
        {step === 0 ? (
          <>
            {account ? (
              <div className="linked">
                <span>
                  <i />
                  {account.name}
                </span>
              </div>
            ) : (
              <>
                <div className="sides" role="group" aria-label="Who are you">
                  <button aria-pressed={!site} onClick={() => useSite(false)}>
                    My name
                  </button>
                  <button aria-pressed={site} onClick={() => useSite(true)}>
                    My chess account
                  </button>
                </div>
                {site && <Connect connect={linked.connect} />}
              </>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                next({ ...x, name: name || undefined });
              }}
            >
              {(!site || account) && (
                <input
                  autoFocus
                  aria-label="Your name"
                  placeholder={account?.name || "Your name"}
                  value={typed}
                  maxLength={24}
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(e) => type(e.target.value)}
                />
              )}
              <button className="primary" disabled={!name}>
                Next <Icon name="arrow" />
              </button>
            </form>
          </>
        ) : step === 1 ? (
          levels.map((l) => (
            <button
              key={l.id}
              className="welcome-pick"
              onClick={() => next({ ...x, level: l.id })}
            >
              {l.name}
              <Icon name="arrow" size={17} />
            </button>
          ))
        ) : (
          <div className="welcome-goals">
            {goals.map((g) => (
              <button
                key={g.id}
                className="welcome-pick"
                onClick={() => next({ ...x, goal: g.id })}
              >
                <RoomIcon name={g.icon} />
                {g.name}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="welcome-foot">
        <span
          className="welcome-steps"
          role="img"
          aria-label={"Question " + (step + 1) + " of 3"}
        >
          {[0, 1, 2].map((n) => (
            <i key={n} className={n === step ? "on" : ""} />
          ))}
        </span>
        <button onClick={() => done(x)}>Skip</button>
      </div>
    </section>
  );
}
