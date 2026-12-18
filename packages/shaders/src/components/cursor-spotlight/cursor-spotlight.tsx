'use client';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useCursor } from '../../react/hooks/use-cursor/use-cursor.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { CursorSpotlightShader } from './shader.js';

const POINTER_SMOOTHING = 0.65;

export interface CursorSpotlightProps {
  radius?: AnimatableProp<number>;
  intensity?: AnimatableProp<number>;
}

export function CursorSpotlight({ radius = 0.3, intensity = 0.75 }: CursorSpotlightProps) {
  const shaderContext = useShaderContext();

  useStaticSceneHint(true);

  const cursor = useCursor({ smoothing: POINTER_SMOOTHING, enabled: shaderContext !== null });

  return (
    <CursorSpotlightShader
      center={cursor}
      intensity={intensity}
      presence={cursor.presence}
      radius={radius}
    />
  );
}
