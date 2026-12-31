import { parseColorString } from '@camp-dev/shaders/color';
import { abs, dot, float, If, mix, normalize, smoothstep, vec3 } from 'three/tsl';

import { integrateCurtains } from '../../../../../../packages/shaders/src/components/aurora/curtains';
import { STEP_COUNT } from '../../../../../../packages/shaders/src/components/aurora/sky';
import type {
  PatternValue,
  Position,
} from '../../../../../../packages/shaders/src/primitives/pattern/pattern';

type SurfaceSample = (dx: number, dy: number) => { depth: Position; texture: PatternValue };

interface Lighting {
  depthOnly: boolean;
  sheen: PatternValue;
  backlight: PatternValue;
  pool: Position;
  colors: readonly [string, string, string];
}

export function illuminate(
  sampleAt: SurfaceSample,
  { depthOnly, sheen, backlight, pool, colors }: Lighting,
) {
  const { depth, texture } = sampleAt(0, 0);

  if (depthOnly) return vec3(depth.oneMinus());

  const offset = 0.0005;
  const dx = sampleAt(offset, 0).depth.sub(depth);
  const dy = sampleAt(0, offset).depth.sub(depth);
  const normal = normalize(vec3(dx, dy, 4.8 * offset));
  const facing = dot(normal, normalize(vec3(-0.32, 0.45, 1))).max(0);
  const highlight = facing.pow(23).mul(sheen);
  const shadow = vec3(...parseColorString(colors[2]));
  const midtone = vec3(...parseColorString(colors[1]));
  const light = vec3(...parseColorString(colors[0]));
  const exposure = smoothstep(0.1, 0.81, depth).oneMinus();
  const shaded = shadow
    .add(midtone.mul(facing.pow(3)).mul(0.12))
    .add(light.mul(highlight).mul(0.39))
    .mul(exposure.mul(0.975).add(0.025))
    .toVar();

  If(float(backlight).greaterThan(0), () => {
    const thickness = normal.z.mul(1.35).add(0.55).toVar();
    const glow = integrateCurtains(
      (step, jitter) => abs(step.div(STEP_COUNT).sub(jitter).sub(depth)).mul(thickness),
      (step) => mix(light, midtone, smoothstep(0.05, 0.44, step.div(STEP_COUNT))),
    );
    const mask = facing.mul(0.63).add(0.13).add(highlight.mul(0.68)).mul(pool);
    const transmitted = smoothstep(0, 1.1, glow.rgb.mul(mask).mul(1.5).mul(backlight));

    shaded.addAssign(transmitted);
  });

  return shaded.mul(texture);
}
