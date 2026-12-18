'use client';

import dynamic from 'next/dynamic';
import { type ReactNode, useMemo } from 'react';

import {
  COLOR_SPACE_OPTIONS,
  ColorInput,
  ControlPanel,
  ControlsProvider,
  createControlStore,
  DemoLayout,
  HUE_ARC_OPTIONS,
  ListInput,
  NumberInput,
  Section,
  SelectInput,
  SliderInput,
  useSnapshot,
} from '@/components/controls';
import { DemoPoster } from '@/components/DemoPoster';
import { createStop, newStopIndex } from '@/lib/stops';
import { VisualTestPause } from '@/lib/visualTestHooks';

import styles from './demo.module.css';
import {
  type AuroraParams,
  INITIAL,
  MAX_STOPS,
  MIN_STOPS,
  type PlainColorStop,
  POSTER_SRC,
} from './params';

const AuroraScene = dynamic(() => import('./scene'), { ssr: false });

export function AuroraControlsProvider({ children }: { children: ReactNode }) {
  const store = useMemo(() => createControlStore<AuroraParams>(INITIAL), []);

  return <ControlsProvider store={store}>{children}</ControlsProvider>;
}

export function LiveAuroraScene({ paused, children }: { paused?: boolean; children?: ReactNode }) {
  const params = useSnapshot<AuroraParams>();

  return (
    <AuroraScene params={params} paused={paused}>
      {children}
    </AuroraScene>
  );
}

function AuroraDemo() {
  return (
    <DemoPoster
      alt="Aurora shader preview: green and teal light curtains with a blue veil and pink fringe over a dark backdrop"
      src={POSTER_SRC}
    >
      <LiveAuroraScene>
        <VisualTestPause />
      </LiveAuroraScene>
    </DemoPoster>
  );
}

function AuroraFields() {
  return (
    <>
      <Section title="Motion">
        <SliderInput label="Speed" max={3} min={0} path="speed" step={0.01} />
        <SliderInput label="Waviness" max={3} min={0} path="waviness" step={0.01} />
      </Section>
      <Section title="Shape">
        <SliderInput label="Intensity" max={3} min={0} path="intensity" step={0.01} />
        <SliderInput label="Coverage" max={1} min={0} path="coverage" step={0.01} />
      </Section>
      <Section title="Mixing">
        <SelectInput label="Color space" options={COLOR_SPACE_OPTIONS} path="colorSpace" />
        <SelectInput label="Hue arc" options={HUE_ARC_OPTIONS} path="hueInterpolation" />
      </Section>
      <ListInput<PlainColorStop>
        createItem={createStop}
        insertIndex={newStopIndex}
        itemLabel="stop"
        label="Stops"
        max={MAX_STOPS}
        min={MIN_STOPS}
        path="stops"
      >
        {() => (
          <>
            <ColorInput label="Color" path="color" />
            <NumberInput
              label="Position"
              max={1}
              min={0}
              path="position"
              scale={100}
              step={0.01}
              unit="%"
            />
          </>
        )}
      </ListInput>
    </>
  );
}

export function AuroraControls() {
  return (
    <ControlPanel>
      <AuroraFields />
    </ControlPanel>
  );
}

export function AuroraIsland() {
  return (
    <AuroraControlsProvider>
      <DemoLayout controls={<AuroraControls />}>
        <div className={styles.demoBackdrop} data-shader-demo>
          <AuroraDemo />
        </div>
      </DemoLayout>
    </AuroraControlsProvider>
  );
}
