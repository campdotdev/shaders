'use client';

import {
  Bloom,
  Grain,
  LinearGradient,
  Ribbon,
  ShaderScene,
  type ShaderSceneProps,
} from '@camp-dev/shaders';

export function Slipstream(props: Omit<ShaderSceneProps, 'children'>) {
  return (
    <ShaderScene {...props}>
      <LinearGradient
        angle={270}
        stops={[
          { color: 'oklch(0.07 0.02 40)', position: 0 },
          { color: 'oklch(0.17 0.05 45)', position: 1 },
        ]}
      />
      <Ribbon
        angle={12}
        colors={['oklch(0.72 0.19 55)', 'oklch(0.84 0.17 88)']}
        curl={0.3}
        depthContrast={0.7}
        hoverPulse={true}
        intro={true}
        mode="glow"
        pressPulse={true}
        speed={1}
        strandCount={64}
        strandWidth={3}
        stripeCount={2}
        stripeDrift={1}
        swing={0.15}
        twist={1.3}
        twistRoll={0.17}
        wavelength={1.6}
        width={0.25}
      />
      <Bloom radius={0.5} strength={1.1} />
      <Grain intensity={0.03} />
    </ShaderScene>
  );
}
