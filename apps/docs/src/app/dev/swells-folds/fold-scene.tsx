'use client';

// The approved satin close-up uses only public props. Compare its motion
// with ?roll, freeze the surface with ?still, or measure Bloom with ?bloom=0.08.
import { useState } from 'react';

import {
  Bloom,
  Grain,
  LinearGradient,
  RadialGradient,
  ShaderMonitor,
  ShaderScene,
  Swells,
} from '@camp-dev/shaders';

const VIOLET = 'oklch(0.30 0.13 310)';
const DARK = 'oklch(0.14 0.05 285)';
const SKY = [
  { color: VIOLET, position: 0.622 },
  { color: DARK, position: 1 },
];
const GLOW = [
  { color: 'oklch(0.70 0.17 345)', position: 0 },
  { color: 'oklch(0.48 0.19 325)', position: 0.2 },
  { color: VIOLET, position: 0.55 },
  { color: DARK, position: 1 },
];

export default function FoldScene() {
  const [query] = useState(
    () => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search),
  );
  const still = query.has('still');
  const roll = query.has('roll');
  const bloom = Number(query.get('bloom'));

  return (
    <main style={{ minHeight: '100vh', background: '#18151b', padding: 24 }}>
      <div
        style={{
          margin: '0 auto',
          maxWidth: 1636,
          aspectRatio: '1636 / 696',
          position: 'relative',
        }}
      >
        <ShaderScene maxDPR={2}>
          <LinearGradient angle={90} stops={SKY} />
          <RadialGradient center={[0.63, 0.378]} radius={0.5} stops={GLOW} stretch={3.5} />
          <Swells
            altitude={3.2}
            angle={42}
            bend={0.7}
            billow={roll ? 0 : 0.8}
            billowSpeed={still ? 0 : 0.12}
            color="oklch(0.68 0.155 350)"
            fieldOfView={32}
            gather={0.65}
            glideSpeed={0}
            glintSize={0.02}
            glints={0}
            haze={0}
            hazeColor={VIOLET}
            intro={!still}
            lightAngle={10}
            lightHeight={32}
            relief={0.52}
            rimGlow={0.04}
            ripples={0}
            scale={6}
            shadowColor="oklch(0.30 0.10 334)"
            shadows={0}
            sharpness={0.25}
            sheen={0.36}
            sheenColor="oklch(0.91 0.065 5)"
            sheenFocus={18}
            sheenStretch={2.5}
            skylight={0.3}
            stretch={2.4}
            swellSpeed={roll && !still ? 0.09 : 0}
            tilt={48}
          />
          <Bloom strength={Number.isFinite(bloom) ? bloom : 0} threshold={0.7} />
          <Grain intensity={0.014} speed={still ? 0 : undefined} />
          <ShaderMonitor anchor="top-left" />
        </ShaderScene>
      </div>
    </main>
  );
}
