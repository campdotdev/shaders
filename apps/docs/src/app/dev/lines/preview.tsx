import { useMemo } from 'react';

import { useAnimatableSpeed, useAnimatableUniform, useStaticSceneHint } from '@camp-dev/shaders';

import { INITIAL } from '@/app/components/wave-lines/params';

import { WaveLinesShader } from '../../../../../../packages/shaders/src/components/wave-lines/shader';
import { CellField } from './cell-field';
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

  return (
    <WaveBands
      {...bandStyle}
      amplitude={INITIAL.amplitude}
      edge={edge}
      frequency={settings.frequency}
      front={settings.front}
      layers={layers}
      noise={view === 'noise' ? settings.noise : undefined}
      stagger={settings.stagger}
      time={time}
    />
  );
}
