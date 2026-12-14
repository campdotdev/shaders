'use client';

// Measure one composition at a time. A manual visit shows ShaderMonitor
// and preset links. The GPU runner hides the links and uses the full
// viewport for the requested canvas size. See docs/development/gpu.md.
import { useEffect, useState } from 'react';

import { ShaderMonitor, useStaticSceneHint } from '@camp-dev/shaders';

import { COMPOSITIONS } from '@/compositions';
import { CompositionScene } from '@/compositions/composition-scene';
import { kebabCase } from '@/compositions/generate';
import { presetNames, presetProps } from '@/compositions/store';

const WIDTH = 1636;
const HEIGHT = 696;

interface Settings {
  slug: string;
  /** A preset's name in kebab case. Unset loads the default preset. */
  preset: string | undefined;
  pixelRatio: number;
  run: string | null;
}

const readSettings = (): Settings => {
  const search = new URLSearchParams(window.location.search);

  return {
    slug: search.get('composition') ?? COMPOSITIONS[0]?.slug ?? '',
    preset: search.get('preset') ?? undefined,
    pixelRatio: [1.5, 2].find((ratio) => String(ratio) === search.get('dpr')) ?? 1,
    run: search.get('run'),
  };
};

/**
 * Votes the scene animated, so a still scene keeps drawing frames and the GPU
 * readout averages many frames instead of settling on one.
 */
function KeepDrawing() {
  useStaticSceneHint(false);

  return null;
}

const href = ({ slug, preset, pixelRatio }: Settings) =>
  `?composition=${slug}${preset === undefined ? '' : `&preset=${preset}`}&dpr=${pixelRatio}`;

function benchmarkMode(run: string | null) {
  if (run === null || run === 'time') return 'time';
  if (run === 'stress') return 'stress';

  return undefined;
}

// Time each reading with no other scene drawing, since a second scene
// inflates it (the skewed-readout gotcha in docs/agents/tsl.md). The links
// are full page loads, so each measurement starts from a fresh renderer.
export default function BenchmarkScene() {
  const [settings] = useState(readSettings);
  const composition = COMPOSITIONS.find(({ slug }) => slug === settings.slug);
  const [paused, setPaused] = useState(false);
  const benchmark = benchmarkMode(settings.run);

  // Let the runner measure the same page at rest after the intro.
  useEffect(() => {
    const pause = () => setPaused(true);

    window.addEventListener('pause-benchmark', pause);

    return () => window.removeEventListener('pause-benchmark', pause);
  }, []);

  // presetNames lists the default first, so an unset preset finds it.
  const presetName =
    composition === undefined
      ? undefined
      : presetNames(composition).find(
          (name) => settings.preset === undefined || kebabCase(name) === settings.preset,
        );

  const dimensions =
    settings.run === null ? { width: WIDTH, height: HEIGHT } : { width: '100vw', height: '100vh' };
  const preview =
    composition !== undefined && presetName !== undefined ? (
      <div
        data-preset={kebabCase(presetName)}
        style={{
          position: 'relative',
          ...dimensions,
        }}
      >
        <CompositionScene
          benchmark={benchmark}
          composition={composition}
          maxDPR={settings.pixelRatio}
          paused={paused}
          props={presetProps(composition, {}, presetName)}
        >
          {benchmark !== undefined && <KeepDrawing />}
          {benchmark === 'time' && <ShaderMonitor anchor="top-left" />}
        </CompositionScene>
      </div>
    ) : (
      <p>No composition or preset by that name.</p>
    );

  if (settings.run !== null) return preview;

  return (
    <div style={{ padding: 24, background: '#000', color: '#fff', minHeight: '100vh' }}>
      <div style={{ margin: '0 0 16px', font: '13px ui-monospace, monospace' }}>
        {COMPOSITIONS.map((candidate) => (
          <p key={candidate.slug} style={{ margin: '0 0 4px' }}>
            {candidate.title}:{' '}
            {presetNames(candidate).map((name) => (
              <span key={name}>
                <a href={href({ ...settings, slug: candidate.slug, preset: kebabCase(name) })}>
                  {name}
                </a>{' '}
              </span>
            ))}
          </p>
        ))}
        <p style={{ margin: 0 }}>
          {composition?.title ?? settings.slug} · {presetName ?? settings.preset} at {WIDTH} ×{' '}
          {HEIGHT} CSS px, pixel ratio capped at {settings.pixelRatio}x.{' '}
          <a href={href({ ...settings, pixelRatio: 1 })}>1x</a> ·{' '}
          <a href={href({ ...settings, pixelRatio: 2 })}>2x</a>
        </p>
      </div>
      {preview}
    </div>
  );
}
