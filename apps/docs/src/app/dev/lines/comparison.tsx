'use client';

import { useState } from 'react';

import { Bloom, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ProbeHeader, Slider } from '../aurora-probe';
import styles from '../aurora-probe.module.css';
import { Preview } from './preview';
import controls from './probe.module.css';
import { defaults, lightingDefaults, type Look, looks } from './settings';

const bloomControls = [
  { key: 'strength', label: 'Bloom strength', max: 0.5 },
  { key: 'threshold', label: 'Threshold', max: 0.5 },
  { key: 'radius', label: 'Radius', max: 1 },
] as const;

export default function Comparison() {
  const [look, setLook] = useState<Look>(() => {
    const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
    const initial = params.get('look');

    return looks.find(([key]) => key === initial)?.[0] ?? 'edge';
  });
  const [paused, setPaused] = useState(false);
  const [settings, setSettings] = useState(lightingDefaults);
  const { intensity, ...bloom } = settings;
  const withEdge = look === 'edge' || look === 'both';
  const withBloom = look === 'bloom' || look === 'both';

  return (
    <div className={styles.probe}>
      <ProbeHeader
        onTogglePlayback={() => setPaused(!paused)}
        onView={setLook}
        paused={paused}
        title="Wave Lines"
        view={look}
        views={looks}
      />
      <div className={controls.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          <Preview
            lit={withEdge}
            paused={paused}
            settings={{ ...defaults, front: 'first', glow: { ...defaults.glow, intensity } }}
            view={look === 'original' ? 'original' : 'wave'}
          />
          {withBloom && <Bloom {...bloom} />}
          <VisualTestPause key={look} />
        </ShaderScene>
      </div>
      <div className={controls.lighting}>
        <fieldset aria-label="Edge Glow" className={controls.effect} disabled={!withEdge}>
          <Slider
            label="Edge intensity"
            max={3}
            min={0}
            onChange={(value) => setSettings({ ...settings, intensity: value })}
            step={0.05}
            value={intensity}
          />
        </fieldset>
        <fieldset aria-label="Bloom" className={controls.effect} disabled={!withBloom}>
          {bloomControls.map(({ key, ...control }) => (
            <Slider
              {...control}
              key={key}
              min={0}
              onChange={(value) => setSettings({ ...settings, [key]: value })}
              step={0.01}
              value={settings[key]}
            />
          ))}
        </fieldset>
        <button
          className={styles.playback}
          onClick={() => setSettings(lightingDefaults)}
          type="button"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
