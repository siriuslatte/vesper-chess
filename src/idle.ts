// Closes what nobody has used for a while.
export class Idle {
  private timers = new Map<string, NodeJS.Timeout>();
  constructor(
    /** How long something may lie around, in milliseconds. */
    private after: number,
    private close: (name: string) => void,
  ) {}
  /** It is in use from now on. */
  hold(name: string) {
    clearTimeout(this.timers.get(name));
    this.timers.delete(name);
  }
  /** Nobody uses it for now. */
  free(name: string) {
    this.hold(name);
    const timer = setTimeout(() => {
      this.timers.delete(name);
      this.close(name);
    }, this.after);
    // It never keeps the app from closing.
    timer.unref?.();
    this.timers.set(name, timer);
  }
  stop() {
    for (const name of [...this.timers.keys()]) this.hold(name);
  }
}
