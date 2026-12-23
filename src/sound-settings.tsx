// Sounds on or off and how loud. A change can be heard at once.
import { useEffect, useRef, useState } from "react";
import { Icon } from "./art";
import { setVolume, sound, volume } from "./sound";
import "./sound-settings.css";
export function SoundSettings() {
  const [now, set] = useState(volume),
    changed = useRef(false);
  function choose(next: typeof now) {
    changed.current = true;
    set(next);
    setVolume(next);
  }
  useEffect(() => {
    if (!changed.current || !now.on) return;
    // Once the slider rests, not at every step of it.
    const t = setTimeout(() => sound("move"), 90);
    return () => clearTimeout(t);
  }, [now]);
  return (
    <div className={"sound-settings" + (now.on ? "" : " off")}>
      <span className="sound-art">
        <Icon name={now.on ? "sound" : "mute"} size={22} />
      </span>
      <b>Sounds</b>
      <input
        type="range"
        min={5}
        max={100}
        step={5}
        aria-label="Volume"
        value={now.level}
        disabled={!now.on}
        style={{ "--share": now.level + "%" } as React.CSSProperties}
        onChange={(e) => choose({ on: true, level: +e.target.value })}
      />
      <output>{now.on ? now.level : "Off"}</output>
      <button
        role="switch"
        aria-checked={now.on}
        aria-label="Sounds"
        onClick={() => choose({ ...now, on: !now.on })}
      >
        <i />
      </button>
    </div>
  );
}
