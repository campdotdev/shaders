'use client';

import dynamic from 'next/dynamic';
import { useMemo } from 'react';

import {
  ControlPanel,
  ControlsProvider,
  createControlStore,
  DemoLayout,
  Section,
  SliderInput,
  useSnapshot,
} from '@/components/controls';
import { DemoPoster } from '@/components/DemoPoster';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { type DissolveParams, INITIAL } from './params';

const DissolveScene = dynamic(() => import('./scene'), { ssr: false });

function DissolveDemo() {
  const params = useSnapshot<DissolveParams>();

  return (
    <DemoPoster
      alt="Dissolve shader preview: a gradient half shown as a scatter of blocks"
      src="/posters/dissolve.jpg"
    >
      <DissolveScene params={params}>
        <VisualTestPause />
      </DissolveScene>
    </DemoPoster>
  );
}

function DissolveFields() {
  return (
    <>
      <Section title="Dissolve">
        <SliderInput label="Progress" max={1} min={0} path="progress" step={0.01} />
        <SliderInput label="Pixel size" max={32} min={1} path="pixelSize" step={1} />
      </Section>
    </>
  );
}

function DissolveControls() {
  return (
    <ControlPanel>
      <DissolveFields />
    </ControlPanel>
  );
}

export function DissolveIsland() {
  const store = useMemo(() => createControlStore<DissolveParams>(INITIAL), []);

  return (
    <ControlsProvider store={store}>
      <DemoLayout controls={<DissolveControls />}>
        <div data-shader-demo>
          <DissolveDemo />
        </div>
      </DemoLayout>
    </ControlsProvider>
  );
}
