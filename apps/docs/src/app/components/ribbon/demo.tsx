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
  ControlPanel,
  ControlsProvider,
  createControlStore,
  DemoLayout,
  Section,
  SliderInput,
  useSnapshot,
} from '@/components/controls';
import { VisualTestPause } from '@/lib/visualTestHooks';

import styles from './demo.module.css';
import { INITIAL, type RibbonParams } from './params';

const RibbonScene = dynamic(() => import('./scene'), { ssr: false });

/**
 * The scene with the store's live params. This is the demo's one
 * whole-object subscriber, kept in a component with nothing under it but the
 * scene, so a slider drag re-renders only the scene (the demo-store gotcha
 * in docs/agents/docs-site.md).
 */
function RibbonDemo() {
  const params = useSnapshot<RibbonParams>();

  return (
    <RibbonScene params={params}>
      <VisualTestPause />
    </RibbonScene>
  );
}

/** The panel's controls without the panel around them. */
function RibbonFields() {
  return (
    <Section title="Strands">
      <SliderInput label="Strand count" max={160} min={1} path="strandCount" step={1} />
      <SliderInput label="Strand width" max={12} min={0.5} path="strandWidth" step={0.1} />
    </Section>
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
