import type { InputState } from './types';

/** Compact per-tick input history, sized for a minute before growing. */
export class InputLog {
  private frames = new Uint8Array(3600);
  length = 0;

  append(input: InputState) {
    if (this.length === this.frames.length) {
      const next = new Uint8Array(this.frames.length * 2);
      next.set(this.frames);
      this.frames = next;
    }
    const steer = input.steer < -0.5 ? 0 : input.steer > 0.5 ? 2 : 1;
    this.frames[this.length++] = steer
      | (input.throttle ? 1 << 2 : 0)
      | (input.brake ? 1 << 3 : 0)
      | (input.nitro ? 1 << 4 : 0);
  }

  at(tick: number): InputState | null {
    if (!Number.isInteger(tick) || tick < 0 || tick >= this.length) return null;
    const frame = this.frames[tick];
    return {
      steer: (frame & 3) === 0 ? -1 : (frame & 3) === 2 ? 1 : 0,
      throttle: (frame & (1 << 2)) !== 0,
      brake: (frame & (1 << 3)) !== 0,
      nitro: (frame & (1 << 4)) !== 0,
    };
  }

  snapshot(): Uint8Array {
    return this.frames.slice(0, this.length);
  }

  static fromSnapshot(snapshot: Uint8Array): InputLog {
    const log = new InputLog();
    log.frames = snapshot.slice();
    log.length = snapshot.length;
    return log;
  }

  reset() {
    this.length = 0;
  }
}
