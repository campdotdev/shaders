'use client';

// The renderer-clock spec checks the private clock that resetRendererClock
// and holdRendererClock use. The first content frame can create a missing
// time field, hiding a change to three's clock.
import { useState } from 'react';

import { LinearGradient, ShaderScene, useShaderContext } from '@camp-dev/shaders';

function readField(value: unknown, name: string): unknown {
  return typeof value === 'object' && value !== null ? Reflect.get(value, name) : undefined;
}

function ClockReading() {
  const context = useShaderContext();

  // A paused scene skips the first-frame reset, but three still advances
  // its own clock. Adding a delta to a missing time field creates NaN.
  const [status] = useState(() => {
    if (!context) return undefined;
    const nodes = readField(context.renderer.three, '_nodes');
    const frame = readField(nodes, 'nodeFrame');

    return Number.isFinite(readField(frame, 'time')) ? 'present' : 'missing';
  });

  return <span data-renderer-clock={status} hidden />;
}

export default function ProbeScene() {
  return (
    <ShaderScene paused style={{ width: '100vw', height: '100vh' }}>
      <ClockReading />
      <LinearGradient />
    </ShaderScene>
  );
}
