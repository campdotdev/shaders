'use client';

import { useState } from 'react';

import { LinearGradient, ShaderScene } from '@camp-dev/shaders';

import { paletteOklch } from '@/lib/palette';
import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ProbeHeader, Slider, TuningPanel } from '../aurora-probe';
import styles from '../aurora-probe.module.css';
import { Preview } from './preview';
import controls from './probe.module.css';
import { defaults, noiseControls, noiseDefaults, type Settings, type View } from './settings';

const views = [
  ['wave', 'Wave'],
  ['noise', 'Noise'],
  ['voronoi', 'Voronoi'],
] as const;

const order = [
  ['first', 'Cyan in front'],
  ['last', 'Plum in front'],
] as const;

const background = [{ color: paletteOklch.violet[7] }, { color: paletteOklch.magenta[4] }];

interface BandControlsProps {
  settings: Settings;
  update: (changes: Partial<Settings>) => void;
}

function BandControls({ settings, update }: BandControlsProps) {
  return (
    <>
      <div aria-label="Band order" className={controls.order} role="group">
        {order.map(([key, label]) => (
          <button
            aria-pressed={settings.front === key}
            key={key}
            onClick={() => update({ front: key })}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
      <Slider
        label="Frequency"
        max={4}
        min={0.1}
        onChange={(frequency) => update({ frequency })}
        step={0.1}
        value={settings.frequency}
      />
      <Slider
        label="Stagger"
        max={1.5}
        min={0}
        onChange={(stagger) => update({ stagger })}
        step={0.01}
        value={settings.stagger}
      />
      <Slider
        label="Cyan width (%)"
        max={20}
        min={0.5}
        onChange={(cyanWidth) => update({ cyanWidth })}
        step={0.5}
        value={settings.cyanWidth}
      />
    </>
  );
}

const cellControls = [
  { key: 'scale', label: 'Cell scale', min: 1, max: 12, step: 0.1 },
  { key: 'irregularity', label: 'Irregularity', min: 0, max: 1, step: 0.01 },
  { key: 'drift', label: 'Drift', min: 0, max: 1, step: 0.01 },
] as const;

interface CellControlsProps {
  cells: Settings['cells'];
  onChange: (value: Settings['cells']) => void;
}

function CellControls({ cells, onChange }: CellControlsProps) {
  return (
    <>
      <div aria-label="Cell style" className={controls.order} role="group">
        <button
          aria-pressed={cells.filled}
          onClick={() => onChange({ ...cells, filled: true })}
          type="button"
        >
          Filled
        </button>
        <button
          aria-pressed={!cells.filled}
          onClick={() => onChange({ ...cells, filled: false })}
          type="button"
        >
          Outlines
        </button>
      </div>
      {cellControls.map(({ key, ...control }) => (
        <Slider
          {...control}
          key={key}
          onChange={(value) => onChange({ ...cells, [key]: value })}
          value={cells[key]}
        />
      ))}
    </>
  );
}

export default function ProbeScene() {
  const [params] = useState(
    () => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search),
  );
  const [view, setView] = useState<View>(() => {
    if (params.get('view') === 'voronoi') return 'voronoi';

    return params.get('path') === 'noise' ? 'noise' : 'wave';
  });
  const [paused, setPaused] = useState(false);
  const [lit, setLit] = useState(
    () => params.get('glow') === '1' || (view === 'voronoi' && !params.has('glow')),
  );
  const [settings, setSettings] = useState<Settings>(() => ({
    ...defaults,
    front: params.get('front') === 'last' ? 'last' : 'first',
  }));
  const { front, backdrop, noise, glow, cells } = settings;

  function update(changes: Partial<Settings>) {
    setSettings((current) => ({ ...current, ...changes }));
  }

  return (
    <div className={styles.probe}>
      <ProbeHeader
        onTogglePlayback={() => setPaused(!paused)}
        onView={setView}
        paused={paused}
        title={view === 'voronoi' ? 'Voronoi cells' : 'Wave bands'}
        view={view}
        views={views}
      />
      <div className={styles.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          {backdrop && <LinearGradient stops={background} />}
          <Preview lit={lit} paused={paused} settings={settings} view={view} />
          <VisualTestPause key={`${view}-${front}-${lit}`} />
        </ShaderScene>
      </div>
      <div className={controls.row}>
        {view === 'voronoi' ? (
          <CellControls cells={cells} onChange={(value) => update({ cells: value })} />
        ) : (
          <BandControls settings={settings} update={update} />
        )}
        <label className={controls.backdrop}>
          <input
            checked={backdrop}
            onChange={(event) => update({ backdrop: event.currentTarget.checked })}
            type="checkbox"
          />
          Background
        </label>
        <label className={controls.edge}>
          <input
            checked={lit}
            onChange={(event) => setLit(event.currentTarget.checked)}
            type="checkbox"
          />
          Edge glow
        </label>
        <fieldset aria-label="Edge glow settings" className={controls.glow} disabled={!lit}>
          <Slider
            label="Glow width (px)"
            max={8}
            min={0}
            onChange={(width) => update({ glow: { ...glow, width } })}
            step={0.1}
            value={glow.width}
          />
          <Slider
            label="Softness"
            max={1}
            min={0}
            onChange={(softness) => update({ glow: { ...glow, softness } })}
            step={0.01}
            value={glow.softness}
          />
          <Slider
            label="Intensity"
            max={3}
            min={0}
            onChange={(intensity) => update({ glow: { ...glow, intensity } })}
            step={0.05}
            value={glow.intensity}
          />
        </fieldset>
        <button
          className={styles.playback}
          onClick={() => setSettings({ ...defaults, front: 'first' })}
          type="button"
        >
          Reset
        </button>
      </div>
      {view === 'noise' && (
        <TuningPanel
          controls={noiseControls}
          initial={noiseDefaults}
          onChange={(value) => update({ noise: value })}
          value={noise}
        />
      )}
    </div>
  );
}
