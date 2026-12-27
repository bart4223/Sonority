// Collects one screen of samples for the scope, starting at a rising zero crossing.

export const FRAME_SIZE = 256;

export class Capture {
  private readonly frame = new Float32Array(FRAME_SIZE);
  private readonly filling = new Float32Array(FRAME_SIZE);
  private index = -1; // -1: waiting for the trigger
  private waited = 0;
  private skipped = 0;
  private last = 0;
  private fresh = false;

  /** step: number of samples per point of the frame. */
  push(value: number, step: number): void {
    const rising = this.last < 0 && value >= 0;
    this.last = value;
    if (this.index < 0) {
      // without a trigger (constant signal) start anyway after a while
      if (!rising && ++this.waited < step * FRAME_SIZE * 2) return;
      this.index = 0;
      this.waited = 0;
      this.skipped = step;
    }
    if (++this.skipped < step) return;
    this.skipped -= step;
    this.filling[this.index++] = value;
    if (this.index === FRAME_SIZE) {
      this.frame.set(this.filling);
      this.fresh = true;
      this.index = -1;
    }
  }

  /** The latest complete frame, once. */
  take(): Float32Array | null {
    if (!this.fresh) return null;
    this.fresh = false;
    return this.frame.slice();
  }
}
