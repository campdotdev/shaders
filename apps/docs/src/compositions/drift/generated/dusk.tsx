'use client';

import {
  Bloom,
  Grain,
  LinearGradient,
  RadialGradient,
  ShaderScene,
  type ShaderSceneProps,
  Swells,
} from '@camp-dev/shaders';

export function Drift(props: Omit<ShaderSceneProps, 'children'>) {
  return (
    <ShaderScene {...props}>
      <LinearGradient
        angle={90}
        stops={[
          { color: 'oklch(0.80 0.13 50)', position: 0.622 },
          { color: 'oklch(0.64 0.15 15)', position: 0.82 },
          { color: 'oklch(0.42 0.14 300)', position: 1 },
        ]}
      />
      <RadialGradient
        center={[0.705, 0.378]}
        radius={0.5}
        stops={[
          { color: 'oklch(0.94 0.10 88)', position: 0 },
          { color: 'oklch(0.84 0.13 62)', position: 0.16 },
          { color: 'oklch(0.66 0.15 18)', position: 0.5 },
          { color: 'oklch(0.42 0.14 300)', position: 1 },
        ]}
        stretch={3.5}
      />
      <Swells
        altitude={1.5}
        angle={130}
        billow={0}
        billowSpeed={0.12}
        color="oklch(0.80 0.12 65)"
        fieldOfView={32}
        gather={0}
        glideSpeed={0.3}
        glintSize={0.02}
        glints={0.6}
        haze={0.05}
        hazeColor="oklch(0.80 0.13 50)"
        intro={true}
        lightAngle={10}
        lightHeight={3}
        parallax={0.6}
        parallaxCenter="cursor"
        relief={0.9}
        rimGlow={0.6}
        ripples={0.6}
        scale={3}
        shadowColor="oklch(0.34 0.09 320)"
        shadows={0.85}
        sharpness={0.9}
        sheen={0.15}
        sheenColor="oklch(0.95 0.07 80)"
        sheenFocus={12}
        sheenStretch={1}
        skylight={0.6}
        swellSpeed={0}
        tilt={4}
      />
      <Bloom strength={0.3} threshold={0.7} />
      <Grain intensity={0.06} />
    </ShaderScene>
  );
}
