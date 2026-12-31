'use client';

import { useState } from 'react';

import { ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ProbeHeader, Slider } from '../aurora-probe';
import styles from '../aurora-probe.module.css';
import { CopySource } from '../copy-source';
import { Fill } from '../pattern-sources';
import layout from './copy.module.css';
import { highlights, presets, printStone, type Settings, tidalStone } from './scene';

const views = [
  ['default', 'Original'],
  ['amber', 'Amber'],
] as const;

const swatches = Object.entries(highlights);

export default function CopyPreview() {
  const [preset, setPreset] = useState<keyof typeof presets>('default');
  const [settings, setSettings] = useState<Settings>(presets.default);
  const [paused, setPaused] = useState(false);
  const surface = tidalStone(settings);
  const source = printStone(surface);

  return (
    <div className={styles.probe}>
      <ProbeHeader
        onTogglePlayback={() => setPaused(!paused)}
        onView={(name) => {
          setPreset(name);
          setSettings(presets[name]);
        }}
        paused={paused}
        title="Tidal Stone"
        view={preset}
        views={views}
      />
      <div className={styles.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          <Fill color={paused ? tidalStone(settings, 0) : surface} />
          <VisualTestPause key={source} />
        </ShaderScene>
      </div>
      <div className={layout.controls}>
        <Slider
          label="Wave frequency"
          max={3}
          min={0.1}
          onChange={(frequency) => setSettings({ ...settings, frequency })}
          step={0.05}
          value={settings.frequency}
        />
        <Slider
          label="Seam opening"
          max={0.06}
          min={0.001}
          onChange={(opening) => setSettings({ ...settings, opening })}
          step={0.001}
          value={settings.opening}
        />
        <div aria-label="Highlight" className={layout.colors} role="group">
          Highlight
          <div>
            {swatches.map(([name, colors]) => (
              <button
                aria-label={name}
                aria-pressed={settings.colors === colors}
                key={name}
                onClick={() => setSettings({ ...settings, colors })}
                style={{ backgroundColor: colors.at(-1) }}
                title={name}
                type="button"
              />
            ))}
          </div>
        </div>
        <button
          className={styles.playback}
          onClick={() => setSettings(presets[preset])}
          type="button"
        >
          Reset
        </button>
      </div>
      <CopySource source={source} />
    </div>
  );
}
