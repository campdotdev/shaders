'use client';

import { useState } from 'react';

import { ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ProbeHeader, Slider, TuningPanel } from '../aurora-probe';
import styles from '../aurora-probe.module.css';
import { outputs, type StoneOutput, type StonePattern, stonePatterns } from './pattern-inputs';
import { PrimitiveStack } from './primitive-stack';
import controls from './probe.module.css';
import { PublicStack } from './public-stack';
import { tidalDefaults, waveSpeed, waveWidth } from './settings';

const views = [
  ['together', 'Together'],
  ['stone', 'Stone'],
  ['wave', 'Wave'],
] as const;

type View = (typeof views)[number][0];

const tuningControls = [
  { key: 'opening', label: 'Seam opening', min: 0.001, max: 0.06, step: 0.001 },
  { key: 'amplitude', label: 'Wave amplitude', min: 0, max: 1, step: 0.05 },
  { key: 'scale', label: 'Stone scale', min: 0.25, max: 3, step: 0.05 },
] as const;

const dotControls = [
  { key: 'spacing', label: 'Dot spacing (px)', min: 4, max: 14, step: 1 },
  { key: 'minDiameter', label: 'Smallest dot (px)', min: 0.2, max: 2, step: 0.1 },
] as const;

const patternControls = {
  ridges: { key: 'waviness', label: 'Ridge waviness', min: 0, max: 1, step: 0.05 },
  noise: { key: 'detail', label: 'Noise detail', min: 0, max: 1, step: 0.01 },
} as const;

interface ChoicesProps<Key extends string> {
  label: string;
  options: ReadonlyArray<readonly [Key, string]>;
  value: Key;
  onChange: (value: Key) => void;
}

function Choices<Key extends string>({ label, options, value, onChange }: ChoicesProps<Key>) {
  return (
    <div aria-label={label} className={controls.choices} role="group">
      {options.map(([key, name]) => (
        <button aria-pressed={key === value} key={key} onClick={() => onChange(key)} type="button">
          {name}
        </button>
      ))}
    </div>
  );
}

export default function ProbeScene() {
  const params = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search);
  const isPublic = params?.get('version') === 'public';
  const [view, setView] = useState<View>(
    () => views.find(([key]) => key === params?.get('view'))?.[0] ?? 'together',
  );
  const [pattern, setPattern] = useState<StonePattern>(
    () => stonePatterns.find(([key]) => key === params?.get('pattern'))?.[0] ?? 'ridges',
  );
  const [output, setOutput] = useState<StoneOutput>(() =>
    params?.get('output') === 'dots' ? 'dots' : 'fill',
  );
  const [tuning, setTuning] = useState(tidalDefaults);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(waveSpeed);
  const [width, setWidth] = useState(waveWidth);

  const props = { speed: paused ? 0 : speed, view, width };

  return (
    <div className={styles.probe}>
      <ProbeHeader
        onTogglePlayback={() => setPaused(!paused)}
        onView={setView}
        paused={paused}
        title="Tidal Stone"
        view={view}
        views={views}
      />
      <div className={styles.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          {isPublic ? (
            <PublicStack {...props} />
          ) : (
            <PrimitiveStack {...props} output={output} pattern={pattern} tuning={tuning} />
          )}
          <VisualTestPause />
        </ShaderScene>
      </div>
      <div className={controls.row}>
        {!isPublic && (
          <div className={controls.selectors}>
            <Choices
              label="Stone pattern"
              onChange={setPattern}
              options={stonePatterns}
              value={pattern}
            />
            <Choices label="Output" onChange={setOutput} options={outputs} value={output} />
          </div>
        )}
        <fieldset aria-label="Wave controls" className={controls.wave} disabled={view === 'stone'}>
          <Slider
            label="Wave speed"
            max={5}
            min={0.1}
            onChange={setSpeed}
            step={0.1}
            value={speed}
          />
          <Slider
            label="Wave width (px)"
            max={220}
            min={40}
            onChange={setWidth}
            step={1}
            value={width}
          />
        </fieldset>
      </div>
      {!isPublic && (
        <TuningPanel
          controls={[
            ...tuningControls,
            patternControls[pattern],
            ...(output === 'dots' ? dotControls : []),
          ]}
          initial={tidalDefaults}
          onChange={setTuning}
          value={tuning}
        />
      )}
    </div>
  );
}
