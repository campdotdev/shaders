import type { ReactNode } from 'react';

import { render } from '@testing-library/react';
import { Scene, type Vector2 } from 'three/webgpu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CursorInput } from '../../engine.js';
import { GodRays } from '../../index.js';
import { ShaderContext, type ShaderContextValue } from '../../react/context/shader-context.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';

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

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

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

const rayOrigin = () =>
  (vi.mocked(useAnimatablePoint).mock.results.at(-1)?.value as { value: Vector2 }).value;

describe('GodRays', () => {
  it('rests a "cursor" center at its default origin above the top edge', () => {
    const scene = makeScene();

    render(<GodRays center="cursor" />, { wrapper: scene.Wrapper });

    expect(rayOrigin().x).toBe(0.5);
    expect(rayOrigin().y).toBeCloseTo(1.05, 6);
  });
});
