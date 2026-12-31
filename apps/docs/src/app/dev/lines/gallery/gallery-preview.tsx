'use client';

import { useState, useSyncExternalStore } from 'react';

import { Bloom, ShaderScene } from '@camp-dev/shaders';

import { createControlStore, normalizePath } from '@/components/controls/store';
import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ProbeHeader, Slider } from '../../aurora-probe';
import styles from '../../aurora-probe.module.css';
import { CopySource } from '../../copy-source';
import layout from '../probe.module.css';
import { Lines } from './candidate';
import { composition } from './composition';
import { activeStack, preset, printLines } from './scene';

const { defaultPresetName, presets, title, controls } = composition;
const views = [defaultPresetName, ...presets.map(({ name }) => name)].map(
  (name) => [name, name] as const,
);

export default function GalleryPreview() {
  const [name, setName] = useState(() =>
    new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search).get('path') ===
    'noise'
      ? 'Noise'
      : defaultPresetName,
  );
  const [store] = useState(() => createControlStore(preset(name)));
  const [paused, setPaused] = useState(false);
  const settings = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const source = printLines(settings);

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
      <div className={layout.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          {activeStack(settings, paused).map(({ id, component, props }) =>
            component === 'Lines' ? <Lines key={id} {...props} /> : <Bloom key={id} {...props} />,
          )}
          <VisualTestPause key={source} />
        </ShaderScene>
      </div>
      <div className={layout.lighting}>
        {controls.map(({ entry, path, label, min, max, step }) => {
          const target = [entry, ...normalizePath(path)];

          return (
            <Slider
              key={label}
              label={label}
              max={max}
              min={min}
              onChange={(value) => store.setAtPath(target, value)}
              step={step}
              value={Number(store.getAtPath(target))}
            />
          );
        })}
        <button className={styles.playback} onClick={store.reset} type="button">
          Reset
        </button>
      </div>
      <CopySource source={source} />
    </div>
  );
}
