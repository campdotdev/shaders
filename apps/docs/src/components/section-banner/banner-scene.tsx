'use client';

import { type ColorStop, LedWall, RadialGradient, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { BANNER_HEIGHT, BANNER_WIDTH } from './banner-geometry';

const GLOW_HALF_WIDTH = BANNER_WIDTH / 2;
const GLOW_HEIGHT = BANNER_HEIGHT;

const ORIGIN = [0.5, 1] as const;

const GLOW_STRETCH = GLOW_HALF_WIDTH / GLOW_HEIGHT;

const HALF_DIAGONAL = Math.hypot(BANNER_WIDTH / BANNER_HEIGHT / 2, 0.5);
const GLOW_RADIUS = GLOW_HEIGHT / BANNER_HEIGHT / HALF_DIAGONAL;

const LIME_STOPS: ColorStop[] = [
  { color: '#3a4a00', position: 0 },
  { color: '#2f3c00', position: 0.33 },
  { color: '#1d2507', position: 0.66 },
  { color: '#0b0f0d', position: 1 },
];

const BANNER_BLEED = 0.075;

const BANNER_FLICKER = 0.7;

const BANNER_SPEED = 1.8;

export default function BannerScene() {
  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      <RadialGradient
        center={ORIGIN}
        radius={GLOW_RADIUS}
        stops={LIME_STOPS}
        stretch={GLOW_STRETCH}
      />
      <LedWall
        bleed={BANNER_BLEED}
        flicker={BANNER_FLICKER}
        speed={BANNER_SPEED}
        swellCenter="cursor"
      />
    </ShaderScene>
  );
}
