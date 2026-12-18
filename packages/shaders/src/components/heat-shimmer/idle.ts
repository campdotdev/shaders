import {
  type AnimatableProp,
  isSignal,
} from '../../react/hooks/animatable-signal/animatable-signal.js';

export interface HeatShimmerIdleInputs {
  strength: AnimatableProp<number>;
  speed: AnimatableProp<number>;
}

export function isHeatShimmerIdle({ strength, speed }: HeatShimmerIdleInputs): boolean {
  if (isSignal(strength) || isSignal(speed)) return false;

  return strength <= 0 || speed === 0;
}
