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
          { color: 'oklch(0.88 0.04 235)', position: 0.622 },
          { color: 'oklch(0.66 0.11 250)', position: 1 },
        ]}
      />
      <RadialGradient
        center={[0.705, 0]}
        radius={0.28}
        stops={[
          { color: 'oklch(0.87 0.05 238)', position: 0 },
          { color: 'oklch(0.78 0.085 244)', position: 0.45 },
          { color: 'oklch(0.71 0.10 248)', position: 1 },
        ]}
        stretch={3.5}
      />
      <Swells
        altitude={1.5}
        angle={130}
        billow={0}
        billowSpeed={0.12}
        color="oklch(0.96 0.035 88)"
        fieldOfView={32}
        gather={0}
        glideSpeed={0.3}
        glintSize={0.02}
        glints={0.8}
        haze={0.05}
        hazeColor="oklch(0.71 0.10 248)"
        intro={true}
        lightAngle={10}
        lightHeight={45}
        parallax={0.6}
        parallaxCenter="cursor"
        relief={0.9}
        rimGlow={0.2}
        ripples={0.6}
        scale={3}
        shadowColor="oklch(0.64 0.05 262)"
        shadows={0.7}
        sharpness={0.9}
        sheen={0.1}
        sheenColor="oklch(0.99 0.01 95)"
        sheenFocus={12}
        sheenStretch={1}
        skylight={0.6}
        swellSpeed={0}
        tilt={4}
      />
      <Bloom strength={0.3} threshold={1.2} />
      <Grain intensity={0.06} />
    </ShaderScene>
  );
}
