'use client';

// Looks for three's per-renderer clock on a live renderer (SHA-370), at the
// private field that resetRendererClock and holdRendererClock write to. The
// page reports `present` or `missing` in `data-node-clock`, and leaves the
// attribute off until the renderer is up. The paired spec is
// visual/renderer-clock.spec.ts.
import { useEffect, useState } from 'react';

import { LinearGradient, ShaderScene, useShaderContext } from '@camp-dev/shaders';

type ClockStatus = 'present' | 'missing';

// The path getNodeFrame follows in the package's
// runtime/clock/reset-clock.ts, then the time both functions write. Keep the
// two in step.
const CLOCK_PATH = ['_nodes', 'nodeFrame', 'time'];

/** One step down the path, or undefined where the path has already ended. */
const readField = (value: unknown, name: string): unknown =>
  typeof value === 'object' && value !== null ? Reflect.get(value, name) : undefined;

function ClockCheck({ onCheck }: { onCheck: (status: ClockStatus) => void }) {
  const shaderContext = useShaderContext();

  // ShaderScene shares its context only after the renderer's init, which is
  // where three creates the clock. Look now, before the scene draws: on its
  // first frame resetRendererClock writes `time`, and would create the very
  // number this looks for if three had renamed only that field.
  useEffect(() => {
    if (!shaderContext) return;
    const time = CLOCK_PATH.reduce<unknown>(readField, shaderContext.renderer.three);

    onCheck(typeof time === 'number' ? 'present' : 'missing');
  }, [shaderContext, onCheck]);

  return null;
}

export default function ProbeScene() {
  const [clockStatus, setClockStatus] = useState<ClockStatus>();

  return (
    <div
      data-node-clock={clockStatus}
      data-renderer-clock-probe=""
      style={{ width: '100vw', height: '100vh' }}
    >
      <ShaderScene>
        <LinearGradient />
        <ClockCheck onCheck={setClockStatus} />
      </ShaderScene>
    </div>
  );
}
