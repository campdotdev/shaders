'use client';

import { useState } from 'react';

import {
  Bloom,
  DotField,
  Ribbon,
  ShaderMonitor,
  ShaderScene,
  Swells,
  useBasePassUv,
} from '@camp-dev/shaders';
import { vec2 } from 'three/tsl';

import neonMotel from '@/components/photo/neon-motel.webp';
import { PhotoSource, usePhoto } from '@/components/photo/photo-source';
import { VisualTestPause } from '@/lib/visualTestHooks';

function query(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

function queryNumber(name: string, fallback: number): number {
  const raw = query(name);

  return raw === null ? fallback : Number(raw);
}

function isVisualTest(): boolean {
  return query('visualTest') === '1';
}

interface SliderProps {
  label: string;
  max: number;
  value: number;
  onChange: (value: number) => void;
}

function Slider({ label, max, value, onChange }: SliderProps) {
  return (
    <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      <span style={{ width: 80 }}>{label}</span>
      <input
        max={max}
        min={0}
        onChange={(event) => onChange(Number(event.target.value))}
        step={0.01}
        type="range"
        value={value}
      />
      {value.toFixed(2)}
    </label>
  );
}

function ShiftRibbon({ offset }: { offset: number }) {
  useBasePassUv((coordinate) => coordinate.add(vec2(0, offset)), [offset]);

  return null;
}

export default function ProbeScene() {
  const [threshold, setThreshold] = useState(() => queryNumber('threshold', 0.3));
  const [radius, setRadius] = useState(() => queryNumber('radius', 0.5));
  const [strength, setStrength] = useState(() => queryNumber('strength', 0.7));
  const photo = usePhoto(neonMotel);
  const source = query('source');
  const visualTest = isVisualTest();

  if (!photo) return null;

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        background: source === 'dots' ? '#6b7280' : '#000',
      }}
    >
      <ShaderScene>
        {source === 'ribbon' && (
          <>
            <Ribbon intro={false} />
            <ShiftRibbon offset={queryNumber('offsetY', 0)} />
          </>
        )}
        {source === 'line' ? (
          <Ribbon
            angle={1.5}
            colors={['#7090ff', '#7090ff']}
            depthContrast={0}
            intro={false}
            speed={0}
            strandCount={1}
            strandWidth={3}
            stripeDrift={0}
            swing={0}
            twist={0}
            twistRoll={0}
            width={0}
          />
        ) : null}
        {source === 'swells' ? <Swells /> : null}
        {source === 'dots' ? <DotField /> : null}
        {source === null ? <PhotoSource photo={photo} /> : null}
        {query('bloom') !== 'none' && (
          <Bloom radius={radius} strength={strength} threshold={threshold} />
        )}
        {visualTest ? null : <ShaderMonitor anchor="bottom-right" />}
        <VisualTestPause />
      </ShaderScene>
      <div
        hidden={visualTest}
        style={{
          position: 'fixed',
          top: 72,
          left: 16,
          display: 'grid',
          gap: 6,
          padding: '8px 12px',
          borderRadius: 6,
          background: 'rgb(0 0 0 / 0.7)',
          color: '#fafafa',
          font: '13px ui-monospace, monospace',
        }}
      >
        <Slider label="threshold" max={2} onChange={setThreshold} value={threshold} />
        <Slider label="radius" max={1} onChange={setRadius} value={radius} />
        <Slider label="strength" max={3} onChange={setStrength} value={strength} />
      </div>
    </div>
  );
}
