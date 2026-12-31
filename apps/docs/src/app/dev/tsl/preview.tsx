'use client';

import { useEffect, useMemo, useState } from 'react';

import { ShaderScene, type TSLNode, useShaderContext, useStaticSceneHint } from '@camp-dev/shaders';
import { Mesh, PlaneGeometry } from 'three/webgpu';

import { PREVIEW_FPS } from '@/lib/preview-fps';
import { printFlat } from '@/lib/print-jsx';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ProbeHeader, Slider } from '../aurora-probe';
import styles from '../aurora-probe.module.css';
import { CopySource } from '../copy-source';
import layout from '../lines/probe.module.css';
import { printStack } from '../pattern-gallery/print';
import { Fill } from '../pattern-sources';
import { usePatternTime } from '../use-pattern-time';
import { defaults, sunset, useGlassMaterial } from './material';

const views = [
  ['fill', 'Fill'],
  ['plain', 'Plain TSL'],
  ['glass', 'Ripple glass'],
] as const;

type View = (typeof views)[number][0];
type Settings = typeof defaults;

const controls = [
  { key: 'bend', label: 'Refraction', min: 0, max: 0.12, step: 0.001 },
  { key: 'flutes', label: 'Flutes', min: 4, max: 80, step: 1 },
  { key: 'light', label: 'Highlight', min: 0, max: 1, step: 0.01 },
] as const;

function Glass({ phase, settings, plain }: { phase: TSLNode; settings: Settings; plain: boolean }) {
  const context = useShaderContext();
  const material = useGlassMaterial(phase, settings, plain);

  useEffect(() => {
    if (!context) return;
    const mesh = new Mesh(new PlaneGeometry(2, 2), material);

    context.scene.add(mesh);
    context.scheduler.requestRender();

    return () => {
      context.scene.remove(mesh);
      mesh.geometry.dispose();
      context.scheduler.requestRender();
    };
  }, [context, material]);

  return null;
}

function Comparison({
  view,
  settings,
  paused,
}: {
  view: View;
  settings: Settings;
  paused: boolean;
}) {
  const color = useMemo(
    () =>
      paused
        ? {
            ...sunset,
            ridges: { ...sunset.ridges, options: { ...sunset.ridges.options, speed: 0 } },
          }
        : sunset,
    [paused],
  );
  const { options } = color.ridges;
  const phase = usePatternTime(options, options.speed ?? 0);

  useStaticSceneHint(paused);

  return view === 'fill' ? (
    <Fill color={color} />
  ) : (
    <Glass phase={phase} plain={view === 'plain'} settings={settings} />
  );
}

export default function Preview({ source }: { source: string }) {
  const [view, setView] = useState<View>(() => {
    const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);

    return views.find(([key]) => key === params.get('view'))?.[0] ?? 'glass';
  });
  const [settings, setSettings] = useState(defaults);
  const [paused, setPaused] = useState(false);
  const code =
    view === 'fill'
      ? printStack('Sunset', [{ component: 'Fill', props: { color: sunset } }])
      : source
          .replace('plain = false', `plain = ${String(view === 'plain')}`)
          .replace(
            /export const defaults = .*?;/s,
            `export const defaults = ${printFlat(settings)};`,
          );

  return (
    <div className={styles.probe}>
      <ProbeHeader
        onTogglePlayback={() => setPaused(!paused)}
        onView={setView}
        paused={paused}
        title="Ripple glass"
        view={view}
        views={views}
      />
      <div className={styles.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          <Comparison paused={paused} settings={settings} view={view} />
          <VisualTestPause key={code} />
        </ShaderScene>
      </div>
      <div className={layout.lighting}>
        {controls.map(({ key, ...props }) => (
          <fieldset className={layout.effect} disabled={view !== 'glass'} key={key}>
            <Slider
              {...props}
              onChange={(value) => setSettings({ ...settings, [key]: value })}
              value={settings[key]}
            />
          </fieldset>
        ))}
        <button
          className={styles.playback}
          disabled={view !== 'glass'}
          onClick={() => setSettings(defaults)}
          type="button"
        >
          Reset
        </button>
      </div>
      <CopySource source={code} />
    </div>
  );
}
