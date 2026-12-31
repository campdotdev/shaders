import { useMemo } from 'react';

import { useAnimatableSpeed, useAnimatableUniform, useStaticSceneHint } from '@camp-dev/shaders';

import { INITIAL } from '@/app/components/wave-lines/params';

import { WaveLinesShader } from '../../../../../../packages/shaders/src/components/wave-lines/shader';
import { waves } from '../waves';
import { CellField } from './cell-field';
import { noisePath } from './paths';
import { bandStyle, baseWidth, type Settings, type View } from './settings';
import { useEdgeGlow } from './use-edge-glow';
import { WaveBands } from './wave-bands';

interface PreviewProps {
  view: View | 'original';
  settings: Settings;
  paused: boolean;
  lit: boolean;
}

export function Preview({ view, settings, paused, lit }: PreviewProps) {
  const time = useAnimatableSpeed(paused ? 0 : INITIAL.speed);
  const edge = useEdgeGlow(lit ? settings.glow : undefined);
  const cyan = useAnimatableUniform(settings.cyanWidth / 100);
  const layers = useMemo(
    () =>
      INITIAL.lines.map(({ color }, index) => ({
        colors: color,
        width: index === 0 ? cyan : baseWidth,
      })),
    [cyan],
  );

  useStaticSceneHint(paused);

  if (view === 'original') {
    return <WaveLinesShader {...INITIAL} phase={time} />;
  }

  if (view === 'voronoi') {
    return <CellField {...settings.cells} edge={edge} time={time} />;
  }

  const { frequency, stagger } = settings;
  const { amplitude, breathing, speed } = INITIAL;
  const path =
    view === 'noise'
      ? noisePath({ ...settings.noise, frequency, speed }).stagger(stagger)
      : waves({ frequency, amplitude, speed }).stagger(stagger, { breathing });

  return (
    <WaveBands
      {...bandStyle}
      edge={edge}
      front={settings.front}
      layers={layers}
      path={path}
      time={time}
    />
  );
}
