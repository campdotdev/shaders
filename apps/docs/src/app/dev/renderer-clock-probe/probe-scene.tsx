'use client';

// The renderer-clock spec checks the private clock that resetRendererClock
// and holdRendererClock use. A missing field leaves both functions silent.
import { useState } from 'react';

import { LinearGradient, ShaderScene, useShaderContext } from '@camp-dev/shaders';

function readField(value: unknown, name: string): unknown {
  return typeof value === 'object' && value !== null ? Reflect.get(value, name) : undefined;
}

function ClockReading() {
  const context = useShaderContext();

  // ShaderScene mounts its children after initialization. Keep this first
  // reading because the first content frame can create the time field.
  const [status] = useState(() => {
    if (!context) return undefined;
    const nodes = readField(context.renderer.three, '_nodes');
    const frame = readField(nodes, 'nodeFrame');

    return typeof readField(frame, 'time') === 'number' ? 'present' : 'missing';
  });

  return <span data-renderer-clock={status} hidden />;
}

export default function ProbeScene() {
  return (
    <ShaderScene style={{ width: '100vw', height: '100vh' }}>
      <ClockReading />
      <LinearGradient />
    </ShaderScene>
  );
}
