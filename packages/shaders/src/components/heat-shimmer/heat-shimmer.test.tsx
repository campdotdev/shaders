import { type ReactNode, StrictMode } from 'react';

import { render } from '@testing-library/react';
import { uv, vec4 } from 'three/tsl';
import {
  LinearFilter,
  type RenderTarget,
  RGBAFormat,
  UnsignedByteType,
  type WebGPURenderer,
} from 'three/webgpu';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import type { PrePass } from '../../engine.js';
import { HeatShimmer, type HeatShimmerProps } from '../../index.js';
import {
  type PostProcessTransform,
  type Resample,
  type Sampler,
  ShaderContext,
  type ShaderContextValue,
} from '../../react/context/shader-context.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import type { ResizeValue } from '../../react/hooks/use-resize/use-resize.js';
import { createSignal } from '../../react/internal/create-signal.js';
import type { SchedulerClient } from '../../runtime/frame-scheduler/frame-scheduler.js';

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function makeRenderer() {
  let boundTarget: RenderTarget | null = null;

  return {
    domElement: document.createElement('canvas'),
    getPixelRatio: () => 2,
    render: vi.fn(),
    setRenderTarget: vi.fn((target: RenderTarget | null) => {
      boundTarget = target;
    }),
    getRenderTarget: vi.fn(() => boundTarget),
    backend: { device: { limits: { maxTextureDimension2D: 8192 } } },
  } as unknown as WebGPURenderer;
}

function makeScene() {
  const clients: SchedulerClient[] = [];
  const resamples: Resample[] = [];
  const overlays: PostProcessTransform[] = [];
  const prePasses: PrePass[] = [];
  const removedPrePasses: PrePass[] = [];
  const unregisters = { resample: 0, overlay: 0 };
  const sizeListeners = new Set<(value: ResizeValue) => void>();
  let size: ResizeValue = [800, 400, 2];
  const renderer = makeRenderer();
  const scheduler = {
    idle: true,
    add: (client: SchedulerClient) => clients.push(client),
    remove: (client: SchedulerClient) => {
      const index = clients.indexOf(client);

      if (index >= 0) clients.splice(index, 1);
    },
    requestRender: vi.fn(() => true),
    setIdle: vi.fn(() => () => undefined),
    onPhaseReset: vi.fn(() => () => undefined),
  };
  const shaderContext = {
    renderer: { three: renderer },
    scene: {},
    camera: {},
    scheduler,
    registerOverlay: (transform: PostProcessTransform) => {
      overlays.push(transform);

      return () => {
        unregisters.overlay += 1;
      };
    },
    registerResample: (resample: Resample) => {
      resamples.push(resample);

      return () => {
        unregisters.resample += 1;
      };
    },
    registerPrePass: (prePass: PrePass) => {
      prePasses.push(prePass);

      return () => {
        removedPrePasses.push(prePass);
      };
    },
    canvasSize: {
      get: () => size,
      on: (_event: 'change', listener: (value: ResizeValue) => void) => {
        sizeListeners.add(listener);

        return () => {
          sizeListeners.delete(listener);
        };
      },
    },
  } as unknown as ShaderContextValue;

  function Wrapper({ children }: { children: ReactNode }) {
    return <ShaderContext.Provider value={shaderContext}>{children}</ShaderContext.Provider>;
  }

  const resizeCanvas = (next: ResizeValue) => {
    size = next;
    for (const listener of sizeListeners) listener(next);
  };

  const livePrePasses = () => prePasses.filter((prePass) => !removedPrePasses.includes(prePass));

  const tick = (delta: number) => {
    for (const client of [...clients]) client({ delta, elapsed: 0, now: 0 });
  };

  return {
    Wrapper,
    renderer,
    scheduler,
    tick,
    resamples,
    overlays,
    prePasses,
    unregisters,
    resizeCanvas,
    livePrePasses,
  };
}

function drawPrePass(renderer: WebGPURenderer, prePass: PrePass) {
  vi.mocked(renderer.setRenderTarget).mockClear();
  prePass();
  const [target] = vi.mocked(renderer.setRenderTarget).mock.calls[0] ?? [];

  if (!target) throw new Error('expected the pre-pass to bind a render target');

  return target.texture;
}

function onlyPrePass(scene: ReturnType<typeof makeScene>) {
  const live = scene.livePrePasses();

  expect(live).toHaveLength(1);

  return live[0]!;
}

function expectStableRegistrations(scene: ReturnType<typeof makeScene>) {
  expect(scene.resamples).toHaveLength(1);
  expect(scene.overlays).toHaveLength(0);
  expect(scene.unregisters).toEqual({ resample: 0, overlay: 0 });
  expect(scene.prePasses).toHaveLength(1);
  expect(scene.livePrePasses()).toHaveLength(1);
}

function makeSignal(initial: number) {
  let value = initial;
  const channel = createSignal<number>(() => value);

  return {
    signal: channel.signal,
    set(next: number) {
      value = next;
      for (const listener of channel.listeners) listener(next);
    },
  };
}

describe('HeatShimmer', () => {
  it('takes the shimmer and the band from the package root', () => {
    expectTypeOf<HeatShimmerProps>().toEqualTypeOf<{
      strength?: AnimatableProp<number>;
      scale?: AnimatableProp<number>;
      speed?: AnimatableProp<number>;
      band?: boolean;
      bandPosition?: AnimatableProp<number>;
      bandHeight?: AnimatableProp<number>;
      bandFeather?: AnimatableProp<number>;
    }>();
  });

  it('registers one resample and no color transform, and removes it on unmount', () => {
    const scene = makeScene();
    const { unmount } = render(<HeatShimmer />, { wrapper: scene.Wrapper });

    expectStableRegistrations(scene);

    unmount();
    expect(scene.unregisters).toEqual({ resample: 1, overlay: 0 });
  });

  it('samples the image beneath it once', () => {
    const scene = makeScene();
    let samples = 0;
    const sampleBeneath: Sampler = () => {
      samples += 1;

      return vec4(0, 0, 0, 1);
    };

    render(<HeatShimmer />, { wrapper: scene.Wrapper });
    scene.resamples[0]?.(sampleBeneath)(uv());

    expect(samples).toBe(1);
  });

  it('survives Strict Mode with one resample and no color transform', () => {
    const scene = makeScene();

    render(
      <StrictMode>
        <HeatShimmer />
      </StrictMode>,
      { wrapper: scene.Wrapper },
    );

    expect(scene.resamples.length - scene.unregisters.resample).toBe(1);
    expect(scene.overlays).toHaveLength(0);
  });

  it('changes its dials without registering again', () => {
    const scene = makeScene();
    const { rerender } = render(<HeatShimmer scale={12} strength={0.5} />, {
      wrapper: scene.Wrapper,
    });

    scene.scheduler.requestRender.mockClear();
    rerender(<HeatShimmer scale={4} strength={1} />);

    expectStableRegistrations(scene);
    expect(scene.scheduler.requestRender).toHaveBeenCalled();
  });

  it('changes its speed without registering again', () => {
    const scene = makeScene();
    const speed = makeSignal(1);
    const { rerender } = render(<HeatShimmer speed={1} />, { wrapper: scene.Wrapper });

    scene.tick(1 / 60);
    rerender(<HeatShimmer speed={-2} />);
    scene.tick(1 / 60);
    rerender(<HeatShimmer speed={speed.signal} />);
    speed.set(0.5);
    scene.tick(1 / 60);

    expectStableRegistrations(scene);
  });

  it('follows its dial signals without registering again', () => {
    const scene = makeScene();
    const strength = makeSignal(0.5);
    const scale = makeSignal(12);

    render(<HeatShimmer scale={scale.signal} strength={strength.signal} />, {
      wrapper: scene.Wrapper,
    });
    scene.scheduler.requestRender.mockClear();

    strength.set(1);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(1);
    scale.set(4);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(2);

    expectStableRegistrations(scene);
  });

  it('toggles the band without registering again, and repaints', () => {
    const scene = makeScene();
    const { rerender } = render(<HeatShimmer />, { wrapper: scene.Wrapper });

    scene.scheduler.requestRender.mockClear();
    rerender(<HeatShimmer band />);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(1);
    rerender(<HeatShimmer band={false} />);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(2);

    expectStableRegistrations(scene);
  });

  it('moves and reshapes the band without registering again', () => {
    const scene = makeScene();
    const bandPosition = makeSignal(0.5);
    const { rerender } = render(
      <HeatShimmer band bandFeather={0.5} bandHeight={0.3} bandPosition={bandPosition.signal} />,
      { wrapper: scene.Wrapper },
    );

    scene.scheduler.requestRender.mockClear();
    bandPosition.set(0.129);
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(1);
    rerender(
      <HeatShimmer band bandFeather={0} bandHeight={0.1} bandPosition={bandPosition.signal} />,
    );
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(3);

    expectStableRegistrations(scene);
  });

  it('votes animated at its defaults', () => {
    const scene = makeScene();

    render(<HeatShimmer />, { wrapper: scene.Wrapper });

    expect(scene.scheduler.setIdle).toHaveBeenCalledWith(false);
    expect(scene.scheduler.setIdle).not.toHaveBeenCalledWith(true);
  });

  it('votes idle at a strength of 0 or a speed of 0', () => {
    const offScene = makeScene();

    render(<HeatShimmer strength={0} />, { wrapper: offScene.Wrapper });
    expect(offScene.scheduler.setIdle).toHaveBeenCalledWith(true);
    expect(offScene.scheduler.setIdle).not.toHaveBeenCalledWith(false);

    const stillScene = makeScene();

    render(<HeatShimmer speed={0} />, { wrapper: stillScene.Wrapper });
    expect(stillScene.scheduler.setIdle).toHaveBeenCalledWith(true);
    expect(stillScene.scheduler.setIdle).not.toHaveBeenCalledWith(false);
  });

  it('does nothing outside a ShaderScene', () => {
    const strength = makeSignal(0.5);

    render(<HeatShimmer strength={strength.signal} />);

    expect(() => strength.set(1)).not.toThrow();
  });
});

describe('HeatShimmer shift texture', () => {
  it('draws the shift in one pre-pass, into an 8-bit four-channel texture it filters', () => {
    const scene = makeScene();
    const { unmount } = render(
      <StrictMode>
        <HeatShimmer />
      </StrictMode>,
      { wrapper: scene.Wrapper },
    );
    const shift = drawPrePass(scene.renderer, onlyPrePass(scene));

    expect(shift.type).toBe(UnsignedByteType);
    expect(shift.format).toBe(RGBAFormat);
    expect(shift.magFilter).toBe(LinearFilter);

    unmount();
    expect(scene.livePrePasses()).toHaveLength(0);
  });

  it('sizes the texture to a quarter of the canvas in device pixels on each side', () => {
    const scene = makeScene();

    render(<HeatShimmer />, { wrapper: scene.Wrapper });
    const shift = drawPrePass(scene.renderer, onlyPrePass(scene));

    expect([shift.image.width, shift.image.height]).toEqual([400, 200]);
  });

  it('follows a resize without registering again, and asks for a frame', () => {
    const scene = makeScene();

    render(<HeatShimmer />, { wrapper: scene.Wrapper });
    const prePass = onlyPrePass(scene);
    const before = drawPrePass(scene.renderer, prePass);

    scene.scheduler.requestRender.mockClear();
    scene.resizeCanvas([1700, 801, 2]);
    const after = drawPrePass(scene.renderer, prePass);

    expect(after).toBe(before);
    expect([after.image.width, after.image.height]).toEqual([850, 401]);
    expect(scene.scheduler.requestRender).toHaveBeenCalled();
    expectStableRegistrations(scene);
  });

  it('keeps at least one texel a side on a collapsed canvas', () => {
    const scene = makeScene();

    render(<HeatShimmer />, { wrapper: scene.Wrapper });
    scene.resizeCanvas([0, 0, 2]);
    const shift = drawPrePass(scene.renderer, onlyPrePass(scene));

    expect([shift.image.width, shift.image.height]).toEqual([1, 1]);
  });
});
