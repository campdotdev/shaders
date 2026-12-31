import type { AnimatableProp } from '../animatable-signal/animatable-signal.js';

export type SourceSpeeds = ReadonlyArray<AnimatableProp<number>> | 'always';

export const isStill = (speeds: SourceSpeeds): boolean =>
  speeds !== 'always' && speeds.every((speed) => speed === 0);
