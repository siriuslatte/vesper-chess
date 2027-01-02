// Sounds on or off and how loud. A change can be heard at once.
import { useEffect, useRef, useState } from "react";
import { Slide } from "./general-rows";
import { Switch } from "./kit";
import { setVolume, sound, volume } from "./sound";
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
    <>
      <Switch on={now.on} turn={(on) => choose({ ...now, on })}>
        Sounds
      </Switch>
      <Slide
        min={5}
        max={100}
        step={5}
        value={now.level}
        disabled={!now.on}
        set={(level) => choose({ on: true, level })}
      >
        Volume
      </Slide>
    </>
  );
}
