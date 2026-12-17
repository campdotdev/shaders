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
          { color: 'oklch(0.97 0.012 90)', position: 0 },
          { color: 'oklch(0.87 0.03 90)', position: 1 },
        ]}
      />
      <Ribbon
        angle={12}
        colors={['oklch(0.36 0.16 262)', 'oklch(0.34 0.17 285)']}
        curl={0.3}
        depthContrast={0.7}
        hoverPulse={true}
        intro={true}
        mode="ink"
        pressPulse={true}
        speed={1}
        strandCount={64}
        strandWidth={3}
        stripeCount={2}
        stripeDrift={1}
        swing={0.15}
        twist={1.3}
        twistRoll={0.2}
        wavelength={1.6}
        width={0.25}
      />
      <Bloom radius={0.5} strength={0} />
      <Grain intensity={0.05} />
    </ShaderScene>
  );
}
