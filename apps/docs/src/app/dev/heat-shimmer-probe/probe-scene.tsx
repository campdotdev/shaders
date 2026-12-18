'use client';

import { HeatShimmer, ShaderScene } from '@camp-dev/shaders';

import anthurium from '@/components/photo/anthurium.webp';
import { PhotoSource, usePhoto } from '@/components/photo/photo-source';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { MotionPolicyPicker } from '../motion-policy-picker';

function query(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

function queryNumber(name: string): number | undefined {
  const raw = query(name);

  return raw === null ? undefined : Number(raw);
}

function isVisualTest(): boolean {
  return query('visualTest') === '1';
}

export default function ProbeScene() {
  const photo = usePhoto(anthurium);

  if (!photo) return null;

  return (
    <div style={{ width: '100vw', height: '100vh', background: '#000' }}>
      <ShaderScene>
        <PhotoSource photo={photo} />
        {query('shimmer') !== 'none' && (
          <HeatShimmer
            band={query('band') === '1'}
            bandFeather={queryNumber('bandFeather')}
            bandHeight={queryNumber('bandHeight')}
            bandPosition={queryNumber('bandPosition')}
            scale={queryNumber('scale')}
            speed={queryNumber('speed')}
            strength={queryNumber('strength')}
          />
        )}
        <VisualTestPause />
      </ShaderScene>
      {isVisualTest() ? null : (
        <div
          style={{
            position: 'fixed',
            top: 16,
            left: 16,
            padding: '8px 12px',
            borderRadius: 6,
            background: 'rgb(0 0 0 / 0.7)',
            color: '#fafafa',
            font: '13px system-ui, sans-serif',
          }}
        >
          <MotionPolicyPicker />
        </div>
      )}
    </div>
  );
}
