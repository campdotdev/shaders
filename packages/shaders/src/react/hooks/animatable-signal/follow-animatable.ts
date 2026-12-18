'use client';

import type { FrameScheduler } from '../../../engine.js';
import { type AnimatableProp, isSignal } from './animatable-signal.js';

export function followAnimatable<T>(
  value: AnimatableProp<T>,
  apply: (next: T) => void,
  scheduler: Pick<FrameScheduler, 'requestRender'> | undefined,
): (() => void) | undefined {
  const write = (next: T) => {
    apply(next);
    scheduler?.requestRender();
  };

  if (isSignal(value)) {
    write(value.get());

    return value.on('change', write);
  }
  write(value);

  return undefined;
}
