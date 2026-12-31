import type { VoronoiProps as BaseProps } from '@camp-dev/shaders';

import { INITIAL } from '@/app/components/voronoi/params';

import { VoronoiShader } from '../../../../../../../packages/shaders/src/components/voronoi/shader';
import type { EdgeGlow } from '../gallery/patterns';
import { useEdgeGlow } from '../use-edge-glow';

export interface VoronoiProps extends BaseProps {
  edge?: EdgeGlow;
}

export function Voronoi({ edge, ...props }: VoronoiProps) {
  const rim = useEdgeGlow(edge?.options);

  return <VoronoiShader {...INITIAL} {...props} edge={rim} />;
}
