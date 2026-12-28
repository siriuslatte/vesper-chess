// Rows of the General page: what the coach calls the student, and whether
// Windows says that a review is ready.
import { useState } from "react";
import { Icon } from "./art";
import { KEY, nameIn, readStudent } from "./student";
import "./general-rows.css";
/** Says nothing when it is switched off. On is the usual state. */
export const telling = () => localStorage.getItem("reviewNotice") !== "off";
export function Switch({
  name,
  on,
  set,
}: {
  name: string;
  on: boolean;
  set: (on: boolean) => void;
}) {
  return (
    <button
      role="switch"
      className="switch"
      aria-checked={on}
      aria-label={name}
      onClick={() => set(!on)}
    >
      <i />
    </button>
  );
}
export function NoticeSettings() {
  const [on, set] = useState(telling);
  return (
    <div className="general-row">
      <Icon name="review" size={20} />
      <b>Windows message when a review is ready</b>
      <Switch
        name="Windows message when a review is ready"
        on={on}
        set={(next) => {
          localStorage.setItem("reviewNotice", next ? "on" : "off");
          set(next);
        }}
      />
    </div>
  );
}
export function NameSettings() {
  const [name, set] = useState(
    () => readStudent(localStorage.getItem(KEY)).name || "",
  );
  return (
    <label className="general-row">
      <Icon name="coach" size={20} />
      <b>Your name</b>
      <input
        value={name}
        maxLength={24}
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
