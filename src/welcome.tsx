// The first start: the coach asks who the student is, in three short
// questions. Skip leaves out all that have not been answered. Every answer is
// a move of the game on the board.
import {
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Connect, type Linked } from "./accounts";
import { Logo, Skin } from "./art";
import { Board } from "./board";
import { Guide } from "./coach";
import { Man } from "./figures";
import { Rows, Say, Stage } from "./kit";
import { goals, levels, nameIn, type Student } from "./student";
import { siteName } from "./sync";
import { walk } from "./training";
import "./welcome.css";
const game = walk(["e4", "e5"]);
/** What stands for a level and for a goal. */
const men = { level: ["P", "N", "R", "Q"], goal: ["N", "P", "K", "R"] };
const Lead = ({ k }: { k: string }) => (
  <span className="lead">
    <Man k={k} />
  </span>
);
/** An answer to choose. */
const Pick = ({
  k,
  press,
  children,
}: {
  k: string;
  press: () => void;
  children: ReactNode;
}) => (
  <button type="button" className="entry welcome-pick" onClick={press}>
    <Lead k={k} />
    <b>{children}</b>
  </button>
);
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
  const skin = useContext(Skin),
    [step, go] = useState(0),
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
    <>
      What do you want <br />
      to work on first?
    </>,
  ][step];
  const say = (wrong?: ReactNode, text?: string) => (
    <Say
      who={<Guide mood={wrong ? "oops" : step === 1 ? "calm" : "happy"} />}
      title={<span aria-live="polite">{said}</span>}
      news={step}
      foot={
        <span
          className="soft"
          role="img"
          aria-label={"Question " + (step + 1) + " of 3"}
        >
          {step + 1} of 3
        </span>
      }
    >
      {wrong || text}
    </Say>
  );
  const skip = (
    <button type="button" onClick={() => done(x)}>
      Skip
    </button>
  );
  const answers = (list: ReactNode) => (
    <>
      {say()}
      <Rows tall>{list}</Rows>
      <div className="acts">{skip}</div>
    </>
  );
  return (
    <section
      className="shell modal welcome"
      role="dialog"
      aria-modal
      aria-label="Welcome"
      style={{ "--light": skin.light, "--dark": skin.dark } as CSSProperties}
      ref={box}
    >
      <div className="top">
        <span className="home-button">
          <Logo />
        </span>
      </div>
      <Stage
        name="first"
        field={
          <Board
            grid={game.history[step].board}
            last={game.ucis[step - 1]}
            theme={skin}
            flip={false}
          />
        }
      >
        {step === 1 ? (
          answers(
            levels.map((l, i) => (
              <Pick
                key={l.id}
                k={men.level[i]}
                press={() => next({ ...x, level: l.id })}
              >
                {l.name}
              </Pick>
            )),
          )
        ) : step === 2 ? (
          answers(
            goals.map((g, i) => (
              <Pick
                key={g.id}
                k={men.goal[i]}
                press={() => next({ ...x, goal: g.id })}
              >
                {g.name}
              </Pick>
            )),
          )
        ) : site && !account ? (
          <Connect
            connect={linked.connect}
            lead={<Lead k="N" />}
            says={(wrong) => (
              <>
                {say(wrong, "No password needed. Only the user name is sent.")}
                <Rows tall label="Who are you">
                  <Pick k="P" press={() => useSite(false)}>
                    My name
                  </Pick>
                </Rows>
              </>
            )}
          >
            {skip}
          </Connect>
        ) : (
          <>
            {say()}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                next({ ...x, name: name || undefined });
              }}
            >
              <Rows tall label="Who are you">
                <label className="entry">
                  <Lead k="P" />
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
                </label>
                {account ? (
                  <div className="entry">
                    <Lead k="N" />
                    <b>{account.name}</b>
                    <span className="note">{siteName[account.site]}</span>
                  </div>
                ) : (
                  <Pick k="N" press={() => useSite(true)}>
                    My chess account
                  </Pick>
                )}
              </Rows>
              <div className="acts">
                {skip}
                <button className="go" disabled={!name}>
                  Next
                </button>
              </div>
            </form>
          </>
        )}
      </Stage>
    </section>
  );
}
