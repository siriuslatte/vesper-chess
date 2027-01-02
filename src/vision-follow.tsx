// Following a game without the pieces: look at a position, hear the moves one
// by one, and answer a question about where everything stands now.
import { useEffect, useRef, useState } from "react";
import { Board } from "chessops/board";
import type { Chess } from "chessops/chess";
import { makePiece } from "chessops/fen";
import type { Color } from "chessops/types";
import { parseSquare } from "chessops/util";
import { Guide } from "./coach";
import { Man } from "./figures";
import { heard } from "./hear";
import { sans, sq } from "./game";
import { Say, Stage, Track, useKeys } from "./kit";
import { ScoreSheet } from "./score";
import { sound } from "./sound";
import { Field, type Mark } from "./vision-board";
import {
  Call,
  Gauge,
  Rounds,
  useVerdict,
  type RoundProps,
} from "./vision-bits";
import { GAMES, nextLevel, seek, type Ask, type Story } from "./vision";
const blank = Board.empty(),
  nothing = () => {};
type Phase = "look" | "moves" | "ask" | "told" | "done";
const pieces = (p: Chess) =>
  new Map([...p.board].map(([n, k]) => [n, makePiece(k)]));
/** The answer as the coach says it. */
function solution({ ask, history }: Story) {
  const p = history.at(-1)!,
    [line] = ask.answer.length === 4 ? sans(p, [ask.answer]) : [""],
    k = p.board.get(parseSquare(ask.answer.slice(0, 2))!)!,
    piece = "The " + k.role + " on " + ask.answer;
  const said: Record<Ask["kind"], string> = {
    find: "The " + k.color + " " + k.role + " is on " + ask.answer + ".",
    check: piece + " gives check.",
    hit: piece + " attacks it.",
    take: piece + " can be taken.",
    checks: line + " is the only check.",
    mate: line + " is mate.",
  };
  return said[ask.kind];
}
const letters = { king: "K", queen: "Q", rook: "R", bishop: "B", knight: "N" },
  officers = ["king", "queen", "rook", "bishop", "knight"] as const;
/** Where everything stands, the way one says it to remember it. */
const Places = ({ p }: { p: Chess }) => (
  <div className="places">
    {(["white", "black"] as Color[]).map((color) => (
      <div key={color}>
        <Man k={color === "white" ? "wK" : "bK"} />
        <p>
          {officers
            .flatMap((role) =>
              [...p.board.pieces(color, role)].map(
                (n) => letters[role] + sq(n),
              ),
            )
            .join(" ")}
          <br />
          {[...p.board.pieces(color, "pawn")].map(sq).join(" ")}
        </p>
      </div>
    ))}
  </div>
);
/** The moves, one after the other. What is not called yet is covered. */
function Moves({
  story: { history, sans },
  open,
  at,
}: {
  story: Story;
  /** So many of them can be read. */
  open: number;
  /** The one that is played right now. */
  at?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current!.querySelector("[aria-current]")?.scrollIntoView({
      block: "nearest",
    });
  }, [at]);
  return (
    <div className="vision-moves" ref={box}>
      <ScoreSheet
        first={history[0]}
        count={sans.length}
        cell={(i) => (
          <span aria-current={i === at || undefined}>
            {i < open && sans[i]}
          </span>
        )}
      />
    </div>
  );
}
export function Follow({
  sight,
  skin,
  flip,
  list,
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
    // How the games went, and how many moves each of them had.
    [games, setGames] = useState<{ ok: boolean; moves: number }[]>([]),
    // A look back at the moves, once the answer is known.
    [show, setShow] = useState<number>();
  const longest = Math.max(0, ...games.map((g) => (g.ok ? g.moves : 0))),
    kinds = useRef<string[]>([]),
    following = useRef<Story>(undefined),
    before = useRef(sight.best.follow || 0).current;
  /** Looks for a game while the student has something to look at. */
  useEffect(() => {
    if (phase !== "look" && phase !== "told") return;
    if (following.current || (phase === "look" && now)) return;
    if (games.length >= GAMES) return;
    const job = seek(level, Math.random, kinds.current);
    const work = () => {
      const { done, value } = job.next();
      if (!done) return void (t = setTimeout(work, 8));
      kinds.current = [...kinds.current, value.ask.kind].slice(-2);
      if (phase === "look") set(value);
      else following.current = value;
    };
    let t = setTimeout(work, phase === "look" ? 30 : 700);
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
    const moves = now!.sans.length;
    give({ ok, square });
    setGames([...games, { ok, moves }]);
    setPhase("told");
    sound(ok ? "right" : "wrong");
    const next = nextLevel(level, ok);
    setLevel(next);
    reached(next);
    if (games.length + 1 === GAMES) finish(Math.max(longest, ok ? moves : 0));
  }
  function next() {
    if (games.length >= GAMES) return setPhase("done");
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
  useKeys({
    Escape: leave,
    Enter: {
      look: now && hide,
      moves: undefined,
      ask: undefined,
      told: next,
      done: again,
    }[phase],
  });
  const won = games.filter((g) => g.ok).length,
    verdict = useVerdict(longest > before, !won),
    length = now?.sans.length || level,
    over = phase === "told" || phase === "done",
    blind = phase === "moves" || phase === "ask",
    best = Math.max(before, longest),
    truth = now?.ask.answer || "",
    start = now?.history[0],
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
  // What is known, and then what is asked.
  const [fact, question] = now?.ask.text.split(". ") || [],
    // The moves would give away where a piece went.
    covered = phase === "ask" && now?.ask.kind === "find",
    rows = (length + +(start?.turn === "black") + 1) >> 1;
  return (
    <Stage
      name="drill vision"
      field={
        <div
          className="vision-round"
          data-drill="follow"
          data-phase={now ? phase : "wait"}
          data-answer={phase === "ask" ? truth : undefined}
          data-length={now && length}
        >
          <Field
            {...{ skin, flip, blind }}
            grid={p ? p.board : blank}
            pos={over ? p : undefined}
            last={
              !now || !over
                ? undefined
                : now.ucis[(show ?? now.ucis.length) - 1]
            }
            choose={over ? undefined : phase === "ask" ? answer : nothing}
            due={phase === "ask"}
            marks={shown}
            arrows={
              over && show === undefined && truth.length === 4 ? [truth] : []
            }
          />
        </div>
      }
    >
      <Say
        who={
          <Guide
            mood={
              phase === "done"
                ? longest > before
                  ? "happy"
                  : "calm"
                : given
                  ? given.ok
                    ? "happy"
                    : "oops"
                  : now
                    ? "calm"
                    : "think"
            }
          />
        }
        news={given ? games.length : 0}
        title={
          phase === "done" ? (
            won ? (
              <>
                {longest} <small>moves in your head</small>
              </>
            ) : (
              "Not your round"
            )
          ) : !now ? (
            "One moment…"
          ) : phase === "look" ? (
            (start!.turn === "white" ? "White" : "Black") + " to move"
          ) : phase === "moves" ? (
            step ? undefined : (
              "Follow along"
            )
          ) : phase === "ask" ? (
            fact.replace(/\.$/, "")
          ) : given!.ok ? (
            "Exactly!"
          ) : given!.square ? (
            "Not quite"
          ) : (
            "Here it is"
          )
        }
      >
        {phase === "moves" && !!step && (
          <>
            <p>
              {now!.history[step - 1].turn === "white" ? "White" : "Black"}{" "}
              plays
            </p>
            <Call>{now!.sans[step - 1]}</Call>
          </>
        )}
        <p aria-live="polite">
          {phase === "done"
            ? (won ? verdict : "The next games will be shorter.") +
              " " +
              won +
              " of " +
              GAMES +
              " right."
            : phase === "told"
              ? solution(now!)
              : phase === "ask"
                ? question
                : phase === "look" &&
                  now &&
                  !games.length &&
                  "Remember this. Only the moves follow."}
        </p>
      </Say>
      {phase === "done" ? (
        <Rounds values={sight.recent.follow} />
      ) : (
        <Gauge
          share={
            phase === "look" ? 1 : phase === "moves" ? 1 - step / length : 0
          }
          beside={
            best > 0 && (
              <>
                Best <b>{best}</b>
              </>
            )
          }
        >
          {phase === "moves" ? step : length}{" "}
          <small>{phase === "moves" ? "of " + length : "moves"}</small>
        </Gauge>
      )}
      <Track
        marks={Array.from({ length: GAMES }, (_, i) =>
          i < games.length
            ? games[i].ok
              ? "right"
              : "wrong"
            : i === games.length && !over
              ? "now"
              : "",
        )}
        label={won + " of " + games.length + " right"}
      >
        {(i) => games[i]?.moves}
      </Track>
      {phase === "done" ? (
        list
      ) : (
        <div
          className="keep"
          data-rows={rows < 5 ? "few" : rows > 6 ? "many" : undefined}
        >
          {now &&
            (phase === "look" ? (
              <Places p={now.history[0]} />
            ) : (
              <Moves
                story={now}
                open={phase === "moves" ? step : covered ? 0 : length}
                at={(show ?? (phase === "moves" ? step : 0)) - 1}
              />
            ))}
        </div>
      )}
      <div className="acts">
        <button title="All exercises" onClick={leave}>
          Board vision
        </button>
        {phase === "done" ? (
          <button className="go" autoFocus onClick={again}>
            Play again
          </button>
        ) : phase === "told" ? (
          <>
            <button disabled={show !== undefined} onClick={() => setShow(0)}>
              Replay
            </button>
            <button className="go" onClick={next}>
              {games.length >= GAMES ? "Finish" : "Next"}
            </button>
          </>
        ) : phase === "look" ? (
          <button key="hide" className="go" disabled={!now} onClick={hide}>
            Hide the pieces
          </button>
        ) : (
          <button
            key="show"
            disabled={phase !== "ask"}
            onClick={() => judge(false, "")}
          >
            Show me
          </button>
        )}
      </div>
    </Stage>
  );
}
