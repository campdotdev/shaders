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
          { color: 'oklch(0.245 0.096 26)', position: 0 },
          { color: 'oklch(0.085 0.018 330)', position: 1 },
        ]}
      />
      <RadialGradient
        center={[0.631, 0.378]}
        radius={0.5}
        stops={[
          { color: 'oklch(0.245 0.096 26)', position: 0 },
          { color: 'oklch(0.085 0.018 330)', position: 1 },
        ]}
        stretch={3.5}
      />
      <Swells
        altitude={3.35}
        angle={48}
        billow={0.9}
        billowSpeed={0.09}
        color="oklch(0.64 0.249 29)"
        fieldOfView={32}
        gather={0.93}
        glideSpeed={0.06}
        glintSize={0.02}
        glints={0}
        haze={0.017}
        hazeColor="oklch(0.245 0.096 26)"
        intro={true}
        lightAngle={10}
        lightHeight={1}
        parallax={0.18}
        parallaxCenter="cursor"
        relief={0.27}
        rimGlow={0.55}
        ripples={0}
        scale={10}
        shadowColor="oklch(0.07 0.012 300)"
        shadows={0}
        sharpness={0.55}
        sheen={0.9}
        sheenColor="oklch(0.763 0.205 48)"
        sheenFocus={64}
        sheenStretch={3}
        skylight={0.08}
        swellSpeed={0.19}
        tilt={52}
      />
      <Bloom strength={1} threshold={0.08} />
      <Grain intensity={0.003} />
    </ShaderScene>
  );
}
