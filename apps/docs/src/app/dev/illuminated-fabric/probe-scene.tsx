'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { ShaderScene } from '@camp-dev/shaders';

import { palette } from '@/lib/palette';
import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ProbeHeader, Slider, TuningPanel } from '../aurora-probe';
import styles from '../aurora-probe.module.css';
import { CopySource } from '../copy-source';
import { printStack } from '../pattern-gallery/print';
import { ridgePattern as ridges } from '../ridges/pattern';
import copy from '../tidal-stone-copy/copy.module.css';
import { LightingFill } from './candidate';
import layout from './layout.module.css';
import { depthGlow, foldDefaults, folds, glowDefaults } from './patterns';

const palettes = {
  Rose: glowDefaults.colors,
  Amber: [palette.amber[11], palette.orange[9], palette.red[1]],
  Mint: [palette.lime[11], palette.teal[9], palette.teal[1]],
  Ice: [palette.sky[11], palette.sky[9], palette.blue[1]],
  Violet: [palette.magenta[11], palette.violet[9], palette.violet[1]],
} as const;

const patterns = ['Fabric', 'Ridges'] as const;

type Pattern = (typeof patterns)[number];

const views = [
  ['lit', 'Illuminated'],
  ['surface', 'Surface'],
  ['depth', 'Folds'],
] as const;

const ridgeViews = [views[0], views[1], ['depth', 'Depth']] as const;

type View = (typeof views)[number][0];

const initialTuning = {
  density: foldDefaults.density,
  bias: foldDefaults.bias,
  weave: foldDefaults.weave,
  sheen: glowDefaults.sheen,
  waviness: 0.3,
};

const foldControls = [
  { key: 'density', label: 'Fold density', min: 1, max: 7, step: 0.1 },
  { key: 'bias', label: 'Bias', min: -1, max: 1, step: 0.01 },
] as const;

const sheenControl = { key: 'sheen', label: 'Sheen', min: 0, max: 1.5, step: 0.01 } as const;
const ridgeControls = [{ key: 'waviness', label: 'Waviness', min: 0, max: 1, step: 0.05 }] as const;
const tuningControls = [
  ...foldControls,
  { key: 'weave', label: 'Weave', min: 0, max: 0.5, step: 0.01 },
  sheenControl,
] as const;

const presentation = {
  Fabric: { title: 'Illuminated fabric', views, depth: foldControls, material: tuningControls },
  Ridges: {
    title: 'Illuminated ridges',
    views: ridgeViews,
    depth: ridgeControls,
    material: [...ridgeControls, sheenControl],
  },
} as const;

type LightColorsValue = (typeof palettes)[keyof typeof palettes];

function LightColors({
  colors,
  onChange,
}: {
  colors: LightColorsValue;
  onChange: (colors: LightColorsValue) => void;
}) {
  return (
    <div aria-label="Light colors" className={copy.colors} role="group">
      Light colors
      <div>
        {Object.entries(palettes).map(([name, stops]) => (
          <button
            aria-label={name}
            aria-pressed={colors === stops}
            key={name}
            onClick={() => onChange(stops)}
            style={{ background: `linear-gradient(135deg, ${stops.join(', ')})` }}
            title={name}
            type="button"
          />
        ))}
      </div>
    </div>
  );
}

function initialView(query: string | null): View {
  if (query === 'folds') return 'depth';

  return views.find(([key]) => key === query)?.[0] ?? 'lit';
}

function usePreview() {
  const search = useSearchParams();
  const [pattern, setPattern] = useState<Pattern>(
    search.get('pattern') === 'ridges' ? 'Ridges' : 'Fabric',
  );
  const [view, setView] = useState<View>(() => initialView(search.get('view')));
  const [paused, setPaused] = useState(false);

  return { pattern, setPattern, view, setView, paused, setPaused };
}

export default function ProbeScene() {
  const { pattern, setPattern, view, setView, paused, setPaused } = usePreview();
  const [scale, setScale] = useState(0.8);
  const [light, setLight] = useState(glowDefaults.intensity);
  const [colors, setColors] = useState<LightColorsValue>(palettes.Rose);
  const [billow, setBillow] = useState(foldDefaults.billow);
  const [tuning, setTuning] = useState(initialTuning);
  const isFabric = pattern === 'Fabric';
  const panel = presentation[pattern];

  const { density, bias, weave, sheen, waviness } = tuning;
  const shape = isFabric
    ? folds({ density, bias, billow, weave, speed: 2 })
    : ridges({ scale, waviness, speed: 2 });
  const glow = depthGlow({ colors, intensity: view === 'surface' ? 0 : light, sheen });
  const color = shape.illuminate(glow);
  const source = printStack('Illuminated Surface', [{ component: 'Fill', props: { color } }]);

  return (
    <div className={styles.probe}>
      <ProbeHeader
        onTogglePlayback={() => setPaused(!paused)}
        onView={setView}
        paused={paused}
        title={panel.title}
        view={view}
        views={panel.views}
      />
      <div className={styles.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          <LightingFill color={color} depthOnly={view === 'depth'} paused={paused} />
          <VisualTestPause key={source} />
        </ShaderScene>
      </div>
      <div className={layout.controls}>
        <div aria-label="Pattern" className={layout.patterns} role="group">
          {patterns.map((name) => (
            <button
              aria-pressed={pattern === name}
              key={name}
              onClick={() => setPattern(name)}
              type="button"
            >
              {name}
            </button>
          ))}
        </div>
        {isFabric ? (
          <Slider
            label="Billow"
            max={1.6}
            min={0}
            onChange={setBillow}
            step={0.01}
            value={billow}
          />
        ) : (
          <Slider label="Scale" max={3} min={0.25} onChange={setScale} step={0.05} value={scale} />
        )}
        {view === 'lit' && (
          <Slider label="Backlight" max={2} min={0} onChange={setLight} step={0.01} value={light} />
        )}
      </div>
      {view !== 'depth' && <LightColors colors={colors} onChange={setColors} />}
      <TuningPanel
        controls={view === 'depth' ? panel.depth : panel.material}
        initial={initialTuning}
        onChange={setTuning}
        value={tuning}
      />
      {view !== 'depth' && <CopySource source={source} />}
    </div>
  );
}
