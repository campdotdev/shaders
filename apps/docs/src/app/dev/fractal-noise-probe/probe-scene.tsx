'use client';

import { VisualTestPause } from '@/lib/visualTestHooks';

import { INITIAL } from '../../components/fractal-noise/params';
import FractalNoiseScene from '../../components/fractal-noise/scene';

function queryNumber(name: string, fallback: number): number {
  const raw = new URLSearchParams(window.location.search).get(name);

  return raw === null ? fallback : Number(raw);
}

export default function ProbeScene() {
  const params = {
    ...INITIAL,
    angle: queryNumber('angle', 30),
    stretch: queryNumber('stretch', 4),
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 10 }}>
      <FractalNoiseScene params={params}>
        <VisualTestPause />
      </FractalNoiseScene>
    </div>
  );
}
