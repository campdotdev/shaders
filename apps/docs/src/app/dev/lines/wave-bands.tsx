import { useMemo } from 'react';

import {
  colorRamp,
  type ColorSpace,
  stableHash,
  type useAnimatableSpeed,
  useAnimatableUniform,
} from '@camp-dev/shaders';
import { floor, fract, mix, sin, smoothstep, uint, uv } from 'three/tsl';

import { toColorRampStops } from '../../../../../../packages/shaders/src/components/shared/color';
import type {
  LinePath,
  LineStack,
} from '../../../../../../packages/shaders/src/primitives/lines/lines';
import type {
  PatternValue,
  Position,
} from '../../../../../../packages/shaders/src/primitives/pattern/pattern';
import { waves } from '../../../../../../packages/shaders/src/primitives/wave-curve/wave-curve';
import { Lines } from './lines';
import type { BandPath } from './paths';

const pulseDelay = 0.35;

function noiseAt(x: Position) {
  const cell = floor(x).toInt().toUint();
  const blend = smoothstep(0, 1, fract(x));

  return mix(stableHash(cell), stableHash(cell.add(uint(1))), blend)
    .mul(2)
    .sub(1);
}

export interface BandStyle<Width = number> {
  layers: ReadonlyArray<{ colors: readonly string[]; width?: Width }>;
  width: number;
  front: 'first' | 'last';
  opacity: number;
  flare: number;
  flareRadius: number;
  colorDrift: number;
  colorSpace: ColorSpace;
}

interface PathProps {
  path: BandPath;
  time: ReturnType<typeof useAnimatableSpeed>;
}

interface WaveBandsProps extends BandStyle<PatternValue>, PathProps {
  edge?: LineStack['edge'];
}

function useBandPath({ path, time }: PathProps) {
  const noise = path.kind === 'noisePath' ? path.options : undefined;
  const amplitude = useAnimatableUniform(path.kind === 'waves' ? path.options.amplitude : 0);
  const breathing = path.kind === 'waves' ? path.breathing : 0;
  const cycles = useAnimatableUniform(path.options.frequency);
  const shift = useAnimatableUniform(path.stagger);
  const heightScale = useAnimatableUniform(noise?.height ?? 0);
  const detail = useAnimatableUniform(noise?.detail ?? 0);
  const drift = useAnimatableUniform(noise?.drift ?? 0);
  const noisy = noise !== undefined;

  return useMemo<LinePath>(() => {
    if (noisy) {
      const travel = time.mul(drift);

      return (x, index) => {
        const u = x.mul(cycles);
        const offset = shift.mul(index);
        const broad = noiseAt(u.mul(6.5).sub(travel).add(offset.mul(0.5)).add(3.5));
        const fine = noiseAt(u.mul(13).sub(travel.mul(1.5)).add(offset.mul(0.8)).add(66));

        return broad.add(fine.mul(detail)).mul(heightScale).add(0.5);
      };
    }

    const tide = waves({ time, frequency: cycles, amplitude });

    return (x, index, count) => {
      const height = tide.heightAt(x, shift.mul(index));
      const pulse = sin(sin(time.add(index * pulseDelay)).mul(Math.PI / 2));
      const gain = pulse.mul(breathing * (1 - index / count)).add(1);

      return height.sub(0.5).mul(gain).add(0.5);
    };
  }, [amplitude, breathing, cycles, detail, drift, heightScale, noisy, shift, time]);
}

export function WaveBands({
  layers,
  width,
  front,
  opacity,
  flare,
  flareRadius,
  colorDrift,
  colorSpace,
  edge,
  ...pathOptions
}: WaveBandsProps) {
  const { time } = pathOptions;
  const path = useBandPath(pathOptions);
  const lineWidth = useAnimatableUniform(width);
  const painted = useMemo(() => {
    const x = uv().x;
    const widening = smoothstep(0, flareRadius, x.mul(2).sub(1).abs()).pow(2).mul(flare).add(1);
    const gradient = fract(x.sub(time.mul(colorDrift)).mul(0.5).add(0.5))
      .mul(2)
      .sub(1)
      .abs();

    return layers.map(({ colors, width: override }) => ({
      width: widening.mul(override ?? lineWidth),
      color: colorRamp(
        gradient,
        toColorRampStops(colors.map((stop) => ({ color: stop }))),
        colorSpace,
      ),
    }));
  }, [colorDrift, colorSpace, flare, flareRadius, layers, lineWidth, time]);

  return (
    <Lines
      edge={edge}
      feather={0.002}
      front={front}
      layers={painted}
      opacity={opacity}
      path={path}
    />
  );
}
