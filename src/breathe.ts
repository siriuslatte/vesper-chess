/** Lets the window draw and answer, when the last time is a moment ago. */
export function breather(every = 12) {
  let last = performance.now();
  return async () => {
    if (performance.now() - last < every) return;
    await new Promise((ok) => setTimeout(ok));
    last = performance.now();
  };
}
