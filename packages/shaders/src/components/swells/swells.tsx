'use client';

import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { SwellsShader } from './shader.js';

export interface SwellsProps {
  altitude?: AnimatableProp<number>;
  tilt?: AnimatableProp<number>;
  fieldOfView?: AnimatableProp<number>;
  scale?: AnimatableProp<number>;
  relief?: AnimatableProp<number>;
  sharpness?: AnimatableProp<number>;
  angle?: AnimatableProp<number>;
  ripples?: AnimatableProp<number>;
  stretch?: AnimatableProp<number>;
  bend?: AnimatableProp<number>;
  gather?: AnimatableProp<number>;
  lightAngle?: AnimatableProp<number>;
  lightHeight?: AnimatableProp<number>;
  color?: string;
  shadowColor?: string;
  sheen?: AnimatableProp<number>;
  sheenFocus?: AnimatableProp<number>;
  sheenStretch?: AnimatableProp<number>;
  sheenColor?: string;
  haze?: AnimatableProp<number>;
  hazeColor?: string;
  colorSpace?: ColorSpace;
  hueInterpolation?: HueInterpolation;
  glideSpeed?: AnimatableProp<number>;
  swellSpeed?: AnimatableProp<number>;
  billow?: AnimatableProp<number>;
  billowSpeed?: AnimatableProp<number>;
  parallax?: AnimatableProp<number>;
  parallaxCenter?: PositionProp;
  intro?: boolean;
  shadows?: AnimatableProp<number>;
  skylight?: AnimatableProp<number>;
  rimGlow?: AnimatableProp<number>;
  glints?: AnimatableProp<number>;
  glintSize?: AnimatableProp<number>;
}

/* eslint-disable complexity */
// fallow-ignore-next-line complexity
export function Swells({
  altitude = 1.5,
  tilt = 12,
  fieldOfView = 32,
  scale = 3,
  relief = 0.9,
  sharpness = 0.25,
  angle = 130,
  ripples = 0.6,
  stretch = 1,
  bend = 1,
  gather = 0,
  lightAngle = 265,
  lightHeight = 15,
  color = 'oklch(0.720 0.250 320)',
  shadowColor = 'oklch(0.303 0.152 265.847)',
  sheen = 0.5,
  sheenFocus = 12,
  sheenStretch = 1,
  sheenColor = 'oklch(0.932 0.047 343.895)',
  haze = 0.05,
  hazeColor = 'oklch(0.460 0.248 293.328)',
  colorSpace = 'oklab',
  hueInterpolation = 'shorter',
  glideSpeed = 0.3,
  swellSpeed = 0.3,
  billow = 0,
  billowSpeed = 0.12,
  parallax = 0,
  parallaxCenter = [0.5, 0.5],
  intro = true,
  shadows = 1,
  skylight = 0.5,
  rimGlow = 0.5,
  glints = 0.8,
  glintSize = 0.02,
}: SwellsProps) {
  return (
    <SwellsShader
      altitude={altitude}
      angle={angle}
      bend={bend}
      billow={billow}
      billowSpeed={billowSpeed}
      color={color}
      colorSpace={colorSpace}
      fieldOfView={fieldOfView}
      gather={gather}
      glideSpeed={glideSpeed}
      glintSize={glintSize}
      glints={glints}
      haze={haze}
      hazeColor={hazeColor}
      hueInterpolation={hueInterpolation}
      intro={intro}
      lightAngle={lightAngle}
      lightHeight={lightHeight}
      parallax={parallax}
      parallaxCenter={parallaxCenter}
      relief={relief}
      rimGlow={rimGlow}
      ripples={ripples}
      scale={scale}
      shadowColor={shadowColor}
      shadows={shadows}
      sharpness={sharpness}
      sheen={sheen}
      sheenColor={sheenColor}
      sheenFocus={sheenFocus}
      sheenStretch={sheenStretch}
      skylight={skylight}
      stretch={stretch}
      swellSpeed={swellSpeed}
      tilt={tilt}
    />
  );
}
