'use client';

import { useState } from 'react';

import {
  Bloom,
  HeatShimmer,
  LinearGradient,
  ShaderMonitor,
  ShaderScene,
  Swells,
  useStaticSceneHint,
} from '@camp-dev/shaders';

const WIDTH = 1636;
const HEIGHT = 696;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

const SWELLS_HORIZON = 0.5 - Math.tan(radians(12)) / (2 * Math.tan(radians(32 / 2)));

interface Settings {
  pixelRatio: number;
  still: boolean;
  baseline: boolean;
  shimmer: boolean;
  bloom: boolean;
  fullscreen: boolean;
  overrides: Record<string, number>;
}

const PAGE_PARAMS = new Set(['dpr', 'still', 'baseline', 'shimmer', 'bloom', 'fullscreen']);

const readSettings = (): Settings => {
  const search = new URLSearchParams(window.location.search);

  return {
    pixelRatio: search.get('dpr') === '2' ? 2 : 1,
    still: search.has('still'),
    baseline: search.has('baseline'),
    shimmer: search.has('shimmer'),
    bloom: search.has('bloom'),
    fullscreen: search.has('fullscreen'),
    overrides: Object.fromEntries(
      [...search]
        .filter(
          ([name, raw]) => !PAGE_PARAMS.has(name) && raw !== '' && Number.isFinite(Number(raw)),
        )
        .map(([name, raw]): [string, number] => [name, Number(raw)]),
    ),
  };
};

function KeepDrawing() {
  useStaticSceneHint(false);

  return null;
}

const query = (dpr: number) => `?dpr=${dpr}`;

export default function BenchmarkScene() {
  const [{ pixelRatio, still, baseline, shimmer, bloom, fullscreen, overrides }] =
    useState(readSettings);
  const frame = fullscreen
    ? ({ position: 'fixed', inset: 0 } as const)
    : ({ position: 'relative', width: WIDTH, height: HEIGHT } as const);

  return (
    <div style={{ padding: 24, background: '#000', color: '#fff', minHeight: '100vh' }}>
      <p style={{ margin: '0 0 16px', font: '13px ui-monospace, monospace' }}>
        {baseline ? 'LinearGradient baseline' : 'Swells over a LinearGradient'}
        {still ? ' (swellSpeed 0)' : ''}
        {shimmer ? ' under a HeatShimmer band on the horizon' : ''}
        {bloom ? ' under Bloom' : ''} at {WIDTH} × {HEIGHT} CSS px, pixel ratio capped at{' '}
        {pixelRatio}x. <a href={query(1)}>1x</a> · <a href={query(2)}>2x</a> ·{' '}
        <a href={`${query(pixelRatio)}&still`}>still</a> ·{' '}
        <a href={`${query(pixelRatio)}&baseline`}>baseline</a> ·{' '}
        <a href={`${query(pixelRatio)}&shimmer`}>shimmer</a> ·{' '}
        <a href={`${query(pixelRatio)}&bloom`}>bloom</a>
      </p>
      <div style={frame}>
        <ShaderScene maxDPR={pixelRatio}>
          <LinearGradient />
          {baseline ? null : <Swells swellSpeed={still ? 0 : undefined} {...overrides} />}
          {shimmer ? <HeatShimmer band bandPosition={SWELLS_HORIZON} /> : null}
          {bloom ? <Bloom /> : null}
          <KeepDrawing />
          <ShaderMonitor anchor="top-left" />
        </ShaderScene>
      </div>
    </div>
  );
}
