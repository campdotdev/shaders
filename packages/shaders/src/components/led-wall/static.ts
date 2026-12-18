import {
  type AnimatableProp,
  isSignal,
  type PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';

export interface LedWallStaticInputs {
  flicker: AnimatableProp<number>;
  swellCenter: PositionProp;
  speed: AnimatableProp<number>;
  swell: AnimatableProp<number>;
}

export function isLedWallStatic({ flicker, speed, swell }: LedWallStaticInputs): boolean {
  if (isSignal(flicker) || isSignal(speed) || isSignal(swell)) return false;

  return flicker === 0 || speed === 0;
}
