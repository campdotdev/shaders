'use client';

import { DotField, LinearGradient, ShaderScene } from '@camp-dev/shaders';

import { VisualTestPause } from '@/lib/visualTestHooks';

const BACKGROUND_STOPS = [{ color: 'oklch(0.65 0.2 30)' }, { color: 'oklch(0.8 0.16 90)' }];

export default function ProbeScene() {
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#000' }}>
      <ShaderScene>
        <LinearGradient angle={90} speed={0} stops={BACKGROUND_STOPS} />
        <DotField color="#FFFFFF" dotSize={4} />
        <VisualTestPause />
      </ShaderScene>
    </div>
  );
}
