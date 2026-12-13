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
          { color: 'oklch(0.30 0.13 310)', position: 0.622 },
          { color: 'oklch(0.14 0.05 285)', position: 1 },
        ]}
      />
      <RadialGradient
        center={[0.631, 0.378]}
        radius={0.5}
        stops={[
          { color: 'oklch(0.70 0.17 345)', position: 0 },
          { color: 'oklch(0.48 0.19 325)', position: 0.2 },
          { color: 'oklch(0.30 0.13 310)', position: 0.55 },
          { color: 'oklch(0.14 0.05 285)', position: 1 },
        ]}
        stretch={3.5}
      />
      <Swells
        altitude={3.2}
        angle={42}
        bend={0.7}
        billow={0.8}
        billowSpeed={0.12}
        color="oklch(0.68 0.155 350)"
        fieldOfView={32}
        gather={0.65}
        glideSpeed={0}
        glintSize={0.02}
        glints={0}
        haze={0}
        hazeColor="oklch(0.30 0.13 310)"
        intro={true}
        lightAngle={10}
        lightHeight={32}
        parallax={0.08}
        parallaxCenter="cursor"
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
        swellSpeed={0}
        tilt={48}
      />
      <Bloom strength={0} threshold={0.7} />
      <Grain intensity={0.014} />
    </ShaderScene>
  );
}
