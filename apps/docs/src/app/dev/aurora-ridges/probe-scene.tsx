'use client';

import { useEffect, useState } from 'react';

import {
  fractalNoise,
  ShaderScene,
  useAnimatableSpeed,
  useAnimatableUniform,
  useShaderContext,
  useStaticSceneHint,
} from '@camp-dev/shaders';
import { float, Fn, fract, If, screenSize, select, uv, vec2, vec3 } from 'three/tsl';

import { INITIAL as aurora } from '@/app/components/aurora/params';
import { INITIAL as noise } from '@/app/components/fractal-noise/params';
import { addPlaneMesh } from '@/lib/meshUtils';
import { palette } from '@/lib/palette';
import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { ridges } from '../../../../../../packages/shaders/src/primitives/ridges/ridges';
import { ProbeHeader, Slider, TuningPanel } from '../aurora-probe';
import styles from '../aurora-probe.module.css';
import { sampleMineralVeins } from './mineral-veins';
import { initialTuning, type Tuning } from './vein-settings';

const views = [
  ['veins', 'Mineral veins'],
  ['raw', 'Raw ridges'],
  ['compare', 'Compare'],
] as const;

type View = (typeof views)[number][0];

interface FieldsProps {
  view: View;
  scale: number;
  waviness: number;
  paused: boolean;
  tuning: Tuning;
}

function Fields({ view, scale, waviness, paused, tuning }: FieldsProps) {
  const context = useShaderContext();
  const time = useAnimatableSpeed(paused ? 0 : 1);
  const span = useAnimatableUniform(scale);
  const warp = useAnimatableUniform(waviness);
  const level = useAnimatableUniform(tuning.level);
  const width = useAnimatableUniform(tuning.width);
  const frequency = useAnimatableUniform(tuning.frequency);
  const strength = useAnimatableUniform(tuning.strength);

  useStaticSceneHint(paused);

  useEffect(() => {
    if (!context) return;

    const surface = Fn(() => {
      const phase = time.mul(aurora.speed);
      const center = vec2(6.5, 5.5);

      if (view !== 'compare') {
        const point = uv().sub(0.5).mul(screenSize.div(screenSize.y)).mul(span).add(center);
        const sample = ridges(phase, warp);

        if (view === 'raw') return vec3(sample(point));

        const stone = sampleMineralVeins(sample, { level, width, frequency, strength });
        const color = stone.palette([palette.sky[0], palette.teal[7], palette.teal[11]]);

        return color(point);
      }

      const wide = screenSize.x.greaterThan(screenSize.y);
      const panels = select(wide, vec2(2, 1), vec2(1, 2));
      const size = screenSize.div(panels);
      const centered = fract(uv().mul(panels)).sub(0.5);
      const point = centered.mul(size.div(size.y)).mul(span).add(center).toVar();
      const value = float(0).toVar();

      If(select(wide, uv().x, uv().y.oneMinus()).lessThan(0.5), () => {
        const sample = ridges(phase, warp);

        value.assign(sample(point));
      }).Else(() => {
        const coordinates = vec3(point, time.mul(noise.speed));

        value.assign(fractalNoise(coordinates, { fold: 'sharp', octaves: 5, gain: 0.42 }));
      });

      return vec3(value);
    })();

    const remove = addPlaneMesh(context, surface);

    context.scheduler.requestRender();

    return remove;
  }, [context, frequency, level, span, strength, time, view, warp, width]);

  return null;
}

const tuningControls = [
  { key: 'level', label: 'Vein level', min: 0.04, max: 0.6, step: 0.01 },
  { key: 'width', label: 'Vein width', min: 0.002, max: 0.05, step: 0.001 },
  { key: 'frequency', label: 'Band frequency', min: 4, max: 32, step: 1 },
  { key: 'strength', label: 'Band strength', min: 0, max: 0.5, step: 0.01 },
] as const;

export default function ProbeScene() {
  const [view, setView] = useState<View>(() => {
    const query =
      typeof window === 'undefined'
        ? null
        : new URLSearchParams(window.location.search).get('view');

    return views.find(([key]) => key === query)?.[0] ?? 'veins';
  });
  const [scale, setScale] = useState(view === 'compare' ? noise.scale : 1.25);
  const [waviness, setWaviness] = useState(view === 'compare' ? aurora.waviness : 0.65);
  const [paused, setPaused] = useState(false);
  const [tuning, setTuning] = useState(initialTuning);

  return (
    <div className={styles.probe}>
      <ProbeHeader
        onTogglePlayback={() => setPaused(!paused)}
        onView={setView}
        paused={paused}
        title={view === 'compare' ? 'Ridge comparison' : 'Aurora ridges'}
        view={view}
        views={views}
      />
      <div className={styles.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          <Fields paused={paused} scale={scale} tuning={tuning} view={view} waviness={waviness} />
          <VisualTestPause />
        </ShaderScene>
        {view === 'compare' && (
          <div className={styles.labels}>
            <span>Aurora ridges</span>
            <span>Fractal Noise · Sharp</span>
          </div>
        )}
      </div>
      <div className={styles.controls}>
        <Slider
          label="Aurora waviness"
          max={3}
          min={0}
          onChange={setWaviness}
          step={0.01}
          value={waviness}
        />
        <Slider
          label={view === 'compare' ? 'Shared scale' : 'Scale'}
          max={8}
          min={0.5}
          onChange={setScale}
          step={0.05}
          value={scale}
        />
      </div>
      {view === 'veins' && (
        <TuningPanel
          controls={tuningControls}
          initial={initialTuning}
          onChange={setTuning}
          value={tuning}
        />
      )}
    </div>
  );
}
