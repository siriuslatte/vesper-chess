// The parts every page is built from. docs/design.md shows how they go
// together.
import {
  Children,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";
import { Icon } from "./art";
import { Badge } from "./badge";
import { Guide } from "./coach";
import { colorsOf } from "./figures";
import { frameOf, measures, type Frame } from "./frame";
import "./kit.css";
/** What Windows knows about the bar on top, where it draws its buttons. */
let drawn = "";
function paint() {
  const { style, classList } = document.documentElement,
    night = classList.contains("night"),
    bar = parseFloat(style.getPropertyValue("--bar")),
    // On an upright screen the page floats below the top of the window. In a
    // tall bar the buttons of Windows stay in their corner.
    high = classList.contains("afloat") ? 40 : bar > 100 ? 48 : bar,
    now = high + "," + night;
  if (!high || now === drawn) return;
  drawn = now;
  void window.desk.bar(high, night);
}
/** Measures the window and gives the style sheets its lines. */
function measure(): Frame {
  const frame = frameOf(innerWidth, innerHeight),
    { style, classList } = document.documentElement;
  for (const [k, v] of Object.entries(measures(frame))) style.setProperty(k, v);
  style.fontSize = frame.letter + "px";
  classList.toggle("across", frame.across);
  classList.toggle("afloat", frame.height < innerHeight);
  paint();
  return frame;
}
/** The frame now, and again whenever the window changes its size. */
export function useFrame(): Frame {
  // Before the first picture, as some parts measure their text right away.
  const [frame, set] = useState(measure);
  useEffect(() => {
    const again = () => set(measure());
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, []);
  return frame;
}
/** How pages look, from the settings. */
export const Looks = createContext<{
  /** A dark page: for Black, never, or always. */
  page: "side" | "light" | "dark";
  /** Whether a board takes the colors of the opponent. */
  rivals: boolean;
}>({ page: "side", rivals: true });
/** The squares against an opponent of the app, if they have their own. */
export const useColors = (bot?: string) => {
  const { rivals } = useContext(Looks);
  return bot && rivals ? colorsOf[bot.split(":")[0]] : undefined;
};
/**
 * A page: what is on the left stands in the place of the board, the rest is
 * the panel. `night` is for someone who plays Black.
 */
export function Stage({
  name,
  field,
  meter,
  night = false,
  colors,
  over,
  children,
}: {
  name: string;
  field: ReactNode;
  /** How the game stands, between board and panel. */
  meter?: ReactNode;
  night?: boolean;
  /** Light and dark squares, against an opponent of the app. */
  colors?: [string, string];
  /** What is open over the panel, if anything is. */
  over?: ReactNode;
  children: ReactNode;
}) {
  const { page } = useContext(Looks),
    dark = page === "side" ? night : page === "dark";
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("night", dark);
    paint();
  }, [dark]);
  return (
    <main
      className={"stage " + name}
      style={
        colors &&
        ({ "--light": colors[0], "--dark": colors[1] } as CSSProperties)
      }
    >
      <div className="field">{field}</div>
      {meter}
      <section className="panel">{children}</section>
      {over}
    </main>
  );
}
/**
 * Something opened over the panel, or over the whole page. The board behind it
 * hears no keys as long as it is there.
 */
export function Over({
  name,
  title = name,
  whole,
  close,
  children,
}: {
  name: string;
  title?: ReactNode;
  whole?: boolean;
  close: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null),
    shut = useRef(close);
  shut.current = close;
  useEffect(() => {
    // The keyboard goes on where it was. After the mouse there is no such place.
    const at = document.activeElement,
      before = at?.matches(":focus-visible") && at;
    if (!box.current!.contains(at)) box.current!.focus();
    const key = (e: KeyboardEvent) => {
      // Only the one on top, when something else lies below it.
      if (
        !["Escape", "Enter"].includes(e.key) ||
        [...document.querySelectorAll(".modal")].at(-1) !== box.current
      )
        return;
      if (e.key === "Enter") {
        // Its yellow thing, unless something else has the focus.
        const go = box.current!.querySelector<HTMLElement>(
            ":scope > :is(.acts, .panel > .acts) > .go:enabled",
          ),
          // After a click the page itself has it.
          free = e.target === box.current || e.target === document.body;
        if (e.repeat || !go || !free) return;
        e.preventDefault();
        e.stopPropagation();
        return go.click();
      }
      // The first one is for a list that stands open.
      if (box.current!.querySelector("select:open")) return;
      e.stopPropagation();
      shut.current();
    };
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);
  return (
    <section
      className={"over modal" + (whole ? " whole" : "")}
      role="dialog"
      aria-label={name}
      tabIndex={-1}
      ref={box}
    >
      <div className="head">
        <h2>{title}</h2>
        <button className="icon" title="Close" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      {children}
    </section>
  );
}
/**
 * What keys do on a page, mostly Enter the yellow thing and Escape the way
 * back. A window above the page, a field to type in and a button that was
 * reached with the keyboard keep their own.
 */
export function useKeys(keys: Partial<Record<string, () => void>>) {
  const now = useRef(keys);
  now.current = keys;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const act = now.current[e.key],
        at = e.target as Element;
      if (
        !act ||
        e.defaultPrevented ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        (e.repeat && !e.key.startsWith("Arrow")) ||
        document.querySelector(".modal, .promotion") ||
        at.matches?.("input, select, textarea") ||
        (e.key === "Enter" && at.closest?.("button"))
      )
        return;
      e.preventDefault();
      act();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
}
/** The yellow thing of a page. Enter presses it, wherever the focus is. */
export function Go({
  press,
  disabled,
  eager,
  children,
}: {
  press: () => void;
  disabled?: boolean;
  /** Takes the focus as well, where something has to be answered. */
  eager?: boolean;
  children: ReactNode;
}) {
  useKeys({ Enter: disabled ? undefined : press });
  return (
    <button
      className="go"
      autoFocus={eager}
      disabled={disabled}
      onClick={press}
    >
      {children}
    </button>
  );
}
/** How the game stands, White's share against Black's, along the board. */
export const Meter = ({
  share,
  flip,
  says,
}: {
  /** White's part in percent. */
  share: number;
  flip: boolean;
  says?: string;
}) => (
  <div
    className="meter"
    data-flip={flip || undefined}
    role="img"
    aria-label={says || "Evaluation"}
    title={says}
  >
    <i style={{ height: 100 - share + "%" }} />
  </div>
);
/** A title that gets smaller before it runs into what stands beside it. */
export function Title({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  // It has to fit again in a window of another size.
  useFrame();
  useLayoutEffect(() => {
    const h1 = ref.current!,
      least = 1;
    h1.style.fontSize = h1.style.whiteSpace = "";
    if (!h1.clientWidth) return;
    // Letters do not shrink evenly, so it takes more than one look.
    for (let size = 1.375; h1.scrollWidth > h1.clientWidth;) {
      if (size === least) {
        h1.style.whiteSpace = "normal";
        return;
      }
      size = Math.max(least, (size * h1.clientWidth) / h1.scrollWidth - 0.01);
      h1.style.fontSize = size + "rem";
    }
  });
  return <h1 ref={ref}>{children}</h1>;
}
/** The coach, or someone else, and what they say. */
export function Say({
  who = <Guide />,
  title,
  badge,
  score,
  deeper,
  foot,
  least = 3,
  news,
  className = "",
  children,
}: {
  who?: ReactNode;
  title?: ReactNode;
  /** The label of a move, in front of the title. */
  badge?: string;
  /** How the game stands, at the end of the title. */
  score?: string;
  /** Opens what is behind the score. */
  deeper?: () => void;
  /** What stands on the coach's line, below his words. */
  foot?: ReactNode;
  /** Height in half ranks, at least. */
  least?: number;
  /** He hops a little whenever this changes, and the words are read out. */
  news?: string | number;
  className?: string;
  children?: ReactNode;
}) {
  const before = useRef(news),
    fresh = before.current !== news;
  useEffect(() => {
    before.current = news;
  });
  return (
    <div
      className={"say " + className}
      data-new={fresh || undefined}
      style={{ "--least": least } as CSSProperties}
    >
      {who}
      <div
        className="words"
        aria-live={news === undefined ? undefined : "polite"}
      >
        {title !== undefined && (
          <div className="title">
            {badge && <Badge name={badge} />}
            <Title>{title}</Title>
            {score &&
              (deeper ? (
                <button
                  className="score"
                  title="Engine details"
                  onClick={deeper}
                >
                  {score}
                </button>
              ) : (
                <output className="score">{score}</output>
              ))}
          </div>
        )}
        {typeof children === "string"
          ? children && <p>{children}</p>
          : children}
      </div>
      {foot && <div className="foot">{foot}</div>}
    </div>
  );
}
/** A list with a row for each thing. `tall` ones are a whole rank high. */
export const Rows = ({
  tall,
  label,
  children,
}: {
  tall?: boolean;
  label?: string;
  children: ReactNode;
}) => (
  <div
    className={"rows" + (tall ? " tall" : "")}
    role="group"
    aria-label={label}
  >
    {children}
  </div>
);
/** One row: a number or picture in the first column, a name, and a detail. */
export function Row({
  lead,
  note,
  on,
  title,
  disabled,
  press,
  children,
  ...data
}: {
  lead?: ReactNode;
  note?: ReactNode;
  /** Whether it is the chosen one. */
  on?: boolean;
  title?: string;
  disabled?: boolean;
  press?: () => void;
  children: ReactNode;
  /** Says which one it is, for the tests. */
  [data: `data-${string}`]: string | undefined;
}) {
  const inside = (
    <>
      {lead !== undefined && <span className="lead">{lead}</span>}
      <b>{children}</b>
      {note !== undefined && <span className="note">{note}</span>}
    </>
  );
  return press ? (
    <button
      className="entry"
      aria-current={on || undefined}
      {...{ title, disabled, ...data }}
      onClick={press}
    >
      {inside}
    </button>
  ) : (
    <div className="entry" {...{ title, ...data }}>
      {inside}
    </div>
  );
}
/** A row that is on or off. */
export const Switch = ({
  on,
  turn,
  disabled,
  children,
}: {
  on: boolean;
  turn: (on: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
}) => (
  <button
    className="entry"
    role="switch"
    aria-checked={on}
    disabled={disabled}
    onClick={() => turn(!on)}
  >
    <b>{children}</b>
    <span className="note">{on ? "On" : "Off"}</span>
  </button>
);
type Options<T> = readonly (readonly [id: T, name: ReactNode])[];
/** One of a few, beside each other over the whole panel. */
export const Seg = <T extends string>({
  label,
  value,
  options,
  choose,
}: {
  label: string;
  value?: T;
  options: Options<T>;
  choose: (id: T) => void;
}) => (
  <div className="seg" role="group" aria-label={label}>
    {options.map(([id, name]) => (
      <button key={id} aria-pressed={id === value} onClick={() => choose(id)}>
        {name}
      </button>
    ))}
  </div>
);
/** The same with its name in the first column. */
export const Choice = <T extends string>({
  label,
  name = label,
  value,
  options,
  choose,
}: {
  label: string;
  /** The word in front, when it is another one. */
  name?: ReactNode;
  value?: T;
  options: Options<T>;
  choose: (id: T) => void;
}) => (
  <div className="choice" role="group" aria-label={label}>
    <span aria-hidden>{name}</span>
    {options.map(([id, name]) => (
      <button key={id} aria-pressed={id === value} onClick={() => choose(id)}>
        {name}
      </button>
    ))}
  </div>
);
/**
 * Pictures side by side in the place of the board, as its light and dark
 * squares. With more rows than columns it scrolls.
 */
export function Wall({
  across,
  label,
  className = "",
  ref,
  children,
}: {
  across: number;
  label: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
  /** Buttons with a picture and a `.name`. */
  children: ReactNode;
}) {
  const count = Children.toArray(children).length,
    all = across * Math.max(across, Math.ceil(count / across));
  return (
    <div
      className={"wall checked " + className}
      role="group"
      aria-label={label}
      data-across={across % 2 ? "odd" : across}
      style={{ "--across": across } as CSSProperties}
      ref={ref}
    >
      {children}
      {/* What is left over are empty squares. */}
      {Array.from({ length: all - count }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
}
/** A list that takes the height that is left, and ends with a whole row. */
export const Rest = ({
  className = "",
  unit,
  label,
  ref,
  children,
}: {
  className?: string;
  /** The height of a row, when it is not half a rank. */
  unit?: string;
  label?: string;
  ref?: Ref<HTMLDivElement>;
  children: ReactNode;
}) => (
  <div className="rest">
    <div
      className={"scroller " + className}
      style={unit ? ({ "--unit": unit } as CSSProperties) : undefined}
      aria-label={label}
      role={label ? "group" : undefined}
      ref={ref}
    >
      {children}
    </div>
  </div>
);
export type Mark = "right" | "wrong" | "now" | "";
/** Squares that fill one after the other: ten puzzles, a week, a round. */
export const Track = ({
  marks,
  label,
  children,
}: {
  marks: Mark[];
  label: string;
  /** What stands in a square, if anything does. */
  children?: (i: number) => ReactNode;
}) => (
  <div className="track" role="img" aria-label={label}>
    {marks.map((m, i) => (
      <span key={i} data-mark={m || undefined}>
        {children?.(i)}
      </span>
    ))}
  </div>
);
