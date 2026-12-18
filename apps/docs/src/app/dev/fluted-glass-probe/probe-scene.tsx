'use client';

import { type CrossSectionName, FlutedGlass, LinearGradient, ShaderScene } from '@camp-dev/shaders';

import { VisualTestPause } from '@/lib/visualTestHooks';

const STRIPE_STOPS = [
  { color: 'oklch(0.2 0 0)', position: 0 },
  { color: 'oklch(0.2 0 0)', position: 0.5 },
  { color: 'oklch(0.95 0 0)', position: 0.502 },
  { color: 'oklch(0.95 0 0)', position: 1 },
];

function query(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

function queryNumber(name: string): number | undefined {
  const raw = query(name);

  return raw === null ? undefined : Number(raw);
}

function isCrossSectionName(value: string): value is CrossSectionName {
  return value === 'prism' || value === 'round' || value === 'flat';
}

function queryCrossSection(): CrossSectionName | number | undefined {
  const raw = query('crossSection');

  if (raw === null) return undefined;

  return isCrossSectionName(raw) ? raw : Number(raw);
}

export default function ProbeScene() {
  return (
    <div style={{ width: '100vw', height: '100vh', background: '#000' }}>
      <ShaderScene>
        {query('source') !== 'none' && (
          <LinearGradient angle={45} repeat={16} speed={0} stops={STRIPE_STOPS} />
        )}
        {query('glass') !== 'none' && (
          <FlutedGlass
            angle={queryNumber('angle')}
            crossSection={queryCrossSection()}
            dispersion={queryNumber('dispersion')}
            fluteWidth={queryNumber('fluteWidth')}
            highlight={queryNumber('highlight')}
            lightAngle={queryNumber('lightAngle')}
            refraction={queryNumber('refraction')}
            shadow={queryNumber('shadow')}
          />
        )}
        <VisualTestPause />
      </ShaderScene>
    </div>
  );
}
