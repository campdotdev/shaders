'use client';

import { ShaderScene, Swells } from '@camp-dev/shaders';

import { VisualTestPause } from '@/lib/visualTestHooks';

const PROBE_DEFAULTS = {
  angle: 30,
  fieldOfView: 50,
  relief: 0.8,
  ripples: 0.5,
  scale: 4,
  sharpness: 1,
  swellSpeed: 0,
};

function hazeColor(): string {
  const raw = new URLSearchParams(window.location.search).get('hazeColor');

  return raw === 'white' ? 'oklch(1 0 0)' : 'oklch(0 0 0)';
}

function background(): string {
  const raw = new URLSearchParams(window.location.search).get('background');

  return raw === 'white' ? '#fff' : '#000';
}

function parallaxCenter(): 'cursor' | [number, number] | undefined {
  const raw = new URLSearchParams(window.location.search).get('parallaxCenter');

  if (raw === null) return undefined;
  if (raw === 'cursor') return 'cursor';

  const [x, y] = raw.split(',').map(Number);

  return x === undefined || y === undefined ? undefined : [x, y];
}

function queryNumber(name: string): number | undefined {
  const raw = new URLSearchParams(window.location.search).get(name);

  return raw === null ? undefined : Number(raw);
}

function queryFlag(name: string): boolean {
  return new URLSearchParams(window.location.search).get(name) === '1';
}

export default function ProbeScene() {
  return (
    <div style={{ width: '100vw', height: '100vh', background: background() }}>
      <ShaderScene>
        <Swells
          altitude={queryNumber('altitude')}
          angle={queryNumber('angle') ?? PROBE_DEFAULTS.angle}
          bend={queryNumber('bend')}
          billow={queryNumber('billow')}
          billowSpeed={queryNumber('billowSpeed')}
          color="oklch(0.95 0 0)"
          fieldOfView={queryNumber('fieldOfView') ?? PROBE_DEFAULTS.fieldOfView}
          gather={queryNumber('gather')}
          glideSpeed={queryNumber('glideSpeed')}
          glintSize={queryNumber('glintSize')}
          glints={queryNumber('glints') ?? 0}
          haze={queryNumber('haze') ?? 0}
          hazeColor={hazeColor()}
          intro={queryFlag('intro')}
          lightAngle={queryNumber('lightAngle')}
          lightHeight={queryNumber('lightHeight')}
          parallax={queryNumber('parallax')}
          parallaxCenter={parallaxCenter()}
          relief={queryNumber('relief') ?? PROBE_DEFAULTS.relief}
          rimGlow={queryNumber('rimGlow') ?? 0}
          ripples={queryNumber('ripples') ?? PROBE_DEFAULTS.ripples}
          scale={queryNumber('scale') ?? PROBE_DEFAULTS.scale}
          shadowColor="oklch(0.15 0 0)"
          shadows={queryNumber('shadows') ?? 0}
          sharpness={queryNumber('sharpness') ?? PROBE_DEFAULTS.sharpness}
          sheen={queryNumber('sheen') ?? 0}
          sheenColor="oklch(1 0 0)"
          sheenFocus={queryNumber('sheenFocus')}
          sheenStretch={queryNumber('sheenStretch')}
          skylight={queryNumber('skylight') ?? 0}
          stretch={queryNumber('stretch')}
          swellSpeed={queryNumber('swellSpeed') ?? PROBE_DEFAULTS.swellSpeed}
          tilt={queryNumber('tilt')}
        />
        <VisualTestPause />
      </ShaderScene>
    </div>
  );
}
