'use client';

import { useState } from 'react';

import { ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ProbeHeader, Slider } from '../../aurora-probe';
import styles from '../../aurora-probe.module.css';
import { CopySource } from '../../copy-source';
import { Lines } from '../gallery/candidate';
import { printLines } from '../gallery/scene';
import { pausedPath } from '../paths';
import layout from '../probe.module.css';
import { edgeScene, type EdgeView, initial, views } from './scene';
import { Voronoi } from './voronoi';

const controls = [
  { key: 'width', label: 'Width (px)', min: 0, max: 8, step: 0.25 },
  { key: 'softness', label: 'Softness', min: 0, max: 1, step: 0.05 },
  { key: 'intensity', label: 'Intensity', min: 0, max: 3, step: 0.05 },
  { key: 'scale', label: 'Cell scale', min: 2, max: 12, step: 0.25 },
] as const;

export default function EdgePreview() {
  const [view, setView] = useState<EdgeView>(() => {
    const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);

    return views.find(([key]) => key === params.get('view'))?.[0] ?? 'cells';
  });
  const [paused, setPaused] = useState(false);
  const [settings, setSettings] = useState(initial);
  const scene = edgeScene(view, settings);
  const source = printLines(scene);
  const { cells, bands } = scene;

  return (
    <div className={styles.probe}>
      <ProbeHeader
        onTogglePlayback={() => setPaused(!paused)}
        onView={setView}
        paused={paused}
        title="Edge Glow"
        view={view}
        views={views}
      />
      <div className={layout.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          {cells && <Voronoi {...cells} speed={paused ? 0 : cells.speed} />}
          {bands && <Lines {...bands} path={paused ? pausedPath(bands.path) : bands.path} />}
          <VisualTestPause key={source} />
        </ShaderScene>
      </div>
      <div className={layout.lighting}>
        {controls.map(({ key, ...control }) => (
          <fieldset
            className={layout.effect}
            disabled={key === 'scale' ? !cells : view === 'original'}
            key={key}
          >
            <Slider
              {...control}
              onChange={(value) => setSettings({ ...settings, [key]: value })}
              value={settings[key]}
            />
          </fieldset>
        ))}
        <button className={styles.playback} onClick={() => setSettings(initial)} type="button">
          Reset
        </button>
      </div>
      <CopySource source={source} />
    </div>
  );
}
