'use client';

// One scene for the Ribbon's hover pulses (SHA-335): a Ribbon that holds
// still, so the only thing that changes the image is a pulse. Its `speed`,
// `twistRoll`, and `stripeDrift` are all 0, and it lies level, so a sweep
// along the middle of the canvas runs along the ribbon. The paired spec is
// visual/ribbon-pulse.spec.ts.
import { useState } from 'react';

import { Ribbon, ShaderMonitor, ShaderScene } from '@camp-dev/shaders';

import { MotionPolicyPicker } from '../motion-policy-picker';

export default function ProbeScene() {
  const [hoverPulse, setHoverPulse] = useState(true);

  return (
    <div style={{ padding: 24, minHeight: '100vh', background: '#09090b', color: '#fafafa' }}>
      <h1>Ribbon pulse probe</h1>
      <p>
        Sweep the pointer across the ribbon. Light starts on the strands under the path the pointer
        took and runs both ways along them, then fades. A longer sweep lights a longer run. With
        Hover pulse off, or under the paused motion policy, the ribbon never changes.
      </p>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginBlock: 16 }}>
        <label>
          <input
            checked={hoverPulse}
            onChange={(event) => setHoverPulse(event.target.checked)}
            type="checkbox"
          />{' '}
          Hover pulse
        </label>
        <MotionPolicyPicker />
      </div>
      <div
        data-pulse-probe
        style={{ position: 'relative', width: '100%', maxWidth: 1100, aspectRatio: '1636 / 696' }}
      >
        <ShaderScene maxDPR={2}>
          <Ribbon angle={0} hoverPulse={hoverPulse} speed={0} stripeDrift={0} twistRoll={0} />
          <ShaderMonitor anchor="top-left" />
        </ShaderScene>
      </div>
    </div>
  );
}
