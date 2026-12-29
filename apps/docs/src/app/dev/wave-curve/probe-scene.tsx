'use client';

import { useEffect, useMemo, useState } from 'react';

import {
  LinearGradient,
  ShaderScene,
  type TSLNode,
  useAnimatableSpeed,
  useAnimatableUniform,
  usePostProcessPass,
  useShaderContext,
  useStaticSceneHint,
} from '@camp-dev/shaders';
import { parseColorString } from '@camp-dev/shaders/color';
import { fwidth, mix, type ShaderNodeObject, smoothstep, uv, vec2, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import { INITIAL as dotDefaults } from '@/app/components/dot-field/params';
import { INITIAL as lineDefaults } from '@/app/components/wave-lines/params';
import { addPlaneMesh } from '@/lib/meshUtils';
import { palette, paletteOklch } from '@/lib/palette';
import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { DotFieldShader } from '../../../../../../packages/shaders/src/components/dot-field/shader';
import { WaveLinesShader } from '../../../../../../packages/shaders/src/components/wave-lines/shader';
import { waves } from '../../../../../../packages/shaders/src/primitives/wave-curve/wave-curve';
import styles from './probe.module.css';

const views = [
  ['boundary', 'Boundary'],
  ['dots', 'Dot Field'],
  ['curve', 'Single curve'],
  ['lines', 'Wave Lines'],
] as const;

type View = (typeof views)[number][0];
const amplitude = 0.4;
const background = [{ color: paletteOklch.blue[0] }];
const singleCurve = {
  lines: [{ color: paletteOklch.cyan[11] }],
  brightness: 0,
  flare: 0,
  opacity: 1,
  thickness: 0.35,
};

function Fill({ color }: { color: (position: ShaderNodeObject<Node>) => TSLNode }) {
  const context = useShaderContext();

  useEffect(() => {
    if (!context) return;

    const remove = addPlaneMesh(context, vec4(color(uv()), 1));

    context.scheduler.requestRender();

    return () => {
      remove();
      context.scheduler.requestRender();
    };
  }, [color, context]);

  return null;
}

function CurveGuide({ tide }: { tide: ReturnType<typeof waves> }) {
  usePostProcessPass(
    (input) => {
      const planePosition = vec2(uv().x, uv().y.oneMinus());
      const offset = tide.verticalOffset(planePosition);
      const distance = offset.abs().div(fwidth(offset).max(0.00001));
      const border = smoothstep(1.3, 2.3, distance);
      const stroke = smoothstep(0.3, 1.3, distance);
      const ink = vec3(...parseColorString(paletteOklch.blue[0]));
      const lime = vec3(...parseColorString(paletteOklch.brandLime));

      return vec4(mix(mix(lime, ink, stroke), input.rgb, border), input.a);
    },
    [tide],
  );

  return null;
}

interface PreviewProps {
  view: View;
  frequency: number;
  speed: number;
  guide: boolean;
}

function Preview({ view, frequency, speed, guide }: PreviewProps) {
  const time = useAnimatableSpeed(speed);
  const cycles = useAnimatableUniform(frequency);
  const tide = useMemo(() => waves({ frequency: cycles, amplitude, time }), [cycles, time]);
  const size = useMemo(() => tide.band().remap(1, 8), [tide]);
  const water = useMemo(() => tide.below().palette([palette.blue[7], palette.cyan[10]]), [tide]);

  useStaticSceneHint(speed === 0);

  if (view === 'curve' || view === 'lines') {
    return (
      <WaveLinesShader
        {...lineDefaults}
        {...(view === 'lines' ? {} : singleCurve)}
        amplitude={amplitude}
        breathing={0}
        frequency={frequency}
        phase={time}
      />
    );
  }

  return (
    <>
      {view === 'boundary' ? (
        <Fill color={water} />
      ) : (
        <>
          <LinearGradient speed={0} stops={background} />
          <DotFieldShader
            {...dotDefaults}
            amplitude={0}
            color={paletteOklch.cyan[11]}
            dotSize={size}
            spacing={10}
            speed={0}
          />
        </>
      )}
      {guide && <CurveGuide tide={tide} />}
    </>
  );
}

export default function ProbeScene() {
  const params = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search);
  const [view, setView] = useState<View>(
    () => views.find(([key]) => key === params?.get('view'))?.[0] ?? views[0][0],
  );
  const [guide, setGuide] = useState(() => params?.has('guide') ?? false);
  const [frequency, setFrequency] = useState(4);
  const [speed, setSpeed] = useState(0.5);
  const [paused, setPaused] = useState(false);

  return (
    <div className={styles.probe}>
      <div className={styles.header}>
        <h1>Wave curve</h1>
        <div aria-label="View" className={styles.views} role="group">
          {views.map(([key, label]) => (
            <button
              aria-pressed={view === key}
              key={key}
              onClick={() => setView(key)}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          <Preview frequency={frequency} guide={guide} speed={paused ? 0 : speed} view={view} />
          <VisualTestPause />
        </ShaderScene>
      </div>
      <div className={styles.controls}>
        <label>
          Frequency
          <span aria-hidden="true">{frequency}</span>
          <input
            max={8}
            min={1}
            onChange={(event) => setFrequency(event.currentTarget.valueAsNumber)}
            type="range"
            value={frequency}
          />
        </label>
        <label>
          Speed
          <span aria-hidden="true">{speed.toFixed(2)}</span>
          <input
            max={2}
            min={0.1}
            onChange={(event) => setSpeed(event.currentTarget.valueAsNumber)}
            step={0.05}
            type="range"
            value={speed}
          />
        </label>
        <button onClick={() => setPaused(!paused)} type="button">
          {paused ? 'Resume' : 'Pause'}
        </button>
      </div>
      {(view === 'dots' || view === 'boundary') && (
        <label className={styles.guide}>
          <input
            checked={guide}
            onChange={(event) => setGuide(event.currentTarget.checked)}
            type="checkbox"
          />
          Show curve
        </label>
      )}
    </div>
  );
}
