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

import { type CursorSpotlightParams, INITIAL } from './params';

const CursorSpotlightScene = dynamic(() => import('./scene'), { ssr: false });

function CursorSpotlightDemo() {
  const params = useSnapshot<CursorSpotlightParams>();

  return (
    <DemoPoster
      alt="Cursor Spotlight shader preview: a radial gradient at rest, before the pointer moves"
      src="/posters/cursor-spotlight.jpg"
    >
      <CursorSpotlightScene params={params}>
        <VisualTestPause />
      </CursorSpotlightScene>
    </DemoPoster>
  );
}

function CursorSpotlightFields() {
  return (
    <>
      <Section title="Light">
        <SliderInput label="Radius" max={1} min={0} path="radius" step={0.01} />
        <SliderInput label="Intensity" max={2} min={0} path="intensity" step={0.01} />
      </Section>
    </>
  );
}

function CursorSpotlightControls() {
  return (
    <ControlPanel>
      <CursorSpotlightFields />
    </ControlPanel>
  );
}

export function CursorSpotlightIsland() {
  const store = useMemo(() => createControlStore<CursorSpotlightParams>(INITIAL), []);

  return (
    <ControlsProvider store={store}>
      <DemoLayout controls={<CursorSpotlightControls />}>
        <div data-shader-demo>
          <CursorSpotlightDemo />
        </div>
      </DemoLayout>
    </ControlsProvider>
  );
}
