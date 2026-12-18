export interface SmootherOptions {
  smoothing: number;
  settleThreshold: number;
}

const MAX_WAKE_TICK_DELTA = 1 / 30;

export class Smoother {
  private readonly values: number[];
  private readonly targets: number[];
  private readonly smoothing: number;
  private readonly settleThreshold: number;

  constructor(initial: readonly number[], { smoothing, settleThreshold }: SmootherOptions) {
    this.values = [...initial];
    this.targets = [...initial];
    this.smoothing = clamp01(smoothing);
    this.settleThreshold = settleThreshold;
  }

  get(): readonly number[] {
    return this.values;
  }

  setTarget(next: readonly number[]): void {
    for (let index = 0; index < this.targets.length; index += 1) {
      this.targets[index] = next[index] ?? 0;
    }
  }

  tick(delta: number, afterIdle = false): boolean {
    const smoothingDelta = afterIdle ? Math.min(delta, MAX_WAKE_TICK_DELTA) : delta;
    const frames = smoothingDelta * 60;
    const factor = this.smoothing === 0 ? 1 : 1 - Math.pow(this.smoothing, frames);
    const count = this.values.length;
    const withinThreshold = this.willSettle(factor);

    let moved = false;

    for (let index = 0; index < count; index += 1) {
      const target = this.targets[index] ?? 0;
      const previous = this.values[index] ?? 0;
      const next = withinThreshold ? target : lerp(previous, target, factor);

      if (next !== previous) {
        this.values[index] = next;
        moved = true;
      }
    }

    return moved;
  }

  private willSettle(factor: number): boolean {
    for (let index = 0; index < this.values.length; index += 1) {
      const target = this.targets[index] ?? 0;
      const stepped = lerp(this.values[index] ?? 0, target, factor);

      if (Math.abs(target - stepped) >= this.settleThreshold) return false;
    }

    return true;
  }
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const lerp = (startValue: number, endValue: number, blendFactor: number) =>
  startValue + (endValue - startValue) * blendFactor;
