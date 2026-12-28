// The sheet over a review where the player takes the position to a bot.
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Icon, Piece, type Theme } from "./art";
import { Diagram } from "./board";
import { running, takeUp } from "./bots";
import { replay, type Root } from "./game";
import { viewMatch, type Color } from "./match";
import { Portrait } from "./portraits";
import { isMirror, rivalById, rivals } from "./rivals";
import "./here.css";

export function HereSheet({
  root,
  bot: known,
  theme,
  enter,
  close,
}: {
  root: Root;
  /** The bot this game was played against, when it was one. */
  bot?: string;
  theme: Theme;
  /** Opens the bots' room, where the game goes on. */
  enter: () => void;
  close: () => void;
}) {
  const [other] = useState(running),
    p = useMemo(
      () => (other ? viewMatch(other) : replay(root)).p,
      [other, root],
    );
  const [bot, pick] = useState(() => {
    const id = other?.bot || known || localStorage.getItem("bot.choice");
    if (isMirror(id)) return rivalById(id!);
    return rivals.find((b) => b.id === id) || rivals[2];
  });
  const [side, choose] = useState<Color>(
    other?.side || (p.turn === "white" ? "White" : "Black"),
  );
  const go = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    go.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const last = (other?.moves || root.moves).at(-1);
  return (
    <div className="here" style={{ "--tone": bot.tone } as CSSProperties}>
      <div className="here-board">
        <Diagram {...{ p, theme, last }} flip={side === "Black"} />
      </div>
      {other ? (
        <div className="here-side here-busy">
          <Portrait b={bot} />
          <p>
            {bot.name} · {bot.elo}
          </p>
          <button className="primary" ref={go} onClick={enter}>
            Resume game <Icon name="arrow" />
          </button>
        </div>
      ) : (
        <div className="here-side">
          <div className="here-bots" role="group" aria-label="Opponent">
            {rivals.map((b) => (
              <button
                key={b.id}
                style={{ "--tone": b.tone } as CSSProperties}
                aria-pressed={b === bot}
                aria-label={b.name + " " + b.elo}
                onClick={() => pick(b)}
              >
                <Portrait b={b} />
                <b>{b.name}</b>
                <strong>{b.elo}</strong>
              </button>
            ))}
          </div>
          <div className="here-colors" role="group" aria-label="Play as">
            {(["White", "Black"] as const).map((s) => (
              <button
                key={s}
                aria-pressed={s === side}
                onClick={() => choose(s)}
              >
                <Piece k={s === "White" ? "K" : "k"} theme={theme} />
                {s}
              </button>
            ))}
          </div>
          <button
            className="primary"
            ref={go}
            onClick={() => {
              takeUp(root, bot.id, side);
              enter();
            }}
          >
            Play {bot.name} <Icon name="arrow" />
          </button>
        </div>
      )}
    </div>
  );
}
