// Following a game without the pieces: look at a position, hear the moves one
// by one, and answer a question about where everything stands now.
import { useEffect, useRef, useState } from "react";
import { Board } from "chessops/board";
import type { Chess } from "chessops/chess";
import { makePiece } from "chessops/fen";
import { parseSquare } from "chessops/util";
import { Icon, Piece } from "./art";
import { Guide } from "./coach";
import { heard } from "./hear";
import { sans, sq } from "./game";
import { sound } from "./sound";
import { Field, type Mark } from "./vision-board";
import {
  Call,
  Ends,
  Figures,
  Rounds,
  Title,
  useEnter,
  Verdict,
  type RoundProps,
} from "./vision-bits";
import { GAMES, nextLevel, story, type Ask, type Story } from "./vision";
const blank = Board.empty(),
  nothing = () => {};
type Phase = "look" | "moves" | "ask" | "told" | "done";
const pieces = (p: Chess) =>
  new Map([...p.board].map(([n, k]) => [n, makePiece(k)]));
/** Moves as they are written in a game, with their numbers. */
function numbered({ history, sans }: Story) {
  return sans.map((san, i) => {
    const p = history[i];
    return p.turn === "white"
      ? p.fullmoves + ". " + san
      : i
        ? san
        : p.fullmoves + "… " + san;
  });
}
/** The answer as the coach says it. */
function solution({ ask, history }: Story) {
  const p = history.at(-1)!,
    [line] = ask.answer.length === 4 ? sans(p, [ask.answer]) : [""],
    k = p.board.get(parseSquare(ask.answer.slice(0, 2))!)!,
    where = " on " + ask.answer + ".";
  const said: Record<Ask["kind"], string> = {
    find: "The " + k.role + " stands" + where,
    check: "The " + k.role + where,
    hit: "The " + k.role + where,
    take: "The " + k.role + where,
    checks: line + ".",
    mate: line + " is mate.",
  };
  return said[ask.kind];
}
/** Where everything stands, the way one says it to remember it. */
function Places({ p }: { p: Chess }) {
  const roles = ["king", "queen", "rook", "bishop", "knight", "pawn"] as const;
  return (
    <div className="vision-places">
      {(["white", "black"] as const).map((color) => (
        <ul key={color}>
          {roles.map((role) => {
            const all = p.board.pieces(color, role);
            return (
              all.nonEmpty() && (
                <li key={role}>
                  <Piece k={makePiece({ color, role })} />
                  <span>{[...all].map(sq).join(" ")}</span>
                </li>
              )
            );
          })}
        </ul>
      ))}
    </div>
  );
}
export function Follow({
  title,
  sight,
  skin,
  flip,
  finish,
  reached,
  leave,
  again,
}: RoundProps & {
  /** The student can follow this many half-moves now. */
  reached: (level: number) => void;
}) {
  const [level, setLevel] = useState(sight.level),
    [now, set] = useState<Story>(),
    [phase, setPhase] = useState<Phase>("look"),
    [step, setStep] = useState(0),
    [first, choose] = useState(""),
    [given, give] = useState<{ ok: boolean; square: string }>(),
    [marks, setMarks] = useState<boolean[]>([]),
    // A look back at the moves, once the answer is known.
    [show, setShow] = useState<number>();
  const longest = useRef(0),
    kinds = useRef<string[]>([]),
    following = useRef<Story>(undefined),
    before = useRef(sight.best.follow || 0).current;
  /** Looks for a game while the student has something to look at. */
  useEffect(() => {
    if (phase !== "look" && phase !== "told") return;
    if (following.current || (phase === "look" && now)) return;
    if (marks.length >= GAMES) return;
    const t = setTimeout(
      () => {
        const next = story(level, Math.random, kinds.current);
        kinds.current = [...kinds.current, next.ask.kind].slice(-2);
        if (phase === "look") set(next);
        else following.current = next;
      },
      phase === "look" ? 30 : 700,
    );
    return () => clearTimeout(t);
  }, [phase, now, level]);
  // The moves come one by one, a little faster when there are many.
  useEffect(() => {
    if (phase !== "moves" || !now) return;
    if (step) {
      const { kind, soft } = heard(
        pieces(now.history[step - 1]),
        pieces(now.history[step]),
        now.ucis[step - 1],
        now.history[step].isCheck(),
      );
      sound(kind, soft);
    }
    const t = setTimeout(
      () => (step < now.sans.length ? setStep(step + 1) : setPhase("ask")),
      step ? Math.max(1050, 1750 - level * 45) : 850,
    );
    return () => clearTimeout(t);
  }, [phase, step]);
  useEffect(() => {
    if (show === undefined || !now) return;
    const t = setTimeout(
      () => setShow(show < now.sans.length ? show + 1 : undefined),
      show === now.sans.length ? 500 : 850,
    );
    return () => clearTimeout(t);
  }, [show]);
  function answer(square: string) {
    if (phase !== "ask" || !now) return;
    const { answer: truth } = now.ask;
    if (truth.length === 4 && !first) return choose(square);
    if (first === square) return choose("");
    judge(first + square === truth, first + square);
  }
  function judge(ok: boolean, square: string) {
    const { sans: moves } = now!;
    give({ ok, square });
    setMarks((m) => [...m, ok]);
    setPhase("told");
    sound(ok ? "right" : "wrong");
    if (ok) longest.current = Math.max(longest.current, moves.length);
    const next = nextLevel(level, ok);
    setLevel(next);
    reached(next);
    if (marks.length + 1 === GAMES) finish(longest.current);
  }
  function next() {
    if (marks.length >= GAMES) return setPhase("done");
    set(following.current);
    following.current = undefined;
    setStep(0);
    setShow(undefined);
    choose("");
    give(undefined);
    setPhase("look");
  }
  const hide = () => {
    setStep(0);
    setPhase("moves");
  };
  useEnter(
    phase === "look" && now
      ? hide
      : phase === "told"
        ? next
        : phase === "done"
          ? again
          : undefined,
  );
  const won = marks.filter(Boolean).length,
    over = phase === "told" || phase === "done",
    blind = phase === "moves" || phase === "ask",
    truth = now?.ask.answer || "",
    p =
      now &&
      (show !== undefined
        ? now.history[show]
        : phase === "look" || phase === "moves"
          ? now.history[0]
          : now.history.at(-1)!);
  const shown: Record<string, Mark> = {};
  if (phase === "ask" && first) shown[first] = "here";
  if (over && show === undefined && given) {
    if (!given.ok)
      for (const s of given.square.match(/../g) || []) shown[s] = "bad";
    if (truth.length === 2) shown[truth] = "good";
  }
  const text = now ? numbered(now) : [];
  return (
    <section
      className="lesson vision-round"
      data-drill="follow"
      data-phase={now ? phase : "wait"}
      data-answer={phase === "ask" ? truth : undefined}
    >
      <div className="lesson-board">
        <Field
          {...{ skin, flip, blind }}
          grid={p ? p.board : blank}
          pos={over ? p : undefined}
          last={
            !now || !over ? undefined : now.ucis[(show ?? now.ucis.length) - 1]
          }
          choose={over ? undefined : phase === "ask" ? answer : nothing}
          marks={shown}
          arrows={
            over && show === undefined && truth.length === 4 ? [truth] : []
          }
        >
          {phase === "moves" && !!step && now && (
            <Call key={step} text={now.sans[step - 1]} />
          )}
        </Field>
      </div>
      <aside className="lesson-panel">
        <Title {...{ title, leave }} />
        <div className="dots" aria-hidden>
          {marks.map((ok, i) => (
            <i key={i} className={ok ? "won" : "lost"} />
          ))}
          {Array.from({ length: GAMES - marks.length }, (_, i) => (
            <i key={i} className={!i && !over ? "now" : "later"} />
          ))}
        </div>
        <div className="lesson-body" aria-live="polite">
          {phase === "done" ? (
            <Verdict
              best={longest.current > before}
              text={
                won
                  ? "You followed " + longest.current + " moves in your head."
                  : "Shorter games come first next time."
              }
            />
          ) : (
            <div className="say">
              <Guide mood={given ? (given.ok ? "happy" : "oops") : "calm"} />
              <div>
                <h3>
                  {!now ? (
                    "One moment…"
                  ) : phase === "look" ? (
                    <>
                      <Piece k={now.history[0].turn === "white" ? "K" : "k"} />
                      {now.history[0].turn === "white" ? "White" : "Black"} to
                      move
                    </>
                  ) : phase === "moves" ? (
                    "Follow along."
                  ) : phase === "ask" ? (
                    now.ask.text
                  ) : given!.ok ? (
                    "Exactly!"
                  ) : (
                    "Not quite."
                  )}
                </h3>
                {phase === "told" ? (
                  <p>{solution(now!)}</p>
                ) : (
                  phase === "look" &&
                  !marks.length && (
                    <p>Remember this. Only the moves follow.</p>
                  )
                )}
              </div>
            </div>
          )}
          {phase !== "look" && (
            <div className="vision-moves">
              {text.map((san, i) => (
                <span
                  key={i}
                  className={
                    over || i < step
                      ? i === (show ?? step) - 1 &&
                        (blind || show !== undefined)
                        ? "now"
                        : "known"
                      : ""
                  }
                >
                  {(over || i < step) && san}
                </span>
              ))}
            </div>
          )}
          <Figures
            list={[
              ["Moves", now?.sans.length || level],
              ["Longest", longest.current || "–"],
              ["Best", Math.max(before, longest.current) || "–"],
            ]}
          />
          {now && phase === "look" && <Places p={now.history[0]} />}
          {phase === "done" && <Rounds values={sight.recent.follow || []} />}
        </div>
        <div className="lesson-actions">
          {phase === "done" ? (
            <Ends {...{ again, leave }} />
          ) : phase === "told" ? (
            <>
              <button className="primary" onClick={next}>
                {marks.length >= GAMES ? "Finish" : "Next"}{" "}
                <Icon name="arrow" />
              </button>
              <button
                className="outline"
                disabled={show !== undefined}
                onClick={() => setShow(0)}
              >
                <Icon name="play" /> Replay
              </button>
            </>
          ) : phase === "look" ? (
            <button className="primary" disabled={!now} onClick={hide}>
              Hide the pieces
            </button>
          ) : (
            <button
              className="outline"
              disabled={phase !== "ask"}
              onClick={() => judge(false, "")}
            >
              Show me
            </button>
          )}
        </div>
      </aside>
    </section>
  );
}
