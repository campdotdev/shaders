'use client';

import { useEffect } from 'react';

import {
  float,
  fract,
  max,
  mix,
  type ShaderNodeObject,
  sin,
  smoothstep,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, type Node, PlaneGeometry } from 'three/webgpu';

import { colorRamp, type ColorSpace } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { parseColor, toColorRampStops } from '../shared/color.js';

export interface WaveLinesShaderLine {
  color?: string | string[];
}

export interface WaveLinesShaderProps {
  lines: WaveLinesShaderLine[];
  amplitude: AnimatableProp<number>;
  frequency: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  softness: AnimatableProp<number>;
  brightness: AnimatableProp<number>;
  opacity: AnimatableProp<number>;
  thickness: AnimatableProp<number>;
  baseline: AnimatableProp<number>;
  braiding: AnimatableProp<number>;
  breathing: AnimatableProp<number>;
  flare: AnimatableProp<number>;
  flareRadius: AnimatableProp<number>;
  colorDrift: AnimatableProp<number>;
  colorSpace: ColorSpace;
}

const DEFAULT_LAYER_COLOR = '#ff6f6a';

const BAND_HALF_WIDTH = 0.02;
const HALO_SCALE = 0.013;
const EDGE_EPSILON = 1e-4;
const EXPONENT_CRISP = 6;
const EXPONENT_HAZY = 1;
const DRIVE_SCALE = 2;
const BODY_EDGE = 0.004;

const SCROLL_RATE = 2;
const LINE_STAGGER = 0.35;
const BRAID_RATE = 0.35;
const PULSE_STAGGER = 0.35;
const FLARE_START = 0;

export function WaveLinesShader({
  lines,
  amplitude,
  frequency,
  speed,
  softness,
  brightness,
  opacity,
  thickness,
  baseline,
  braiding,
  breathing,
  flare: flareStrength,
  flareRadius,
  colorDrift,
  colorSpace,
}: WaveLinesShaderProps) {
  const shaderContext = useShaderContext();

  const ampUniform = useAnimatableUniform<number>(amplitude);
  const freqUniform = useAnimatableUniform<number>(frequency);
  const phaseUniform = useAnimatableSpeed(speed);
  const softnessUniform = useAnimatableUniform<number>(softness);
  const brightnessUniform = useAnimatableUniform<number>(brightness);
  const opacityUniform = useAnimatableUniform<number>(opacity);
  const thicknessUniform = useAnimatableUniform<number>(thickness);
  const baselineUniform = useAnimatableUniform<number>(baseline);
  const braidingUniform = useAnimatableUniform<number>(braiding);
  const breathingUniform = useAnimatableUniform<number>(breathing);
  const flareStrengthUniform = useAnimatableUniform<number>(flareStrength);
  const flareRadiusUniform = useAnimatableUniform<number>(flareRadius);
  const colorDriftUniform = useAnimatableUniform<number>(colorDrift);

  const linesKey = lines
    .map((line) => (Array.isArray(line.color) ? line.color.join(',') : (line.color ?? '')))
    .join('||');

  useEffect(() => {
    if (!shaderContext) return;

    const samplePosition = vec2(uv().x.mul(2).sub(1), uv().y.mul(2).sub(1));

    const yBase = samplePosition.y.add(baselineUniform);

    const time = phaseUniform;
    const wavePhase = samplePosition.x.mul(freqUniform).mul(Math.PI).sub(time.mul(SCROLL_RATE));

    const flareInput = samplePosition.x.abs().div(max(flareRadiusUniform, 0.05));
    const flareRamp = smoothstep(float(FLARE_START), float(1), flareInput);
    const flare = flareRamp.mul(flareRamp).mul(flareStrengthUniform).add(1);

    const driftedX = uv().x.sub(time.mul(colorDriftUniform));
    const rampT = fract(driftedX.mul(0.5).add(0.5)).mul(2).sub(1).abs();

    const halfWidth = thicknessUniform.mul(BAND_HALF_WIDTH).mul(flare);
    const exponent = mix(float(EXPONENT_CRISP), float(EXPONENT_HAZY), softnessUniform.clamp(0, 1));
    const haloScale = halfWidth.min(HALO_SCALE);
    const drive = brightnessUniform.mul(DRIVE_SCALE).max(0);
    const bodyOpacity = opacityUniform.clamp(0, 1);

    let waveColor = vec3(0, 0, 0);

    for (const [layerIndex, layer] of [...lines.entries()].reverse()) {
      const layerColor = layer.color ?? DEFAULT_LAYER_COLOR;

      let lineColor: ShaderNodeObject<Node>;

      if (Array.isArray(layerColor) && layerColor.length > 1) {
        const rampStops = toColorRampStops(layerColor.map((stopColor) => ({ color: stopColor })));

        lineColor = colorRamp(rampT, rampStops, colorSpace);
      } else {
        const singleColor = Array.isArray(layerColor)
          ? (layerColor[0] ?? DEFAULT_LAYER_COLOR)
          : layerColor;
        const [redChannel, greenChannel, blueChannel] = parseColor(singleColor);

        lineColor = vec3(redChannel, greenChannel, blueChannel);
      }

      const lineStagger = braidingUniform
        .mul(BRAID_RATE)
        .mul(time)
        .add(LINE_STAGGER)
        .mul(layerIndex);
      const wave = sin(wavePhase.add(lineStagger));

      const depthWeight = 1 - layerIndex / lines.length;
      const pulseBase = sin(time.add(layerIndex * PULSE_STAGGER));
      const pulse = sin(pulseBase.mul(Math.PI / 2));
      const envelope = pulse.mul(breathingUniform).mul(depthWeight).add(1);
      const layerY = yBase.add(wave.mul(ampUniform).mul(envelope));

      const distanceFromLine = layerY.abs();
      const distanceOutside = distanceFromLine.sub(halfWidth).max(0);
      const bodyCoverage = smoothstep(float(0), float(BODY_EDGE), distanceOutside).oneMinus();
      const rawGlow = haloScale.div(distanceOutside.add(EDGE_EPSILON)).pow(exponent).mul(drive);
      const haloLight = rawGlow.negate().exp().oneMinus();

      const bodyAlpha = bodyCoverage.mul(bodyOpacity);

      waveColor = vec3(mix(waveColor, vec3(lineColor), bodyAlpha));
      waveColor = waveColor.add(vec3(lineColor).mul(haloLight).mul(bodyAlpha.oneMinus()));
    }

    const material = new MeshBasicNodeMaterial();

    material.colorNode = vec4(waveColor, 1);

    const mesh = new Mesh(new PlaneGeometry(2, 2), material);

    shaderContext.scene.add(mesh);

    return () => {
      shaderContext.scene.remove(mesh);

      try {
        material.dispose();
      } catch {}
      try {
        mesh.geometry.dispose();
      } catch {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    shaderContext,
    linesKey,
    ampUniform,
    freqUniform,
    phaseUniform,
    softnessUniform,
    brightnessUniform,
    opacityUniform,
    thicknessUniform,
    baselineUniform,
    braidingUniform,
    breathingUniform,
    flareStrengthUniform,
    flareRadiusUniform,
    colorDriftUniform,
    colorSpace,
  ]);

  return null;
}
