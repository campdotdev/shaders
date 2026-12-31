'use client';

import { useMemo, useState } from 'react';

import { ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ProbeHeader, Slider } from './aurora-probe';
import styles from './aurora-probe.module.css';
import { CopySource } from './copy-source';
import { type FieldScene, fieldStack, type FieldView, fieldViews, printField } from './field-scene';
import { Lines } from './lines/gallery/candidate';
import layout from './lines/probe.module.css';
import { DotField, Fill } from './pattern-sources';

interface FieldPreviewProps<Settings> {
  title: string;
  initial: Settings;
  create: (settings: Settings, speed?: number) => FieldScene;
  controls: ReadonlyArray<{
    key: keyof Settings & string;
    label: string;
    min: number;
    max: number;
    step: number;
    dotsOnly?: boolean;
  }>;
}

export function FieldPreview<Settings extends Record<string, number>>({
  title,
  initial,
  create,
  controls,
}: FieldPreviewProps<Settings>) {
  const [paused, setPaused] = useState(false);
  const [settings, setSettings] = useState(initial);
  const scene = useMemo(() => create(settings), [create, settings]);
  const views = fieldViews(scene);
  const [view, setView] = useState<FieldView>(() => {
    const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);

    return views.find(([key]) => key === params.get('view'))?.[0] ?? 'together';
  });
  const preview = useMemo(
    () => (paused ? create(settings, 0) : scene),
    [create, paused, scene, settings],
  );
  const source = printField(scene, view);

  return (
    <div className={styles.probe}>
      <ProbeHeader
        onTogglePlayback={() => setPaused(!paused)}
        onView={setView}
        paused={paused}
        title={title}
        view={view}
        views={views}
      />
      <div className={layout.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          {fieldStack(preview, view).map(({ component, props }) => {
            if (component === 'Fill') return <Fill key={component} {...props} />;
            if (component === 'DotField') return <DotField key={component} {...props} />;

            return <Lines key={component} {...props} />;
          })}
          <VisualTestPause key={source} />
        </ShaderScene>
      </div>
      <div className={layout.lighting}>
        {controls.map(({ key, dotsOnly, ...control }) => (
          <fieldset className={layout.effect} disabled={view === 'fill' && dotsOnly} key={key}>
            <Slider
              {...control}
              onChange={(value) => setSettings({ ...settings, [key]: value })}
              value={settings[key] ?? control.min}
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
