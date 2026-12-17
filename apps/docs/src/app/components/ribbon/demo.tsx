'use client';

/**
 * Ribbon demo island: the interactive slice of the Ribbon page — control
 * store, shader preview, and control panel. The shared components/[slug]
 * template renders this between its static header and prose sections, so
 * only this slice ships as client JavaScript.
 */
import dynamic from 'next/dynamic';
import { useMemo } from 'react';

import {
  ColorInput,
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

import styles from './demo.module.css';
import { INITIAL, POSTER_SRC, type RibbonParams } from './params';

const RibbonScene = dynamic(() => import('./scene'), { ssr: false });

/**
 * The scene with the store's live params. This is the demo's one
 * whole-object subscriber, kept in a component with nothing under it but the
 * scene, so a slider drag re-renders only the scene (the demo-store gotcha
 * in docs/agents/docs-site.md).
 *
 * VisualTestPause holds the scene on one frame for a visual spec. Keyed on
 * the mode, it remounts when the mode changes and holds a new frame, so a
 * spec can capture ink after glow.
 */
function LiveRibbonScene() {
  const params = useSnapshot<RibbonParams>();

  return (
    <RibbonScene params={params}>
      <VisualTestPause key={params.mode} />
    </RibbonScene>
  );
}

// Glow adds light and ink covers. The scene puts a sheet of paper under the
// ribbon in ink mode (./scene.tsx).
const MODE_OPTIONS = [
  { label: 'Glow', value: 'glow' },
  { label: 'Ink', value: 'ink' },
];

// The choices for a prop that is on or off.
const ON_OFF_OPTIONS = [
  { label: 'Off', value: false },
  { label: 'On', value: true },
];

function RibbonDemo() {
  return (
    <DemoPoster
      alt="Ribbon shader preview: a band of fine violet and blue strands waving across a dark backdrop, pinched into bright knots where it turns over"
      src={POSTER_SRC}
    >
      <LiveRibbonScene />
    </DemoPoster>
  );
}

/** The panel's controls without the panel around them. */
function RibbonFields() {
  return (
    <>
      <Section title="Strands">
        <SliderInput label="Strand count" max={160} min={1} path="strandCount" step={1} />
        <SliderInput label="Strand width" max={12} min={0.5} path="strandWidth" step={0.1} />
      </Section>
      <Section title="Color">
        <SelectInput label="Mode" options={MODE_OPTIONS} path="mode" />
        <ColorInput label="First color" path="colors.0" />
        <ColorInput label="Second color" path="colors.1" />
        <SliderInput label="Stripe count" max={8} min={0} path="stripeCount" step={0.1} />
      </Section>
      <Section title="Shape">
        <SliderInput label="Width" max={0.8} min={0.02} path="width" step={0.01} />
        <SliderInput label="Swing" max={0.5} min={0} path="swing" step={0.01} />
        <SliderInput label="Wavelength" max={4} min={0.3} path="wavelength" step={0.01} />
        <SliderInput label="Angle" max={90} min={-90} path="angle" step={1} />
        <SliderInput label="Twist" max={4} min={-4} path="twist" step={0.01} />
        <SliderInput label="Curl" max={1} min={0} path="curl" step={0.01} />
        <SliderInput label="Depth contrast" max={1} min={0} path="depthContrast" step={0.01} />
      </Section>
      <Section title="Motion">
        <SliderInput label="Speed" max={5} min={-5} path="speed" step={0.01} />
        <SliderInput label="Twist roll" max={1} min={-1} path="twistRoll" step={0.01} />
        <SliderInput label="Stripe drift" max={10} min={-10} path="stripeDrift" step={0.1} />
        <SelectInput label="Intro" options={ON_OFF_OPTIONS} path="intro" />
      </Section>
      <Section title="Pulse">
        <SelectInput label="Hover pulse" options={ON_OFF_OPTIONS} path="hoverPulse" />
        <SelectInput label="Press pulse" options={ON_OFF_OPTIONS} path="pressPulse" />
      </Section>
    </>
  );
}

function RibbonControls() {
  return (
    <ControlPanel>
      <RibbonFields />
    </ControlPanel>
  );
}

export function RibbonIsland() {
  const store = useMemo(() => createControlStore<RibbonParams>(INITIAL), []);

  return (
    <ControlsProvider store={store}>
      <DemoLayout controls={<RibbonControls />}>
        <div className={styles.demoBackdrop} data-shader-demo>
          <RibbonDemo />
        </div>
      </DemoLayout>
    </ControlsProvider>
  );
}
