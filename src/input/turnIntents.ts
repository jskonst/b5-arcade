import { DOUBLE_TAP_MS } from './gestures';

type Direction = -1 | 0 | 1;
export const TURN_HOLD_MS = 100;
const TAP_TURN_DEG = 12;

/** A quick input is ambiguous until the double-tap window closes; holds steer continuously. */
export class TurnIntents {
  private dir: Direction = 0;
  private since = 0;
  private pending: Direction = 0;
  private pendingAt = 0;
  private held = false;
  private waitForNeutral = false;

  reset(): void {
    this.dir = this.pending = 0;
    this.held = this.waitForNeutral = false;
  }

  suppress(): void {
    this.reset();
    this.waitForNeutral = true;
  }

  step(dir: Direction, now: number): { turn: Direction; nudge: number; roll: Direction } {
    if (this.waitForNeutral) {
      this.waitForNeutral = dir !== 0;
      return { turn: 0, nudge: 0, roll: 0 };
    }
    let nudge = 0;
    if (this.pending !== 0 && now - this.pendingAt > DOUBLE_TAP_MS) {
      nudge = this.pending * TAP_TURN_DEG;
      this.pending = 0;
    }
    if (dir !== this.dir) {
      if (this.dir !== 0 && !this.held) {
        this.pending = this.dir;
        this.pendingAt = this.since;
      }
      this.dir = dir;
      this.since = now;
      this.held = false;
      if (dir !== 0 && this.pending === dir && now - this.pendingAt <= DOUBLE_TAP_MS) {
        this.suppress();
        return { turn: 0, nudge: 0, roll: dir };
      }
    }
    if (dir !== 0 && now - this.since >= TURN_HOLD_MS) {
      this.held = true;
    }
    return { turn: this.held ? dir : 0, nudge, roll: 0 };
  }
}
