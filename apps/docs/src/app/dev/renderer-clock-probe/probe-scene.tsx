'use client';

// Looks for three's per-renderer clock on a live renderer (SHA-370), at the
// private field that resetRendererClock and holdRendererClock write to. The
// page reports `present` or `missing` in `data-node-clock`, and leaves the
// attribute off until the renderer is up. The paired spec is
// visual/renderer-clock.spec.ts.
import { useState } from 'react';

import { LinearGradient, ShaderScene, useShaderContext } from '@camp-dev/shaders';

// The path getNodeFrame follows in the package's
// runtime/clock/reset-clock.ts, then the time both functions write. Keep the
// two in step.
const CLOCK_PATH = ['_nodes', 'nodeFrame', 'time'];

/** One step down the path, or undefined where the path has already ended. */
const readField = (value: unknown, name: string): unknown =>
  typeof value === 'object' && value !== null ? Reflect.get(value, name) : undefined;

function ClockCheck() {
  const shaderContext = useShaderContext();

  // ShaderScene mounts its children after three initializes the renderer.
  // Keep that first reading. Once the gradient draws, resetRendererClock
  // can create a numeric `time` even if three renamed the field.
  const [clockStatus] = useState(() => {
    if (!shaderContext) return undefined;
    const time = CLOCK_PATH.reduce<unknown>(readField, shaderContext.renderer.three);

    return typeof time === 'number' ? 'present' : 'missing';
  });

  return <span data-node-clock={clockStatus} data-renderer-clock-probe="" hidden />;
}

export default function ProbeScene() {
  return (
    <ShaderScene style={{ width: '100vw', height: '100vh' }}>
      <LinearGradient />
      <ClockCheck />
    </ShaderScene>
  );
}
