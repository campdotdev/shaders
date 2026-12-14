'use client';

/**
 * The renderer every composition shares: a ShaderScene with the document's
 * scene props, then each stack entry's component in stack order, keyed by
 * its id. It reaches three through the component map, so callers load it
 * through next/dynamic with ssr: false, or through import() for a scene that
 * mounts on hover, per the SSR gotcha in docs/agents/docs-site.md.
 */
import type { ComponentType, ReactNode } from 'react';

import { ShaderScene, type ShaderSceneProps } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { COMPONENT_MAP } from './component-map';
import type { Composition, EntryProps } from './define';
import type { CompositionState } from './store';

export interface CompositionSceneProps {
  composition: Composition;
  /**
   * The props to draw each entry with, keyed by entry id. Absent, each entry
   * draws with the document's own props, which is the Default preset.
   */
  props?: CompositionState;
  /** Freezes the scene on its current frame, passed to ShaderScene. */
  paused?: boolean;
  /** The dev quality demo switches the whole scene between pixel ratio caps. */
  quality?: ShaderSceneProps['quality'];
  /** Caps the canvas's pixels per CSS pixel, passed to ShaderScene. The benchmark sets it. */
  maxDPR?: number;
  /** The dev route times uncapped draws and stress tests at the full docs cap. */
  benchmark?: 'time' | 'stress';
  /** Mounted after the stack, such as VisualTestPause or a benchmark's hint. */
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
        // Widened to take any entry's props. defineComposition already
        // checked each entry's props against its own component.
        const Component = COMPONENT_MAP[entry.component] as ComponentType<EntryProps>;

        return <Component key={entry.id} {...(props?.[entry.id] ?? entry.props)} />;
      })}
      {children}
    </ShaderScene>
  );
}
