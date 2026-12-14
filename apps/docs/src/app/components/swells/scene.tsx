'use client';

import type { ReactNode } from 'react';

import { ShaderScene, Swells } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { INITIAL, type SwellsParams } from './params';

export default function SwellsScene({
  params = INITIAL,
  children,
}: {
  params?: SwellsParams;
  children?: ReactNode;
} = {}) {
  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      <Swells
        altitude={params.altitude}
        angle={params.angle}
        bend={params.bend}
        billow={params.billow}
        billowSpeed={params.billowSpeed}
        color={params.color}
        colorSpace={params.colorSpace}
        fieldOfView={params.fieldOfView}
        gather={params.gather}
        glideSpeed={params.glideSpeed}
        glintSize={params.glintSize}
        glints={params.glints}
        haze={params.haze}
        hazeColor={params.hazeColor}
        hueInterpolation={params.hueInterpolation}
        intro={params.intro}
        lightAngle={params.lightAngle}
        lightHeight={params.lightHeight}
        parallax={params.parallax}
        parallaxCenter="cursor"
        relief={params.relief}
        rimGlow={params.rimGlow}
        ripples={params.ripples}
        scale={params.scale}
        shadowColor={params.shadowColor}
        shadows={params.shadows}
        sharpness={params.sharpness}
        sheen={params.sheen}
        sheenColor={params.sheenColor}
        sheenFocus={params.sheenFocus}
        sheenStretch={params.sheenStretch}
        skylight={params.skylight}
        stretch={params.stretch}
        swellSpeed={params.swellSpeed}
        tilt={params.tilt}
      />
      {children}
    </ShaderScene>
  );
}
