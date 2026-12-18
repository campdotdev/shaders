'use client';

import dynamic from 'next/dynamic';
import { useMemo } from 'react';

import { ControlsProvider, DemoLayout, useSnapshot } from '@/components/controls';
import { DemoPoster } from '@/components/DemoPoster';
import type { Composition } from '@/compositions/define';
import { compositionPoster } from '@/compositions/posters';
import { seedFields } from '@/compositions/seed-fields';
import {
  type CompositionDefaults,
  type CompositionState,
  type CompositionStore,
  createCompositionStore,
} from '@/compositions/store';
import { VisualTestPause } from '@/lib/visualTestHooks';

import { CustomizePanel } from './customize-panel';
import { useLoadedPreset } from './use-loaded-preset';

const CompositionScene = dynamic(
  () => import('@/compositions/composition-scene').then((module) => module.CompositionScene),
  { ssr: false },
);

function LiveScene({ composition, store }: { composition: Composition; store: CompositionStore }) {
  const props = useSnapshot<CompositionState>();
  const preset = useLoadedPreset(store);

  return (
    <DemoPoster
      alt={`${composition.title}: ${composition.description}`}
      src={compositionPoster(composition.slug)}
    >
      <CompositionScene composition={composition} props={props}>
        <VisualTestPause key={preset} />
      </CompositionScene>
    </DemoPoster>
  );
}

export function CompositionIsland({
  composition,
  defaults,
}: {
  composition: Composition;
  defaults: CompositionDefaults;
}) {
  const store = useMemo(
    () => createCompositionStore(composition, defaults, seedFields),
    [composition, defaults],
  );

  return (
    <ControlsProvider store={store}>
      <DemoLayout controls={<CustomizePanel composition={composition} store={store} />}>
        <div data-shader-demo>
          <LiveScene composition={composition} store={store} />
        </div>
      </DemoLayout>
    </ControlsProvider>
  );
}
