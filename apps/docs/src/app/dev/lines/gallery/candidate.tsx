import { useStaticSceneHint } from '@camp-dev/shaders';

import { usePatternTime } from '../../use-pattern-time';
import { useEdgeGlow } from '../use-edge-glow';
import { WaveBands } from '../wave-bands';
import type { LinesProps } from './patterns';

export function Lines({ path, edge, ...style }: LinesProps) {
  const time = usePatternTime(path.options, path.options.speed);
  const rim = useEdgeGlow(edge?.options);

  useStaticSceneHint(path.options.speed === 0);

  return (
    <WaveBands
      colorDrift={0}
      colorSpace="oklab"
      flare={0}
      flareRadius={1}
      front="first"
      opacity={1}
      width={0.075}
      {...style}
      edge={rim}
      path={path}
      time={time}
    />
  );
}
