import { useEffect } from 'react';

import { type FrameScheduler, useAnimatableSpeed, useShaderContext } from '@camp-dev/shaders';

type Phase = ReturnType<typeof useAnimatableSpeed>;

interface PatternClock {
  active: Set<Phase>;
  last: number;
}

const scenes = new WeakMap<FrameScheduler, WeakMap<object, PatternClock>>();

export function usePatternTime(pattern: object, speed: number) {
  const scheduler = useShaderContext()?.scheduler;
  const time = useAnimatableSpeed(speed);

  useEffect(() => {
    if (!scheduler) return;

    const clocks = scenes.get(scheduler) ?? new WeakMap<object, PatternClock>();
    const clock = clocks.get(pattern) ?? { active: new Set<Phase>(), last: time.value };
    const [leader] = clock.active;

    scenes.set(scheduler, clocks);
    clocks.set(pattern, clock);
    time.value = leader?.value ?? clock.last;
    clock.active.add(time);

    return () => {
      clock.last = time.value;
      clock.active.delete(time);
    };
  }, [scheduler, time, pattern]);

  return time;
}
