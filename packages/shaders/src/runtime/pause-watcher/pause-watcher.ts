import type { FrameScheduler } from '../frame-scheduler/frame-scheduler.js';
import { createIntersectionWatcher } from '../intersection/intersection.js';
import { createVisibilityWatcher } from '../visibility/visibility.js';

export interface PauseWatcher {
  setPaused(paused: boolean): void;
  dispose(): void;
}

export function createPauseWatcher(
  canvas: HTMLCanvasElement,
  scheduler: FrameScheduler,
): PauseWatcher {
  const visibility = createVisibilityWatcher();
  const intersection = createIntersectionWatcher(canvas);
  let pausedByApp = false;

  const updatePauseState = () => {
    if (!pausedByApp && visibility.isVisible() && intersection.isInView()) scheduler.resume();
    else scheduler.pause();
  };

  updatePauseState();

  const unsubscribeVisibility = visibility.subscribe(updatePauseState);
  const unsubscribeIntersection = intersection.subscribe(updatePauseState);

  return {
    setPaused(paused) {
      pausedByApp = paused;
      updatePauseState();
    },
    dispose() {
      unsubscribeVisibility();
      unsubscribeIntersection();
      visibility.dispose();
      intersection.dispose();
    },
  };
}
