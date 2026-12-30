'use client';

import { useMemo, useState } from 'react';

import {
  ShaderScene,
  useAnimatableUniform,
  useStaticSceneHint,
  voronoiCells,
} from '@camp-dev/shaders';

import { INITIAL } from '@/app/components/aurora/params';
import { PREVIEW_FPS } from '@/lib/preview-fps';
import { VisualTestPause } from '@/lib/visualTestHooks';

import {
  AuroraShader,
  type CachedPattern,
} from '../../../../../../packages/shaders/src/components/aurora/shader';
import { ProbeHeader, Slider, TuningPanel } from '../aurora-probe';
import styles from '../aurora-probe.module.css';

const patterns = [
  ['edges', 'Voronoi edges'],
  ['original', 'Original'],
] as const;

type Pattern = (typeof patterns)[number][0];

const initialTuning = { scale: 1.8, width: 0.19, drift: 0.65, rate: 0.25 };

const tuningControls = [
  { key: 'scale', label: 'Cell scale', min: 0.5, max: 4, step: 0.05 },
  { key: 'width', label: 'Edge width', min: 0.1, max: 0.6, step: 0.01 },
  { key: 'drift', label: 'Cell drift', min: 0, max: 1, step: 0.01 },
  { key: 'rate', label: 'Orbit rate', min: 0.05, max: 1, step: 0.01 },
] as const;

interface CurtainsProps {
  pattern: Pattern;
  paused: boolean;
  intensity: number;
  coverage: number;
  tuning: typeof initialTuning;
}

function Curtains({ pattern, paused, intensity, coverage, tuning }: CurtainsProps) {
  const scale = useAnimatableUniform(tuning.scale);
  const width = useAnimatableUniform(tuning.width);
  const drift = useAnimatableUniform(tuning.drift);
  const rate = useAnimatableUniform(tuning.rate);
  const edges = useMemo<CachedPattern>(
    () => (phase) => (point) => {
      const cells = voronoiCells(point.mul(scale), { time: phase.mul(rate), drift });

      return cells.edgeDistance.div(width).clamp(0, 1);
    },
    [drift, rate, scale, width],
  );

  useStaticSceneHint(paused);

  return (
    <AuroraShader
      {...INITIAL}
      cachedPattern={pattern === 'edges' ? edges : undefined}
      coverage={coverage}
      intensity={intensity}
      speed={paused ? 0 : INITIAL.speed}
    />
  );
}

export default function ProbeScene() {
  const [pattern, setPattern] = useState<Pattern>(() => {
    const query =
      typeof window === 'undefined'
        ? null
        : new URLSearchParams(window.location.search).get('pattern');

    return patterns.find(([key]) => key === query)?.[0] ?? 'edges';
  });
  const [paused, setPaused] = useState(false);
  const [intensity, setIntensity] = useState(INITIAL.intensity);
  const [coverage, setCoverage] = useState(INITIAL.coverage);
  const [tuning, setTuning] = useState(initialTuning);

  return (
    <div className={styles.probe}>
      <ProbeHeader
        onTogglePlayback={() => setPaused(!paused)}
        onView={setPattern}
        paused={paused}
        title="Aurora curtains"
        view={pattern}
        views={patterns}
      />
      <div className={styles.canvas}>
        <ShaderScene maxFPS={PREVIEW_FPS}>
          <Curtains
            coverage={coverage}
            intensity={intensity}
            pattern={pattern}
            paused={paused}
            tuning={tuning}
          />
          <VisualTestPause />
        </ShaderScene>
      </div>
      <div className={styles.controls}>
        <Slider
          label="Intensity"
          max={3}
          min={0}
          onChange={setIntensity}
          step={0.01}
          value={intensity}
        />
        <Slider
          label="Coverage"
          max={1}
          min={0}
          onChange={setCoverage}
          step={0.01}
          value={coverage}
        />
      </div>
      {pattern === 'edges' && (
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
