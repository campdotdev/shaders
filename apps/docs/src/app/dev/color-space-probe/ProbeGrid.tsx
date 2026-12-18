'use client';

import { useEffect } from 'react';

import { type ColorSpace, mixColor, ShaderScene, useShaderContext } from '@camp-dev/shaders';
import { mix, step, uv, vec3, vec4 } from 'three/tsl';

import { addPlaneMesh } from '@/lib/meshUtils';
import { VisualTestPause } from '@/lib/visualTestHooks';

const SPACES: ColorSpace[] = ['linear', 'oklab', 'oklch', 'lch', 'hsl', 'hsv'];
const ROWS = SPACES.length;
const YELLOW: [number, number, number] = [1, 1, 0];
const BLUE: [number, number, number] = [0, 0, 1];

function ProbeMesh() {
  const shaderContext = useShaderContext();

  useEffect(() => {
    if (!shaderContext) return;

    const yellow = vec3(YELLOW[0], YELLOW[1], YELLOW[2]);
    const blue = vec3(BLUE[0], BLUE[1], BLUE[2]);
    const t = uv().x;
    const row = uv().y.mul(ROWS).floor();

    let gradient = mixColor(yellow, blue, t, 'linear');

    SPACES.forEach((space, index) => {
      if (index === 0) return;
      const spaceGradient = mixColor(yellow, blue, t, space);

      gradient = mix(gradient, spaceGradient, step(index, row));
    });

    return addPlaneMesh(shaderContext, vec4(gradient, 1));
  }, [shaderContext]);

  return null;
}

export default function ProbeGrid() {
  return (
    <div style={{ position: 'relative', width: '100%', height: 600 }}>
      <ShaderScene>
        <ProbeMesh />
        <VisualTestPause />
      </ShaderScene>
    </div>
  );
}
