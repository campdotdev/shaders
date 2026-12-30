import { fwidth, mul, sin, smoothstep } from 'three/tsl';

import type { TSLNode } from '../color-ramp/color-ramp.js';
import { bandWeight, normalizedPattern, type Position } from '../pattern/pattern.js';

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

export function waves({ time, ...options }: WaveCurveOptions & { time: TSLNode | number }) {
  function heightAt(x: Position, phaseShift: TSLNode | number = 0) {
    const curve = waveCurve(x.mul(2).sub(1), time, options);

    return curve.offset(phaseShift).mul(-0.5).add(0.5);
  }

  function verticalOffset(position: Position) {
    return position.y.sub(heightAt(position.x));
  }

  return {
    heightAt,
    verticalOffset,
    below() {
      return normalizedPattern((position) => {
        const offset = verticalOffset(position);
        const halfPixel = fwidth(offset).mul(0.5).max(1e-6);

        return smoothstep(halfPixel.negate(), halfPixel, offset).oneMinus();
      });
    },
    band(radius: TSLNode | number = BAND_RADIUS) {
      return normalizedPattern((position) => bandWeight(verticalOffset(position), radius));
    },
  };
}
