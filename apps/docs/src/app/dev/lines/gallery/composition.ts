import type { BloomProps } from '@camp-dev/shaders';

import { INITIAL } from '@/app/components/wave-lines/params';
import type { CompositionDocument, LiteralPropsOf } from '@/compositions/define';
import { paletteOklch as palette } from '@/lib/palette';

import { waves } from '../../waves';
import { noisePath } from '../paths';
import { bandStyle, defaults, glowDefaults, lightingDefaults, noiseDefaults } from '../settings';
import { edgeGlow, type LinesProps } from './patterns';

type Stack = readonly [
  { id: 'bands'; component: 'Lines'; props: LinesProps },
  { id: 'bloom'; component: 'Bloom'; props: Required<LiteralPropsOf<BloomProps>> },
];

const { amplitude, breathing, frequency, speed } = INITIAL;

const ember = [
  [palette.amber[11], palette.orange[9]],
  [palette.amber[10], palette.red[9]],
  [palette.orange[9], palette.red[8]],
  [palette.orange[8], palette.magenta[7]],
  [palette.red[7], palette.magenta[6]],
  [palette.magenta[6], palette.purple[5]],
  [palette.purple[5], palette.violet[4]],
  [palette.purple[4], palette.violet[3]],
];

export const composition = {
  slug: 'wave-lines',
  title: 'Wave Lines',
  description: 'Stagger a wave across eight gradient bands and light their edges.',
  defaultPresetName: 'Glacier',
  stack: [
    {
      id: 'bands',
      component: 'Lines',
      props: {
        path: waves({ frequency, amplitude, speed }).stagger(defaults.stagger, { breathing }),
        edge: edgeGlow(glowDefaults),
        layers: INITIAL.lines.map(({ color }) => ({ colors: color })),
        ...bandStyle,
      },
    },
    {
      id: 'bloom',
      component: 'Bloom',
      props: {
        strength: 0,
        threshold: lightingDefaults.threshold,
        radius: lightingDefaults.radius,
      },
    },
  ],
  presets: [
    {
      name: 'Noise',
      props: {
        bands: {
          path: noisePath({ ...noiseDefaults, frequency, speed }).stagger(defaults.stagger),
        },
      },
    },
    { name: 'Halo', props: { bloom: { strength: lightingDefaults.strength } } },
    {
      name: 'Ember',
      props: {
        bands: {
          path: waves({ frequency: 1.5, amplitude, speed }).stagger(0.42, { breathing }),
          layers: ember.map((colors) => ({ colors })),
          width: 0.045,
        },
        bloom: { strength: 0.04 },
      },
    },
  ],
  controls: [
    {
      kind: 'slider',
      entry: 'bands',
      path: 'path.options.frequency',
      label: 'Path frequency',
      min: 0.1,
      max: 4,
      step: 0.1,
    },
    {
      kind: 'slider',
      entry: 'bands',
      path: 'width',
      label: 'Line width',
      min: 0.005,
      max: 0.2,
      step: 0.005,
    },
    {
      kind: 'slider',
      entry: 'bands',
      path: 'edge.options.intensity',
      label: 'Edge intensity',
      min: 0,
      max: 3,
      step: 0.05,
    },
    {
      kind: 'slider',
      entry: 'bloom',
      path: 'strength',
      label: 'Bloom strength',
      min: 0,
      max: 0.3,
      step: 0.01,
    },
  ],
} satisfies CompositionDocument<Stack>;

export type WaveSettings = {
  [Entry in Stack[number] as Entry['id']]: Entry['props'];
};
