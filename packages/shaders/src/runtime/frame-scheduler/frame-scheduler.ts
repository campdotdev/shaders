export interface SchedulerTick {
  delta: number;
  elapsed: number;
  now: number;
}

export type SchedulerClient = (tick: SchedulerTick) => void;

export type SchedulerStage = 'prepare' | 'draw';

const FRAME_CAP_TOLERANCE = 0.1;

export class FrameScheduler {
  private readonly clients = new Set<SchedulerClient>();
  private readonly prepareClients = new Set<SchedulerClient>();
  private readonly phaseResetListeners = new Set<(originSeconds: number) => void>();
  private phaseOrigin = 0;
  private readonly pauseListeners = new Set<(paused: boolean) => void>();
  private rafId: number | null = null;
  private running = false;
  private paused = false;
  private flushPending = false;
  private startedAt = 0;
  private lastTickAt = 0;
  private resumedFromPause = false;
  private minTickGap = 0;

  private idleVotes = 0;
  private animatedVotes = 0;

  get idle(): boolean {
    return this.idleVotes > 0 && this.animatedVotes === 0;
  }

  start(): void {
    this.running = true;
    this.resume();
    this.maybeQueue();
  }

  stop(): void {
    this.running = false;
    this.cancel();
  }

  pause(): void {
    if (this.paused) return;
    this.paused = true;
    for (const listener of this.pauseListeners) listener(true);
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.resumedFromPause = true;
    for (const listener of this.pauseListeners) listener(false);
    if (this.running) this.maybeQueue();
  }

  onPauseChange(listener: (paused: boolean) => void): () => void {
    this.pauseListeners.add(listener);

    return () => {
      this.pauseListeners.delete(listener);
    };
  }

  setMaxFPS(maxFPS: number | undefined): void {
    const capped = maxFPS !== undefined && Number.isFinite(maxFPS) && maxFPS > 0;

    this.minTickGap = capped ? (1000 / maxFPS) * (1 - FRAME_CAP_TOLERANCE) : 0;
  }

  add(client: SchedulerClient, stage: SchedulerStage = 'draw'): void {
    if (stage === 'prepare') this.prepareClients.add(client);
    else this.clients.add(client);
    if (this.running) this.maybeQueue();
  }

  remove(client: SchedulerClient): void {
    this.clients.delete(client);
    this.prepareClients.delete(client);
  }

  dispose(): void {
    this.stop();
    this.clients.clear();
    this.prepareClients.clear();
    this.phaseResetListeners.clear();
    this.pauseListeners.clear();
  }

  onPhaseReset(listener: (originSeconds: number) => void): () => void {
    this.phaseResetListeners.add(listener);

    return () => {
      this.phaseResetListeners.delete(listener);
    };
  }

  resetPhases(): void {
    for (const listener of this.phaseResetListeners) listener(this.phaseOrigin);
  }

  setPhaseOrigin(seconds: number): void {
    this.phaseOrigin = seconds;
  }

  setIdle(idle: boolean): () => void {
    if (idle) {
      const wasIdle = this.idle;

      this.idleVotes += 1;
      const nowIdle = this.idle;

      if (!wasIdle && nowIdle) this.onBecameIdle();

      return () => {
        const prevIdle = this.idle;

        this.idleVotes = Math.max(0, this.idleVotes - 1);
        const afterIdle = this.idle;

        if (prevIdle && !afterIdle) this.onBecameAnimated();
      };
    } else {
      const wasIdle = this.idle;

      this.animatedVotes += 1;
      if (wasIdle) this.onBecameAnimated();

      return () => {
        const prevIdle = this.idle;

        this.animatedVotes = Math.max(0, this.animatedVotes - 1);
        const nowIdle = this.idle;

        if (!prevIdle && nowIdle) this.onBecameIdle();
      };
    }
  }

  requestRender(): boolean {
    if (!this.idle) return false;
    const startedIdleFlush = !this.flushPending;

    this.flushPending = true;
    this.maybeQueue();

    return startedIdleFlush;
  }

  private onBecameIdle(): void {
    this.flushPending = true;
    this.maybeQueue();
  }

  private onBecameAnimated(): void {
    this.flushPending = false;
    this.maybeQueue();
  }

  private maybeQueue(): void {
    if (this.rafId !== null) return;
    if (!this.running) return;
    if (this.clients.size === 0 && this.prepareClients.size === 0) return;
    if (this.idle && !this.flushPending) return;
    this.rafId = requestAnimationFrame(this.frame);
  }

  private cancel(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private arrivesTooSoonForFrameCap(now: number): boolean {
    if (this.minTickGap === 0 || this.startedAt === 0) return false;

    return now - this.lastTickAt < this.minTickGap;
  }

  private readonly frame = (now: number): void => {
    this.rafId = null;
    if (!this.running || this.paused) return;
    if (this.arrivesTooSoonForFrameCap(now)) {
      this.maybeQueue();

      return;
    }

    if (this.startedAt === 0) {
      this.startedAt = now;
      this.lastTickAt = now;
    }
    if (this.resumedFromPause) {
      this.resumedFromPause = false;
      this.startedAt += now - this.lastTickAt;
      this.lastTickAt = now;
    }
    const delta = (now - this.lastTickAt) / 1000;
    const elapsed = (now - this.startedAt) / 1000;

    this.lastTickAt = now;

    const tick: SchedulerTick = { delta, elapsed, now };

    for (const client of this.prepareClients) {
      client(tick);
    }
    for (const client of this.clients) {
      client(tick);
    }

    this.flushPending = false;
    this.maybeQueue();
  };
}
