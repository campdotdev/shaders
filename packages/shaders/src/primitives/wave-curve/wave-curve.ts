import { float, fwidth, mix, mul, type ShaderNodeObject, sin, smoothstep, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';
import { parseColorString } from '../color-space/cpu-convert.js';

interface WaveCurveOptions {
  frequency: TSLNode | number;
  amplitude: TSLNode | number;
}

const SCROLL_RATE = 2;
const BAND_RADIUS = 0.2;

export function waveCurve(
  centeredX: TSLNode | number,
  time: TSLNode | number,
  { frequency, amplitude }: WaveCurveOptions,
) {
  const phase = mul(centeredX, frequency).mul(Math.PI).sub(mul(time, SCROLL_RATE));

  return {
    offset(phaseShift: TSLNode | number = 0) {
      return sin(phase.add(phaseShift)).mul(amplitude);
    },
  };
}

type Position = ShaderNodeObject<Node>;

function normalizedPattern(sample: (position: Position) => TSLNode) {
  return {
    sample,
    remap(min: number, max: number) {
      return (position: Position) => mix(float(min), float(max), sample(position));
    },
    palette([start, end]: readonly [string, string]) {
      const from = vec3(...parseColorString(start));
      const to = vec3(...parseColorString(end));

      return (position: Position) => mix(from, to, sample(position));
    },
  };
}

export function waves({ time, ...options }: WaveCurveOptions & { time: TSLNode | number }) {
  function verticalOffset(position: Position) {
    const curve = waveCurve(position.x.mul(2).sub(1), time, options);
    const height = curve.offset().mul(-0.5).add(0.5);

    return position.y.sub(height);
  }

  return {
    verticalOffset,
    below() {
      return normalizedPattern((position) => {
        const offset = verticalOffset(position);
        const halfPixel = fwidth(offset).mul(0.5).max(1e-6);

        return smoothstep(halfPixel.negate(), halfPixel, offset).oneMinus();
      });
    },
    band() {
      return normalizedPattern((position) => {
        const distance = verticalOffset(position).abs();

        return smoothstep(float(0), float(BAND_RADIUS), distance).oneMinus();
      });
    },
  };
}
