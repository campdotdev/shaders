'use client';

import { useState } from 'react';

import { Bloom, ShaderScene } from '@camp-dev/shaders';

import { ControlsProvider, usePropValue, useSetProp, useSnapshot } from '@/components/controls';
import { createControlStore, normalizePath } from '@/components/controls/store';
import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ProbeHeader, Slider } from '../../aurora-probe';
import styles from '../../aurora-probe.module.css';
import { CopySource } from '../../copy-source';
import layout from '../probe.module.css';
import { Lines } from './candidate';
import { composition, type WaveSettings } from './composition';
import { activeStack, preset, printLines } from './scene';

const { defaultPresetName, presets, title, controls } = composition;
const views = [defaultPresetName, ...presets.map(({ name }) => name)].map(
  (name) => [name, name] as const,
);

function LiveScene({ paused }: { paused: boolean }) {
  const settings = useSnapshot<WaveSettings>();

  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      {activeStack(settings, paused).map(({ id, component, props }) =>
        component === 'Lines' ? <Lines key={id} {...props} /> : <Bloom key={id} {...props} />,
      )}
      <VisualTestPause key={JSON.stringify(settings)} />
    </ShaderScene>
  );
}

function LiveSource() {
  const settings = useSnapshot<WaveSettings>();

  return <CopySource source={printLines(settings)} />;
}

function GallerySlider({ entry, path, label, min, max, step }: (typeof controls)[number]) {
  const target = [entry, ...normalizePath(path)];
  const value = usePropValue<number>(target);
  const set = useSetProp();

  return (
    <Slider
      label={label}
      max={max}
      min={min}
      onChange={(next) => set(target, next)}
      step={step}
      value={value}
    />
  );
}

export default function GalleryPreview() {
  const [name, setName] = useState(() =>
    new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search).get('path') ===
    'noise'
      ? 'Noise'
      : defaultPresetName,
  );
  const [store] = useState(() => createControlStore(preset(name)));
  const [paused, setPaused] = useState(false);

  return (
    <div className={styles.probe}>
      <ProbeHeader
        onTogglePlayback={() => setPaused(!paused)}
        onView={(selected) => {
          store.load(preset(selected));
          setName(selected);
        }}
        paused={paused}
        title={title}
        view={name}
        views={views}
      />
      <ControlsProvider store={store}>
        <div className={layout.canvas}>
          <LiveScene paused={paused} />
        </div>
        <div className={layout.lighting}>
          {controls.map((control) => (
            <GallerySlider key={control.label} {...control} />
          ))}
          <button className={styles.playback} onClick={store.reset} type="button">
            Reset
          </button>
        </div>
        <LiveSource />
      </ControlsProvider>
    </div>
  );
}
