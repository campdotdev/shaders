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
  useSnapshot,
} from '@/components/controls';
import { DemoPoster } from '@/components/DemoPoster';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { type CursorTrailParams, INITIAL } from './params';

const CursorTrailScene = dynamic(() => import('./scene'), { ssr: false });

function CursorTrailDemo() {
  const params = useSnapshot<CursorTrailParams>();

  return (
    <DemoPoster
      alt="Cursor Trail preview: a dark gradient before the pointer moves"
      src="/posters/cursor-trail.jpg"
    >
      <CursorTrailScene params={params}>
        <VisualTestPause />
      </CursorTrailScene>
    </DemoPoster>
  );
}

function CursorTrailFields() {
  return (
    <>
      <Section title="Trail">
        <SliderInput label="Radius" max={0.4} min={0} path="radius" step={0.01} />
        <SliderInput label="Intensity" max={2} min={0} path="intensity" step={0.05} />
        <SliderInput label="Decay" max={3} min={0} path="decay" step={0.05} />
        <SliderInput label="Grow" max={2} min={0} path="grow" step={0.05} />
        <SliderInput label="Smoothing" max={0.3} min={0} path="smoothing" step={0.01} />
        <SelectInput
          label="Hold"
          options={[
            { label: 'Off', value: false },
            { label: 'On', value: true },
          ]}
          path="hold"
        />
      </Section>
    </>
  );
}

function CursorTrailControls() {
  return (
    <ControlPanel>
      <CursorTrailFields />
    </ControlPanel>
  );
}

export function CursorTrailIsland() {
  const store = useMemo(() => createControlStore<CursorTrailParams>(INITIAL), []);

  return (
    <ControlsProvider store={store}>
      <DemoLayout controls={<CursorTrailControls />}>
        <div data-shader-demo>
          <CursorTrailDemo />
        </div>
      </DemoLayout>
    </ControlsProvider>
  );
}
