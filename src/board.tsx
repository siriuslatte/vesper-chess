import { useEffect, useId, useLayoutEffect, useState, useRef } from "react";
import type { Chess } from "chessops/chess";
import type { Board as Grid } from "chessops/board";
import { makeBoardFen, makePiece } from "chessops/fen";
import { parseSquare } from "chessops/util";
import { Piece, type Theme } from "./art";
import { INITIAL_FEN, legal, position, sq } from "./game";
import { slides } from "./slides";
import { listener, pieces } from "./hear";
import { sound } from "./sound";
import { arrow } from "./arrow";
import { begins, read, typable } from "./typing";
import { Badge, colorOf } from "./badge";
import "./board.css";
/** What an arrow is about: the better move, a threat, an idea or your own. */
export type Tone = "best" | "threat" | "idea" | "own";
const tones: Record<Tone, string> = {
  best: "#3fa7d6",
  threat: "#e0633f",
  idea: "#dda23c",
  own: "#e58e3b",
};
/** An arrow that grows out of its square. It moves in when it is new. */
export function Arrow({
  from: [x, y],
  to: [u, v],
  tone,
}: {
  from: [number, number];
  to: [number, number];
  tone: Tone;
}) {
  const id = useId(),
    far = Math.hypot(u - x, v - y) || 1,
    color = tones[tone];
  return (
    <>
      <linearGradient
        id={id}
        gradientUnits="userSpaceOnUse"
        x1={x}
        y1={y}
        x2={u}
        y2={v}
      >
        <stop offset=".08" stopColor={color} stopOpacity=".25" />
        <stop offset=".55" stopColor={color} stopOpacity=".85" />
        <stop offset="1" stopColor={color} stopOpacity=".94" />
      </linearGradient>
      <path
        className="arrow"
        data-tone={tone}
        fill={`url(#${id})`}
        d={arrow([x, y], [u, v])}
        style={
          {
            "--dx": ((x - u) / far) * 0.4 + "px",
            "--dy": ((y - v) / far) * 0.4 + "px",
          } as React.CSSProperties
        }
      />
    </>
  );
}
type Props = {
  grid: Grid;
  pos?: Chess;
  theme: Theme;
  flip: boolean;
  last?: string;
  badge?: string;
  marks?: string[];
  /** The better move first, or "" for none, then those of a threat. */
  arrows?: string[];
  /** What the arrows are about, when it is something else. */
  tones?: Tone[];
  move?: (m: string) => void;
  edit?: (s: number) => void;
  /**
   * Moves lined up while it is not the player's turn. The grid shows them as
   * played already. `options` are the ones that can follow.
   */
  ahead?: {
    moves: string[];
    options: string[];
    add: (m: string) => void;
    clear: () => void;
  };
  /** What F does in the room when no move of the f-pawn follows it. */
  loneF?: () => void;
};
/**
 * Moves from the keyboard, on every board that takes moves. Text that could
 * still go on is played after a moment, and what leads nowhere goes away.
 */
function useTyping(
  grid: Grid,
  moves: string[],
  open: boolean,
  send: (m: string) => void,
  ask: (list: string[]) => void,
  loneF?: () => void,
) {
  const [text, show] = useState(""),
    // Two keys can arrive before the board is drawn again.
    now = useRef(""),
    said = text && open ? read(text, grid, moves) : undefined;
  const set = (to: string) => {
    now.current = to;
    show(to);
  };
  // A whole move is played with its last letter. An Enter right behind it still
  // belongs to the move, and not to the yellow thing of the room.
  const sent = useRef(-Infinity);
  function enter(uci: string) {
    set("");
    sent.current = performance.now();
    send(uci);
  }
  useEffect(() => {
    const late = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || performance.now() - sent.current > 700) return;
      sent.current = -Infinity;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", late, true);
    return () => window.removeEventListener("keydown", late, true);
  }, []);
  useLayoutEffect(() => {
    if (!open) {
      if (now.current) set("");
      return;
    }
    const key = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement,
        was = now.current;
      if (
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.isComposing ||
        at.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(at.tagName) ||
        document.querySelector(".modal")
      )
        return;
      if (was && e.key === "Escape") set("");
      else if (was && e.key === "Backspace") set(was.slice(0, -1));
      else if (was && e.key === "Enter") {
        const { enter: uci, promotions } = read(was, grid, moves);
        if (promotions) {
          set("");
          ask(promotions);
        } else if (uci) enter(uci);
      } else if ((was ? typable : begins).test(e.key)) {
        if (!e.repeat) {
          const next = was + e.key,
            { now: uci } = read(next, grid, moves);
          if (uci) enter(uci);
          else set(next.slice(0, 8));
        }
      } else return;
      // The key has done its work. Nothing else in the room gets it.
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  const lone = text === "f" && loneF,
    wait = !said ? 0 : lone ? 450 : said.pause ? 800 : said.fits ? 5000 : 1500;
  // The position may be another one by then, after a move of the opponent.
  const rest = useRef(() => {});
  rest.current = () => {
    if (!said || now.current !== text) return;
    if (said.pause && !lone) return enter(said.pause);
    set("");
    if (lone) lone();
  };
  useEffect(() => {
    if (!wait) return;
    const t = setTimeout(() => rest.current(), wait);
    return () => clearTimeout(t);
  }, [text, wait]);
  // A key that may only be a shortcut shows nothing yet.
  return {
    typed: said && !lone ? { text, ...said } : undefined,
    forget: () => now.current && set(""),
  };
}
export function Board({
  grid,
  pos,
  theme,
  flip,
  last,
  badge,
  marks = [],
  arrows = [],
  tones: about,
  move,
  edit,
  ahead,
  loneF,
}: Props) {
  const [selected, select] = useState(""),
    [draw, setDraw] = useState<string[]>([]),
    [promotion, promote] = useState<string[]>([]);
  // Escape puts the pawn back, and nothing else in the room hears it.
  useEffect(() => {
    if (!promotion.length) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      promote([]);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [promotion]);
  const start = useRef({ s: "", x: 0, y: 0, button: 0 });
  const [drag, setDrag] = useState<{
    s: string;
    x: number;
    y: number;
    over: string;
  }>();
  const root = useRef<HTMLDivElement>(null),
    shown = useRef<Map<number, string>>(undefined),
    dropped = useRef("");
  const placement = makeBoardFen(grid),
    // Without the moves lined up.
    real = ahead && pos;
  const [listen] = useState(listener);
  useLayoutEffect(() => {
    const noise = listen(grid, real?.board ?? grid, last, !!pos?.isCheck());
    if (noise && !edit) sound(noise.kind, noise.soft);
  }, [placement, real]);
  const all = pos && move ? legal(pos) : ahead?.options || [],
    { typed, forget } = useTyping(
      grid,
      all,
      !edit && !!all.length && !promotion.length,
      (m) => (move || ahead?.add)?.(m),
      promote,
      loneF,
    );
  useLayoutEffect(() => {
    const before = shown.current,
      skip = dropped.current;
    shown.current = pieces(grid);
    dropped.current = "";
    if (!before || edit || !root.current) return;
    // In a game with premoves a piece stays in the hand while the opponent
    // moves, unless it is gone.
    const stays = (s: string) =>
      ahead &&
      before.get(parseSquare(s)!) === shown.current!.get(parseSquare(s)!);
    if (!selected || !stays(selected)) select("");
    if (ahead && drag && !stays(drag.s)) {
      start.current.s = "";
      setDrag(undefined);
    }
    setDraw([]);
    promote([]);
    // While someone types a premove the opponent may move.
    if (!ahead) forget();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cell = root.current.clientWidth / 8,
      side = flip ? -1 : 1;
    for (const { from, to } of slides(before, shown.current)) {
      // A dragged piece is already under the pointer.
      if (sq(to) === skip) continue;
      const art = root.current.querySelector<HTMLElement>(
        "[data-square=" + sq(to) + "] > .piece",
      );
      const x = side * ((from % 8) - (to % 8)) * cell,
        y = side * ((to >> 3) - (from >> 3)) * cell;
      art?.animate(
        [
          { transform: "translate(" + x + "px," + y + "px)", zIndex: 3 },
          { transform: "none", zIndex: 3 },
        ],
        { duration: 170, easing: "cubic-bezier(.25,.7,.3,1)" },
      );
    }
  }, [placement]);
  /** The square under the pointer, or -1 outside the board. */
  function under(e: { clientX: number; clientY: number }) {
    const r = root.current!.getBoundingClientRect(),
      f = Math.floor(((e.clientX - r.left) * 8) / r.width),
      y = Math.floor(((e.clientY - r.top) * 8) / r.height);
    if (f < 0 || y < 0 || f > 7 || y > 7) return -1;
    return flip ? 7 - f + 8 * y : f + 8 * (7 - y);
  }
  const lined = new Set(
    ahead?.moves.flatMap((m) => [m.slice(0, 2), m.slice(2, 4)]),
  );
  const hints = all.filter((m) => m.startsWith(selected) && selected);
  const xy = (s: string): [number, number] => {
    const n = parseSquare(s)!;
    return [
      (flip ? 7 - (n % 8) : n % 8) + 0.5,
      (flip ? n >> 3 : 7 - (n >> 3)) + 0.5,
    ];
  };
  function send(from: string, to: string) {
    const match = all.filter((m) => m.startsWith(from + to));
    if (match.length > 1) promote(match);
    else if (match.length) (move || ahead?.add)?.(match[0]);
    select("");
  }
  return (
    <div
      className="board"
      ref={root}
      onContextMenu={(e) => e.preventDefault()}
      onPointerMove={(e) => {
        const a = start.current;
        if (
          a.s &&
          a.button === 0 &&
          all.some((m) => m.startsWith(a.s)) &&
          Math.hypot(e.clientX - a.x, e.clientY - a.y) > 5
        )
          setDrag({
            s: a.s,
            x: e.clientX,
            y: e.clientY,
            over: under(e) < 0 ? "" : sq(under(e)),
          });
      }}
      onPointerCancel={() => {
        setDrag(undefined);
        start.current.s = "";
      }}
      onPointerUp={(e) => {
        const a = start.current,
          from = a.s;
        start.current.s = "";
        setDrag(undefined);
        const n = under(e);
        if (!from || n < 0) return;
        const s = sq(n);
        if (edit) {
          edit(n);
          return;
        }
        if (a.button === 2 && ahead?.moves.length) {
          ahead.clear();
          select("");
          return;
        }
        if (a.button === 2) {
          const item = from === s ? s : from + s;
          setDraw(
            draw.includes(item)
              ? draw.filter((x) => x !== item)
              : [...draw, item],
          );
          return;
        }
        setDraw([]);
        if (from !== s) {
          dropped.current = s;
          send(from, s);
        } else if (selected && hints.some((m) => m.slice(2, 4) === s))
          send(selected, s);
        else {
          const own = all.some((m) => m.startsWith(s));
          if (!own && ahead?.moves.length) ahead.clear();
          select(selected !== s && own ? s : "");
        }
      }}
    >
      {Array.from({ length: 64 }, (_, i) => {
        const n = flip ? i ^ 7 : i ^ 56,
          s = sq(n),
          dark = (n + (n >> 3)) % 2 === 0,
          t = dark ? "dark" : "light",
          piece = grid.get(n),
          hint = (drag ? all.filter((m) => m.startsWith(drag.s)) : hints).some(
            (m) => m.slice(2, 4) === s,
          );
        const isLast = last?.slice(2, 4) === s;
        const wash =
          s === (drag?.s ?? selected)
            ? "#f2c84bbf"
            : lined.has(s)
              ? "#b8433fb3"
              : marks.includes(s) || draw.includes(s)
                ? "#d5524ca8"
                : pos?.isCheck() && pos.board.kingOf(pos.turn) === n
                  ? "#d5524ca8"
                  : isLast && badge
                    ? colorOf(badge) + "a8"
                    : last?.startsWith(s) || isLast
                      ? "#f2c84b85"
                      : "";
        const own = piece && all.some((m) => m.startsWith(s));
        return (
          <div
            className={
              "square " +
              t +
              (own ? " own" : "") +
              (drag?.over === s && hint ? " over" : "") +
              (drag?.s === s ? " lifted" : "")
            }
            data-square={s}
            key={s}
            style={{
              backgroundImage: [
                wash && "linear-gradient(" + wash + "," + wash + ")",
                theme.images[t] && "url(" + theme.images[t] + ")",
              ]
                .filter(Boolean)
                .join(","),
            }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              dropped.current = "";
              start.current = {
                s,
                x: e.clientX,
                y: e.clientY,
                button: e.button,
              };
            }}
          >
            {i % 8 === 0 && <small>{s[1]}</small>}
            {i >= 56 && <small className="file">{s[0]}</small>}
            {piece && <Piece k={makePiece(piece)} theme={theme} />}
            {hint && <span className={piece ? "capture" : "dot"} />}
            {badge && isLast && <Badge name={badge} />}
          </div>
        );
      })}
      <svg className="arrows" viewBox="0 0 8 8">
        {[...arrows, ...draw.filter((m) => m.length === 4)].map((m, i) => {
          if (!m) return null;
          return (
            <Arrow
              key={i + m + flip}
              from={xy(m.slice(0, 2))}
              to={xy(m.slice(2, 4))}
              tone={
                i >= arrows.length
                  ? "own"
                  : about?.[i] || (i ? "threat" : "best")
              }
            />
          );
        })}
      </svg>
      {drag && grid.get(parseSquare(drag.s)!) && (
        <div
          className="drag"
          style={{
            left: drag.x,
            top: drag.y,
            width: root.current!.clientWidth / 8,
          }}
        >
          <Piece k={makePiece(grid.get(parseSquare(drag.s)!)!)} theme={theme} />
        </div>
      )}
      {typed && (
        <div
          className="typed"
          role="status"
          data-lost={!typed.fits || undefined}
        >
          {typed.names.join(" · ") || typed.text}
        </div>
      )}
      {!!promotion.length && (
        <div className="dim" onPointerDown={() => promote([])} />
      )}
      {!!promotion.length && (
        // The choice stands on the file of the pawn.
        <div
          className="promotion"
          data-low={(promotion[0][3] === "8") === flip || undefined}
          style={{ left: (xy(promotion[0].slice(2, 4))[0] - 0.5) * 12.5 + "%" }}
        >
          {promotion.map((m) => (
            <button
              key={m}
              onClick={() => {
                promote([]);
                move?.(m);
              }}
            >
              <Piece
                theme={theme}
                k={pos?.turn === "white" ? m[4].toUpperCase() : m[4]}
              />
            </button>
          ))}
          <button aria-label="Cancel" onClick={() => promote([])}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
const beginning = position(INITIAL_FEN);
/** Where every game begins, for a page that has nothing to show yet. */
export const Beginning = ({ theme }: { theme: Theme }) => (
  <Board grid={beginning.board} pos={beginning} theme={theme} flip={false} />
);
export function Diagram({
  p,
  theme,
  flip,
  last,
  marks = [],
}: {
  p: Chess;
  theme: Theme;
  flip: boolean;
  last?: string;
  /** Squares the position is about. */
  marks?: string[];
}) {
  return (
    <div className="diagram" aria-hidden>
      {Array.from({ length: 64 }, (_, i) => {
        const n = flip ? i ^ 7 : i ^ 56,
          piece = p.board.get(n);
        return (
          <span
            key={n}
            className={(n + (n >> 3)) % 2 ? "light" : "dark"}
            style={{
              backgroundImage: marks.includes(sq(n))
                ? "linear-gradient(#d5524ca8,#d5524ca8)"
                : last?.startsWith(sq(n)) || last?.slice(2, 4) === sq(n)
                  ? "linear-gradient(#f2c84b85,#f2c84b85)"
                  : undefined,
            }}
          >
            {piece && <Piece k={makePiece(piece)} theme={theme} />}
          </span>
        );
      })}
    </div>
  );
}
