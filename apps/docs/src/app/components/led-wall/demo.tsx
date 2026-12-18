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

import { INITIAL, type LedWallParams } from './params';

const LedWallScene = dynamic(() => import('./scene'), { ssr: false });

function LedWallDemo() {
  const params = useSnapshot<LedWallParams>();

  return (
    <DemoPoster
      alt="LED Wall shader preview: a gradient screened into a grid of square lit dots"
      src="/posters/led-wall.jpg"
    >
      <LedWallScene params={params}>
        <VisualTestPause />
      </LedWallScene>
    </DemoPoster>
  );
}

function LedWallFields() {
  return (
    <>
      <Section title="Grid">
        <SliderInput label="Spacing" max={24} min={2} path="spacing" step={1} />
        <SliderInput label="Dot size" max={24} min={1} path="dotSize" step={1} />
        <SliderInput label="Bleed" max={1} min={0} path="bleed" step={0.01} />
        <SliderInput label="Variation" max={1} min={0} path="variation" step={0.01} />
      </Section>
      <Section title="Motion">
        <SliderInput label="Flicker" max={1} min={0} path="flicker" step={0.01} />
        <SliderInput label="Speed" max={8} min={0} path="speed" step={0.1} />
      </Section>
      <Section title="Swell">
        <SliderInput label="Radius" max={1} min={0.05} path="swellRadius" step={0.01} />
        <SliderInput label="Swell" max={1.5} min={0} path="swell" step={0.05} />
      </Section>
    </>
  );
}

function LedWallControls() {
  return (
    <ControlPanel>
      <LedWallFields />
    </ControlPanel>
  );
}

export function LedWallIsland() {
  const store = useMemo(() => createControlStore<LedWallParams>(INITIAL), []);

  return (
    <ControlsProvider store={store}>
      <DemoLayout controls={<LedWallControls />}>
        <div data-shader-demo>
          <LedWallDemo />
        </div>
      </DemoLayout>
    </ControlsProvider>
  );
}
