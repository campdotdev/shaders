'use client';

import { useEffect, useState } from 'react';

import { Aurora, ShaderMonitor, ShaderScene, useShaderContext } from '@camp-dev/shaders';
import { Vector2 } from 'three/webgpu';

const HERO_WIDTH = 1636;
const HERO_HEIGHT = 696;

const readPixelRatio = () =>
  new URLSearchParams(window.location.search).get('dpr') === '2' ? 2 : 1;

interface CompiledAurora {
  backend: string;
  drawingBuffer: { width: number; height: number };
  fragmentShader: string | null;
}

function AuroraShaderReader({ onCompiled }: { onCompiled: (compiled: CompiledAurora) => void }) {
  const shaderContext = useShaderContext();

  useEffect(() => {
    if (!shaderContext) return;

    const { renderer, scene, camera } = shaderContext;
    const auroraMesh = scene.children[0];

    if (!auroraMesh) return;

    let cancelled = false;
    const three = renderer.three;

    const wasTransparent = three.transparent;

    three.transparent = false;
    let shaderRead: ReturnType<typeof three.debug.getShaderAsync>;

    try {
      shaderRead = three.debug.getShaderAsync(scene, camera, auroraMesh);
    } finally {
      three.transparent = wasTransparent;
    }

    void shaderRead
      .then(
        ({ fragmentShader }) => fragmentShader,
        (error: unknown) => {
          console.error('[aurora-benchmark] getShaderAsync failed:', error);

          return null;
        },
      )
      .then((fragmentShader) => {
        if (cancelled) return;

        const drawingBuffer = three.getDrawingBufferSize(new Vector2());

        onCompiled({
          backend: renderer.backend,
          drawingBuffer: { width: drawingBuffer.width, height: drawingBuffer.height },
          fragmentShader,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [shaderContext, onCompiled]);

  return null;
}

export default function BenchmarkScene() {
  const [pixelRatio] = useState(readPixelRatio);
  const [compiled, setCompiled] = useState<CompiledAurora | null>(null);

  return (
    <div style={{ padding: 24, background: '#000', color: '#fff', minHeight: '100vh' }}>
      <p style={{ margin: '0 0 16px', font: '13px ui-monospace, monospace' }}>
        Aurora at {HERO_WIDTH} × {HERO_HEIGHT} CSS px, pixel ratio capped at {pixelRatio}x.{' '}
        <a href="?dpr=1">1x</a> · <a href="?dpr=2">2x</a>
        {compiled &&
          ` · ${compiled.backend}, drawing buffer ${compiled.drawingBuffer.width} × ${compiled.drawingBuffer.height}`}
      </p>
      <div style={{ position: 'relative', width: HERO_WIDTH, height: HERO_HEIGHT }}>
        <ShaderScene maxDPR={pixelRatio}>
          <Aurora />
          <AuroraShaderReader onCompiled={setCompiled} />
          <ShaderMonitor anchor="top-left" />
        </ShaderScene>
      </div>
      <details open style={{ marginTop: 16 }}>
        <summary style={{ font: '13px ui-monospace, monospace' }}>
          Aurora&apos;s compiled fragment shader
        </summary>
        <pre style={{ font: '11px/1.4 ui-monospace, monospace', whiteSpace: 'pre-wrap' }}>
          {compiled
            ? (compiled.fragmentShader ?? 'The shader read failed. The console has the error.')
            : 'Compiling…'}
        </pre>
      </details>
    </div>
  );
}
