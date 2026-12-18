'use client';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { FlutedGlassShader } from './shader.js';

export type CrossSectionName = 'prism' | 'round' | 'flat';

const CROSS_SECTION_DIAL: Record<CrossSectionName, number> = {
  prism: 0,
  round: 0.5,
  flat: 1,
};

export interface FlutedGlassProps {
  fluteWidth?: AnimatableProp<number>;
  angle?: AnimatableProp<number>;
  refraction?: AnimatableProp<number>;
  dispersion?: AnimatableProp<number>;
  crossSection?: AnimatableProp<number> | CrossSectionName;
  lightAngle?: AnimatableProp<number>;
  highlight?: AnimatableProp<number>;
  highlightColor?: string;
  shadow?: AnimatableProp<number>;
}

export function FlutedGlass({
  fluteWidth = 30,
  angle = 90,
  refraction = 1,
  dispersion = 0.2,
  crossSection = 'round',
  lightAngle = 135,
  highlight = 0.15,
  highlightColor = 'oklch(1 0 0)',
  shadow = 0.2,
}: FlutedGlassProps) {
  useStaticSceneHint(true);

  return (
    <FlutedGlassShader
      angle={angle}
      crossSection={
        typeof crossSection === 'string' ? CROSS_SECTION_DIAL[crossSection] : crossSection
      }
      dispersion={dispersion}
      fluteWidth={fluteWidth}
      highlight={highlight}
      highlightColor={highlightColor}
      lightAngle={lightAngle}
      refraction={refraction}
      shadow={shadow}
    />
  );
}
