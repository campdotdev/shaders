'use client';

import { useState } from 'react';

import {
  FlutedGlass,
  MeshGradient,
  ShaderMonitor,
  ShaderScene,
  useStaticSceneHint,
} from '@camp-dev/shaders';

const WIDTH = 485;
const HEIGHT = 308;

interface Settings {
  pixelRatio: number;
  glass: boolean;
}

const readSettings = (): Settings => {
  const search = new URLSearchParams(window.location.search);

  return {
    pixelRatio: search.get('dpr') === '2' ? 2 : 1,
    glass: search.get('glass') !== 'none',
  };
};

function KeepDrawing() {
  useStaticSceneHint(false);

  return null;
}

export default function BenchmarkScene() {
  const [{ pixelRatio, glass }] = useState(readSettings);
  const href = (changes: Partial<Settings>) => {
    const next = { pixelRatio, glass, ...changes };

    return `?dpr=${next.pixelRatio}${next.glass ? '' : '&glass=none'}`;
  };

  return (
    <div style={{ padding: 24, background: '#000', color: '#fff', minHeight: '100vh' }}>
      <p style={{ margin: '0 0 16px', font: '13px ui-monospace, monospace' }}>
        MeshGradient {glass ? 'under FlutedGlass' : 'alone'} at {WIDTH} × {HEIGHT} CSS px, pixel
        ratio capped at {pixelRatio}x. <a href={href({ pixelRatio: 1 })}>1x</a> ·{' '}
        <a href={href({ pixelRatio: 2 })}>2x</a> · <a href={href({ glass: true })}>glass</a> ·{' '}
        <a href={href({ glass: false })}>no glass</a>
      </p>
      <div style={{ position: 'relative', width: WIDTH, height: HEIGHT }}>
        <ShaderScene maxDPR={pixelRatio}>
          <MeshGradient />
          {glass && <FlutedGlass />}
          <KeepDrawing />
          <ShaderMonitor anchor="top-left" />
        </ShaderScene>
      </div>
    </div>
  );
}
