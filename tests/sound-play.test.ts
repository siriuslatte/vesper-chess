// When a sound is played and when not, with a stand-in for the sound device.
import test, { mock } from "node:test";
import assert from "node:assert/strict";
let clock = 1000;
mock.method(performance, "now", () => clock);
mock.timers.enable({ apis: ["setTimeout"] });
const saved = new Map<string, string>(),
  page = new EventTarget(),
  document = { hidden: false },
  /** What reached the device: how loud, and how much later. */
  heard: { gain: number; wait: number; peak: number }[] = [];
let device: Device;
class Device {
  state = "suspended";
  sampleRate = 48000;
  currentTime = 5;
  destination = {};
  constructor() {
    device = this;
  }
  async resume() {
    this.state = "running";
  }
  async suspend() {
    this.state = "suspended";
  }
  createBuffer() {
    const buffer = {
      peak: 0,
      copyToChannel(x: Float32Array) {
        buffer.peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      },
    };
    return buffer;
  }
  createGain() {
    return { gain: { value: 1 }, connect: () => {}, disconnect: () => {} };
  }
  createBufferSource() {
    let out = { gain: { value: 0 } };
    return {
      buffer: { peak: 0 },
      connect(to: typeof out) {
        out = to;
        return to;
      },
      start(at: number) {
        heard.push({
          gain: out.gain.value,
          wait: Math.round((at - device.currentTime) * 100) / 100,
          peak: this.buffer.peak,
        });
      },
    };
  }
}
for (const [name, value] of Object.entries({
  document,
  window: page,
  dispatchEvent: (e: Event) => page.dispatchEvent(e),
  AudioContext: Device,
  localStorage: {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
  },
}))
  Object.defineProperty(globalThis, name, { value, configurable: true });
const { sound, setVolume, volume } = await import("../src/sound");
const settled = () => new Promise((ok) => setImmediate(ok));
/** The sounds that a few events make, some time apart. */
async function after(events: () => void, ms = 1000) {
  clock += ms;
  heard.length = 0;
  events();
  await settled();
  return heard.length;
}
test("nothing plays before the first click, and then it does", async () => {
  assert.equal(await after(() => sound("move")), 0);
  page.dispatchEvent(new Event("pointerdown"));
  await settled();
  assert.equal(await after(() => sound("move")), 1);
  assert.ok(heard[0].peak * heard[0].gain < 0.35, "Quiet at the usual volume");
});
test("one event sounds once, a move and the verdict on it both", async () => {
  assert.equal(
    await after(() => {
      sound("move");
      sound("capture");
    }),
    1,
  );
  assert.equal(
    await after(() => {
      sound("right");
      sound("capture");
    }),
    2,
  );
  assert.ok(heard[0].wait > heard[1].wait, "The move is heard first");
});
test("a held arrow key is quiet until it rests", async () => {
  const steps = await after(() => {
    for (let i = 0; i < 40; i++) {
      clock += 33;
      sound("move");
    }
  });
  assert.equal(steps, 1);
  assert.equal(await after(() => sound("move")), 1);
});
test("a soft sound is softer, and a lower volume too", async () => {
  await after(() => sound("move"));
  const loud = heard[0].gain;
  await after(() => sound("move", true));
  assert.ok(heard[0].gain < loud * 0.6);
  setVolume({ on: true, level: 35 });
  await after(() => sound("move"));
  assert.ok(heard[0].gain < loud * 0.4);
  setVolume({ on: true, level: 70 });
});
test("a hidden window and silenced sounds play nothing", async () => {
  document.hidden = true;
  for (const kind of ["move", "end", "low"] as const)
    assert.equal(await after(() => sound(kind)), 0);
  document.hidden = false;
  setVolume({ on: false, level: 70 });
  assert.equal(await after(() => sound("move")), 0);
  assert.deepEqual(volume(), { on: false, level: 70 });
  setVolume({ on: true, level: 70 });
  await settled();
  assert.equal(await after(() => sound("move")), 1);
});
test("the device rests after half a minute and wakes for the next move", async () => {
  mock.timers.tick(31000);
  await settled();
  assert.equal(device.state, "suspended");
  assert.equal(await after(() => sound("move")), 1);
  // One that needs too long has missed the move.
  await device.suspend();
  device.resume = async () => {
    clock += 900;
    device.state = "running";
  };
  assert.equal(await after(() => sound("move")), 0);
});
test("a device that does not work leaves everything else alone", () => {
  device.state = "running";
  device.createBufferSource = () => {
    throw Error("No device");
  };
  clock += 1000;
  assert.doesNotThrow(() => sound("move"));
});
