// The rows of Settings that the kit does not have: one that does something, a
// number that is typed, one that is pulled, the name of the student and the
// message of Windows.
import { useState, type CSSProperties, type ReactNode } from "react";
import { Switch } from "./kit";
import { KEY, nameIn, readStudent } from "./student";
/** Says nothing when it is switched off. On is the usual state. */
export const telling = () => localStorage.getItem("reviewNotice") !== "off";
/** A row that does something. What it says at the end is not in its name. */
export const Act = ({
  name,
  note,
  disabled,
  press,
}: {
  name: string;
  note: ReactNode;
  disabled?: boolean;
  press: () => void;
}) => (
  <button
    className="entry"
    aria-label={name}
    disabled={disabled}
    onClick={press}
  >
    <b>{name}</b>
    <span className="note">{note}</span>
  </button>
);
const read = (text: string) => (text.trim() ? +text : NaN);
/**
 * A number that is typed. It counts as soon as it is one the setting allows,
 * and what is no such number is gone when the field is left.
 */
export function NumberRow({
  lead,
  value,
  min,
  max,
  step = 1,
  ok = (n) => Number.isInteger(n) && n >= min && n <= max,
  says = String,
  set,
  children,
}: {
  /** A picture of what its name says. */
  lead?: ReactNode;
  value: number;
  min: number;
  max: number;
  step?: number;
  ok?: (n: number) => boolean;
  /** How a number is written here. */
  says?: (n: number) => string;
  set: (n: number) => void;
  /** Its name. */
  children: ReactNode;
}) {
  const [draft, write] = useState<string>(),
    wrong = draft !== undefined && !ok(read(draft));
  return (
    <label className="entry">
      {lead && (
        <span className="lead" aria-hidden>
          {lead}
        </span>
      )}
      <b>{children}</b>
      <input
        type="number"
        {...{ min, max, step }}
        value={draft ?? says(value)}
        aria-invalid={wrong || undefined}
        onChange={(e) => {
          const n = read(e.target.value);
          write(e.target.value);
          if (ok(n) && n !== value) set(n);
        }}
        onBlur={() => write(undefined)}
      />
      {wrong && (
        <span className="bad">
          {says(min)}–{says(max)}
        </span>
      )}
    </label>
  );
}
/** How far something is, for the bar of a number or the field of a job. */
export const done = (share: number) => ({ "--done": share }) as CSSProperties;
/** A number that is pulled. */
export const Slide = ({
  value,
  min,
  max,
  step,
  disabled,
  says = String,
  set,
  children,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  /** How a number is written here. */
  says?: (n: number) => string;
  set: (n: number) => void;
  /** Its name. */
  children: ReactNode;
}) => (
  <label className="entry" style={{ color: disabled ? "var(--off)" : "" }}>
    <b>{children}</b>
    <input
      type="range"
      {...{ min, max, step, value, disabled }}
      style={done((value - min) / (max - min))}
      onChange={(e) => set(+e.target.value)}
    />
    <output>{says(value)}</output>
  </label>
);
export function NoticeSettings() {
  const [on, set] = useState(telling);
  return (
    <Switch
      on={on}
      turn={(next) => {
        localStorage.setItem("reviewNotice", next ? "on" : "off");
        set(next);
      }}
    >
      Windows message after a review
    </Switch>
  );
}
export function NameSettings() {
  const [name, set] = useState(
    () => readStudent(localStorage.getItem(KEY)).name || "",
  );
  return (
    <label className="entry">
      <b>Your name</b>
      <input
        value={name}
        maxLength={24}
        placeholder="Not set"
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => {
          set(e.target.value);
          const { name: _, ...rest } = readStudent(localStorage.getItem(KEY)),
            next = nameIn(e.target.value);
          localStorage.setItem(
            KEY,
            JSON.stringify(next ? { ...rest, name: next } : rest),
          );
        }}
      />
    </label>
  );
}
