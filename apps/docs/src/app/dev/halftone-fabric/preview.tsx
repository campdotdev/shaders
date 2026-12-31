'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ProbeHeader, Slider } from '../aurora-probe';
import styles from '../aurora-probe.module.css';
import { CopySource } from '../copy-source';
import { printStack } from '../pattern-gallery/print';
import { DotField } from '../pattern-sources';
import copy from '../tidal-stone-copy/copy.module.css';
import layout from './preview.module.css';
import { defaults, halftone, type Ink, inks, type View, views } from './scene';

const controls = [
  { key: 'density', label: 'Fold density', min: 1, max: 7, step: 0.1 },
  { key: 'bias', label: 'Bias', min: -1, max: 1, step: 0.01 },
  { key: 'billow', label: 'Billow', min: 0, max: 1.6, step: 0.01 },
  { key: 'spacing', label: 'Spacing (px)', min: 4, max: 16, step: 1 },
] as const;

export default function HalftonePreview() {
  const search = useSearchParams();
  const [paused, setPaused] = useState(false);
  const [settings, setSettings] = useState(defaults);
  const [ink, setInk] = useState<Ink>(inks.Lagoon);
  const [view, setView] = useState<View>(
    () => views.find(([key]) => key === search.get('view'))?.[0] ?? 'both',
  );
  const props = halftone(settings, view, ink);
  const source = printStack('Halftone Fabric', [{ component: 'DotField', props }]);

  return (
    <div className={styles.probe}>
      <ProbeHeader
        onTogglePlayback={() => setPaused(!paused)}
        onView={setView}
        paused={paused}
        title="Halftone fabric"
        view={view}
        views={views}
      />
      <div className={styles.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          <DotField {...(paused ? halftone(settings, view, ink, 0) : props)} />
          <VisualTestPause key={source} />
        </ShaderScene>
      </div>
      <div className={layout.controls}>
        {controls.map(({ key, ...control }) => (
          <Slider
            key={key}
            {...control}
            onChange={(value) => setSettings({ ...settings, [key]: value })}
            value={settings[key]}
          />
        ))}
        <div aria-label="Ink" className={copy.colors} role="group">
          Ink
          <div>
            {Object.entries(inks).map(([name, colors]) => (
              <button
                aria-label={name}
                aria-pressed={ink === colors}
                key={name}
                onClick={() => setInk(colors)}
                style={{ background: `linear-gradient(135deg, ${colors.join(', ')})` }}
                title={name}
                type="button"
              />
            ))}
          </div>
        </div>
        <button
          className={styles.playback}
          onClick={() => {
            setSettings(defaults);
            setInk(inks.Lagoon);
          }}
          type="button"
        >
          Reset
        </button>
      </div>
      <CopySource source={source} />
    </div>
  );
}
