// Plays the sounds of src/tones.ts, as loud as the student wants them.
import { tone, type Sound } from "./tones";
export type { Sound };
export type Volume = { on: boolean; level: number };
/** The saved choice: "60" for a volume in percent, "off 60" when silenced. */
export function readVolume(text: string | null): Volume {
  const level = Number(text?.match(/\d+/)?.[0] ?? 70);
  return { on: !text?.startsWith("off"), level: Math.min(100, level) };
}
export const volume = () => readVolume(localStorage.getItem("sound"));
export function setVolume({ on, level }: Volume) {
  try {
    localStorage.setItem("sound", (on ? "" : "off ") + Math.round(level));
  } catch {}
  if (on) wake();
  else void audio?.suspend().catch(() => {});
}
let audio: AudioContext | undefined,
  rest: ReturnType<typeof setTimeout> | undefined,
  seed = Math.floor(Math.random() * 1e6);
// The board and the verdict on an exercise may sound together.
const verdicts: Sound[] = ["right", "wrong", "end", "low"],
  asked = { board: -1e9, verdict: -1e9 };
/** After half a minute of silence the sound device gets a rest. */
function doze() {
  clearTimeout(rest);
  rest = setTimeout(() => void audio?.suspend().catch(() => {}), 30000);
}
/** Audio starts with the first click or key, as browsers want it. */
function wake() {
  if (!volume().on) return;
  try {
    audio ??= new AudioContext({ latencyHint: "interactive" });
    if (audio.state !== "running") audio.resume().catch(() => {});
    doze();
  } catch {
    // A PC without a sound device stays silent.
  }
}
if (typeof window !== "undefined")
  for (const e of ["pointerdown", "keydown"])
    window.addEventListener(e, wake, { capture: true, passive: true });
// These answer a move, so they let its knock be heard first.
const after: Partial<Record<Sound, number>> = { right: 0.13, end: 0.24 };
/** Plays a sound, unless they are off. */
export function sound(kind: Sound, soft = false) {
  const { on, level } = volume(),
    now = performance.now(),
    voice = verdicts.includes(kind) ? "verdict" : "board";
  if (!on || !level || document.hidden) return;
  // One event never sounds twice, and a held arrow key does not rattle: it is
  // quiet until it rests.
  const pause = now - asked[voice];
  asked[voice] = now;
  if (pause < 60) return;
  // The desktop tests listen here. They have no ears.
  dispatchEvent(new CustomEvent("sound", { detail: { kind, soft } }));
  if (!audio) return;
  const play = () => {
    // A device that woke up late has missed it.
    if (audio?.state !== "running" || performance.now() - now > 350) return;
    const samples = tone(kind, ++seed, audio.sampleRate),
      buffer = audio.createBuffer(1, samples.length, audio.sampleRate),
      source = audio.createBufferSource(),
      gain = audio.createGain();
    buffer.copyToChannel(samples, 0);
    source.buffer = buffer;
    // Ears hear the lower half of a plain slider as hardly any change.
    gain.gain.value = (level / 100) ** 2 * (soft ? 0.45 : 1);
    source.connect(gain).connect(audio.destination);
    source.onended = () => gain.disconnect();
    source.start(audio.currentTime + (after[kind] || 0));
    doze();
  };
  try {
    if (audio.state === "running") play();
    else audio.resume().then(play, () => {});
  } catch {}
}
