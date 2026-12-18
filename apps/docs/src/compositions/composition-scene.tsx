'use client';

import type { ComponentType, ReactNode } from 'react';

import { ShaderScene, type ShaderSceneProps } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { COMPONENT_MAP } from './component-map';
import type { Composition, EntryProps } from './define';
import type { CompositionState } from './store';

interface CompositionSceneProps {
  composition: Composition;
  props?: CompositionState;
  paused?: boolean;
  quality?: ShaderSceneProps['quality'];
  maxDPR?: number;
  benchmark?: 'time' | 'stress';
  children?: ReactNode;
}

export function CompositionScene({
  composition,
  props,
  paused,
  quality,
  maxDPR,
  benchmark,
  children,
}: CompositionSceneProps) {
  const { scene } = composition;
  const limit = benchmark === 'stress' ? PREVIEW_FPS : scene?.maxFPS;
  const previewFPS = limit !== undefined && limit > 0 ? Math.min(limit, PREVIEW_FPS) : PREVIEW_FPS;

  return (
    <ShaderScene
      maxDPR={maxDPR}
      maxFPS={benchmark === 'time' ? undefined : previewFPS}
      paused={paused}
      quality={quality}
      scrollPush={scene?.scrollPush}
    >
      {composition.stack.map((entry) => {
        const Component = COMPONENT_MAP[entry.component] as ComponentType<EntryProps>;

        return <Component key={entry.id} {...(props?.[entry.id] ?? entry.props)} />;
      })}
      {children}
    </ShaderScene>
  );
}
