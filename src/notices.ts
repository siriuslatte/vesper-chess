// The message of Windows that a review is ready. There is one at a time, and
// it adds up what has happened since the window was last in front.
export type Shown = { close: () => void };
export class Notices {
  private count = 0;
  private now?: Shown;
  constructor(
    private desk: {
      /** Whether the student is looking at something else. */
      away: () => boolean;
      show: (title: string, body: string, click: () => void) => Shown;
      /** Brings the window back with this review. */
      open: (id: string) => void;
    },
  ) {}
  /** A review in the background has finished. */
  ready(id: string, game: string) {
    if (!this.desk.away()) return;
    this.now?.close();
    this.count++;
    this.now = this.desk.show(
      this.count === 1
        ? "Your review is ready"
        : this.count + " reviews are ready",
      game,
      () => {
        this.seen();
        this.desk.open(id);
      },
    );
  }
  /** The window is in front again. */
  seen() {
    this.now?.close();
    this.now = undefined;
    this.count = 0;
  }
}
