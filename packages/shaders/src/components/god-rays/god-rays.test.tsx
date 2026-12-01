import type { ReactNode } from 'react';

import { render } from '@testing-library/react';
import { Scene, type Vector2 } from 'three/webgpu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CursorInput } from '../../engine.js';
import { GodRays } from '../../index.js';
import { ShaderContext, type ShaderContextValue } from '../../react/context/shader-context.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';

// The point hook is built through a spy that keeps its own behavior, so a
// test can read the ray origin's uniform.
vi.mock(
  '../../react/hooks/use-animatable-point/use-animatable-point.js',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('../../react/hooks/use-animatable-point/use-animatable-point.js')
      >();

    return { ...actual, useAnimatablePoint: vi.fn(actual.useAnimatablePoint) };
  },
);

// What GodRays asks of the scene, never what the rays look like. The look is
// the demo page and its visual spec.
beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/** A scene context on an 800 by 400 CSS pixel canvas that never resizes. */
function makeScene() {
  const canvas = document.createElement('canvas');
  let sharedInput: CursorInput | null = null;
  const shaderContext = {
    renderer: { three: { domElement: canvas } },
    scene: new Scene(),
    camera: {},
    scheduler: {
      idle: true,
      add: vi.fn(),
      remove: vi.fn(),
      requestRender: vi.fn(() => true),
      setIdle: vi.fn(() => () => undefined),
      onPhaseReset: vi.fn(() => () => undefined),
    },
    canvasSize: {
      get: () => [800, 400, 2],
      on: () => () => undefined,
    },
    getCursorInput: () => {
      sharedInput ??= new CursorInput({ element: canvas });

      return sharedInput;
    },
  } as unknown as ShaderContextValue;

  function Wrapper({ children }: { children: ReactNode }) {
    return <ShaderContext.Provider value={shaderContext}>{children}</ShaderContext.Provider>;
  }

  return { Wrapper };
}

/** The ray origin's uniform, in uv space, where v grows upward. */
const rayOrigin = () =>
  (vi.mocked(useAnimatablePoint).mock.results.at(-1)?.value as { value: Vector2 }).value;

describe('GodRays', () => {
  // A "cursor" point rests at its prop's own default while the pointer is
  // off the canvas. For GodRays that is just above the top edge, the same
  // origin the rays have with no center at all, not the canvas middle.
  it('rests a "cursor" center at its default origin above the top edge', () => {
    const scene = makeScene();

    render(<GodRays center="cursor" />, { wrapper: scene.Wrapper });

    expect(rayOrigin().x).toBe(0.5);
    expect(rayOrigin().y).toBeCloseTo(1.05, 6);
  });
});
