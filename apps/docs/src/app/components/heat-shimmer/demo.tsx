'use client';

import dynamic from 'next/dynamic';
import { useMemo } from 'react';

import {
  ControlPanel,
  ControlsProvider,
  createControlStore,
  DemoLayout,
  Section,
  SelectInput,
  SliderInput,
  usePropValue,
  useSnapshot,
} from '@/components/controls';
import { DemoPoster } from '@/components/DemoPoster';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { type HeatShimmerParams, INITIAL } from './params';

const HeatShimmerScene = dynamic(() => import('./scene'), { ssr: false });

function HeatShimmerDemo() {
  const params = useSnapshot<HeatShimmerParams>();

  return (
    <DemoPoster
      alt="Heat Shimmer shader preview: a photo of two anthurium flowers in a glass vase, wavering as if seen through hot air"
      src="/posters/heat-shimmer.jpg"
    >
      <HeatShimmerScene params={params}>
        <VisualTestPause />
      </HeatShimmerScene>
    </DemoPoster>
  );
}

function BandSliders() {
  const band = usePropValue<boolean>('band');

  if (!band) return null;

  return (
    <>
      <SliderInput label="Position" max={1} min={0} path="bandPosition" step={0.001} />
      <SliderInput label="Height" max={1} min={0} path="bandHeight" step={0.01} />
      <SliderInput label="Feather" max={1} min={0} path="bandFeather" step={0.01} />
    </>
  );
}

function HeatShimmerFields() {
  return (
    <>
      <Section title="Shimmer">
        <SliderInput label="Strength" max={1} min={0} path="strength" step={0.01} />
        <SliderInput label="Scale" max={40} min={1} path="scale" step={0.1} />
        <SliderInput label="Speed" max={2} min={-2} path="speed" step={0.01} />
      </Section>
      <Section title="Band">
        <SelectInput
          label="Band"
          options={[
            { label: 'Off', value: false },
            { label: 'On', value: true },
          ]}
          path="band"
        />
        <BandSliders />
      </Section>
    </>
  );
}

function HeatShimmerControls() {
  return (
    <ControlPanel>
      <HeatShimmerFields />
    </ControlPanel>
  );
}

export function HeatShimmerIsland() {
  const store = useMemo(() => createControlStore<HeatShimmerParams>(INITIAL), []);

  return (
    <ControlsProvider store={store}>
      <DemoLayout controls={<HeatShimmerControls />}>
        <div data-shader-demo>
          <HeatShimmerDemo />
        </div>
      </DemoLayout>
    </ControlsProvider>
  );
}
