'use client';

// Compare scene quality on the same frame of Drift.
// Track renderer identity separately from the canvas dimensions
// so a rebuild is visible even on a display where the cap has no effect.
import { useEffect, useRef, useState } from 'react';

import { type ShaderSceneProps, useShaderContext } from '@camp-dev/shaders';

import { CompositionScene } from '@/compositions/composition-scene';
import { drift } from '@/compositions/drift/composition';
import { presetNames, presetProps } from '@/compositions/store';

import styles from './quality.module.css';

type Quality = NonNullable<ShaderSceneProps['quality']>;

const levels = [
  { quality: 'high', label: 'High', cap: 2 },
  { quality: 'balanced', label: 'Balanced', cap: 1.5 },
  { quality: 'eco', label: 'Eco', cap: 1 },
] as const;
const presets = presetNames(drift);

// ---- Observe the current renderer without causing another render

const rendererIds = new WeakMap<object, number>();
let nextId = 0;

function rendererId(renderer: object) {
  const saved = rendererIds.get(renderer);

  if (saved !== undefined) return saved;
  nextId += 1;
  rendererIds.set(renderer, nextId);

  return nextId;
}

function Readout() {
  const context = useShaderContext();
  const label = useRef<HTMLOutputElement>(null);

  useEffect(() => {
    const output = label.current;

    if (!context || !output) return;
    const { renderer, canvasSize } = context;
    const canvas = renderer.three.domElement;
    const id = rendererId(renderer);
    const report = () => {
      output.value = `${canvas.width} × ${canvas.height} px · Drawing ${renderer.three.getPixelRatio()}× · Display ${canvasSize.get()[2]}× · Renderer ${id}`;
    };

    report();

    return canvasSize.on('change', report);
  }, [context]);

  return <output className={styles.readout} ref={label} />;
}

// ---- Keep the stack mounted while changing one input at a time

export default function QualityProbe() {
  const [quality, setQuality] = useState<Quality>('high');
  const [paused, setPaused] = useState(false);
  const [preset, setPreset] = useState('Dusk');

  return (
    <main className={styles.probe}>
      <CompositionScene
        composition={drift}
        paused={paused}
        props={presetProps(drift, {}, preset)}
        quality={quality}
      >
        <Readout />
      </CompositionScene>
      <div className={styles.panel}>
        <div className={styles.row}>
          <strong>Drift</strong>
          <select
            aria-label="Preset"
            disabled={paused}
            onChange={(event) => setPreset(event.target.value)}
            value={preset}
          >
            {presets.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>
        <div aria-label="Render quality" className={styles.levels} role="group">
          {levels.map(({ quality: level, label, cap }) => (
            <button
              aria-pressed={level === quality}
              key={level}
              onClick={() => setQuality(level)}
              type="button"
            >
              {label}
              <span>{cap}×</span>
            </button>
          ))}
        </div>
        <div className={styles.row}>
          <p>{paused ? 'Paused' : 'Pixel ratio cap'}</p>
          <button onClick={() => setPaused(!paused)} type="button">
            {paused ? 'Resume' : 'Pause'}
          </button>
        </div>
      </div>
    </main>
  );
}
