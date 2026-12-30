import { useAnimatableSpeed, useStaticSceneHint } from '@camp-dev/shaders';

import { useEdgeGlow } from '../use-edge-glow';
import { WaveBands } from '../wave-bands';
import type { LinesProps } from './patterns';

export function Lines({ path, edge, ...style }: LinesProps) {
  const { amplitude, frequency, speed } = path.wave;
  const time = useAnimatableSpeed(speed);
  const rim = useEdgeGlow(edge?.options);

  useStaticSceneHint(speed === 0);

  return (
    <WaveBands
      {...style}
      amplitude={amplitude}
      edge={rim}
      frequency={frequency}
      stagger={path.stagger}
      time={time}
    />
  );
}
