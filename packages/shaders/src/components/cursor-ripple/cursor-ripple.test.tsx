import { type ReactNode, StrictMode } from 'react';

import { act, render } from '@testing-library/react';
import { texture } from 'three/tsl';
import type { RenderTarget, WebGPURenderer } from 'three/webgpu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createWaveField,
  CursorInput,
  type PrePass,
  setReducedMotionPolicy,
  type StrokePoint,
} from '../../engine.js';
import {
  type PostProcessTransform,
  type Resample,
  ShaderContext,
  type ShaderContextValue,
  type Slot,
} from '../../react/context/shader-context.js';
import { useResample } from '../../react/hooks/use-resample/use-resample.js';
import type { SchedulerClient } from '../../runtime/frame-scheduler/frame-scheduler.js';
import { CursorRipple } from './cursor-ripple.js';
import { CursorRippleShader } from './shader.js';

vi.mock('three/tsl', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three/tsl')>();

  return { ...actual, texture: vi.fn(actual.texture) };
});

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  setReducedMotionPolicy('auto');
});

interface StubOptions {
  floatTargets?: boolean;
}

function makeRenderer({ floatTargets = true }: StubOptions = {}) {
  let boundTarget: RenderTarget | null = null;
  const canvas = document.createElement('canvas');

  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000 }) as DOMRect;

  return {
    domElement: canvas,
    getSize: (target: { set: (x: number, y: number) => unknown }) => target.set(1280, 720),
    render: vi.fn(),
    setRenderTarget: vi.fn((target: RenderTarget | null) => {
      boundTarget = target;
    }),
    getRenderTarget: vi.fn(() => boundTarget),
    getPixelRatio: () => 1,
    backend: {
      isWebGLBackend: true,
      extensions: { has: (name: string) => floatTargets && name === 'EXT_color_buffer_float' },
    },
  } as unknown as WebGPURenderer;
}

function makeScene(
  renderer: WebGPURenderer,
  {
    scrollPush = false,
    strokeAt = null,
  }: { scrollPush?: boolean; strokeAt?: StrokePoint | null } = {},
) {
  const clients: SchedulerClient[] = [];
  const prePasses: PrePass[] = [];
  const resamples: Resample[] = [];
  const resampleSlots: Array<Slot | undefined> = [];
  const overlays: PostProcessTransform[] = [];
  const unregisters = { uv: 0, overlay: 0 };
  const live = () => ({
    uv: resamples.length - unregisters.uv,
    overlay: overlays.length - unregisters.overlay,
  });
  const scheduler = {
    idle: true,
    add: (client: SchedulerClient) => clients.push(client),
    remove: (client: SchedulerClient) => {
      const index = clients.indexOf(client);

      if (index >= 0) clients.splice(index, 1);
    },
    requestRender: vi.fn(() => true),
    setIdle: vi.fn(() => () => undefined),
  };
  let sharedInput: CursorInput | null = null;
  const shaderContext = {
    renderer: { three: renderer },
    scene: {},
    camera: {},
    scheduler,
    registerPrePass: (prePass: PrePass) => {
      prePasses.push(prePass);

      return () => {
        const index = prePasses.indexOf(prePass);

        if (index >= 0) prePasses.splice(index, 1);
      };
    },
    registerOverlay: (transform: PostProcessTransform) => {
      overlays.push(transform);

      return () => {
        unregisters.overlay += 1;
      };
    },
    registerResample: (resample: Resample, slot?: Slot) => {
      resamples.push(resample);
      resampleSlots.push(slot);

      return () => {
        unregisters.uv += 1;
      };
    },
    getCursorInput: () => {
      if (sharedInput) return sharedInput;
      const input = new CursorInput({ element: renderer.domElement });

      sharedInput = input;
      input.setScrollPush(scrollPush);
      input.setStrokePoint(strokeAt);
      if (scrollPush || strokeAt) clients.push(({ delta }) => input.tick(delta));

      return input;
    },
  } as unknown as ShaderContextValue;

  function Wrapper({ children }: { children: ReactNode }) {
    return <ShaderContext.Provider value={shaderContext}>{children}</ShaderContext.Provider>;
  }

  const draw = () => {
    for (const prePass of [...prePasses]) prePass();
  };
  const tick = (delta = 1 / 60) => {
    draw();
    for (const client of [...clients]) client({ delta, elapsed: 0, now: 0 });
  };

  return { Wrapper, scheduler, resamples, resampleSlots, overlays, unregisters, live, draw, tick };
}

const fireMoveOnWindow = (clientX: number, clientY: number) => {
  window.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY, bubbles: true }));
};

describe('CursorRipple with a live field', () => {
  it('requests a redraw as soon as a resize replaces the field texture', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);
    const field = createWaveField(renderer, 1280, 720);
    const { unmount } = render(<CursorRippleShader field={field} refraction={0.1} shine={0.4} />, {
      wrapper: scene.Wrapper,
    });

    scene.scheduler.requestRender.mockClear();
    field.resize(640, 360);

    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(1);
    unmount();
    field.dispose();
  });

  it('registers one base-pass warp and one overlay, and unregisters both on unmount', () => {
    const scene = makeScene(makeRenderer());
    const { unmount } = render(<CursorRipple />, { wrapper: scene.Wrapper });

    expect(scene.live()).toEqual({ uv: 1, overlay: 1 });

    unmount();
    expect(scene.live()).toEqual({ uv: 0, overlay: 0 });
  });

  it('stacks where it is mounted, and keeps its place once its field arrives', () => {
    const scene = makeScene(makeRenderer());
    const after: Resample = (sampleBeneath) => sampleBeneath;

    function EffectAfter() {
      useResample(after, []);

      return null;
    }

    render(
      <>
        <CursorRipple />
        <EffectAfter />
      </>,
      { wrapper: scene.Wrapper },
    );

    expect(scene.resamples.indexOf(after)).toBe(1);
    expect(scene.resamples).toHaveLength(3);
    expect(scene.resampleSlots[2]).toBe(scene.resampleSlots[0]);
  });

  it('votes the scene static', () => {
    const scene = makeScene(makeRenderer());

    render(<CursorRipple />, { wrapper: scene.Wrapper });

    expect(scene.scheduler.setIdle).toHaveBeenCalledWith(true);
  });

  it('gives each of two instances its own field', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);

    render(
      <>
        <CursorRipple />
        <CursorRipple />
      </>,
      { wrapper: scene.Wrapper },
    );

    expect(scene.live()).toEqual({ uv: 2, overlay: 2 });

    fireMoveOnWindow(100, 100);
    scene.tick();
    fireMoveOnWindow(300, 100);
    scene.tick();

    expect(renderer.render).toHaveBeenCalledTimes(2 * 3);
  });

  it('survives Strict Mode without a second warp or overlay', () => {
    const scene = makeScene(makeRenderer());

    render(
      <StrictMode>
        <CursorRipple />
      </StrictMode>,
      { wrapper: scene.Wrapper },
    );

    expect(scene.live()).toEqual({ uv: 1, overlay: 1 });
  });

  it('keeps stepping and requesting frames after the pointer stops, until the water rests', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);

    render(<CursorRipple />, { wrapper: scene.Wrapper });
    fireMoveOnWindow(100, 100);
    scene.tick();
    fireMoveOnWindow(300, 100);
    scene.tick();
    const drawsAfterDrag = vi.mocked(renderer.render).mock.calls.length;

    expect(drawsAfterDrag).toBeGreaterThan(0);
    scene.scheduler.requestRender.mockClear();

    scene.tick();
    expect(vi.mocked(renderer.render).mock.calls.length).toBeGreaterThan(drawsAfterDrag);
    expect(scene.scheduler.requestRender).toHaveBeenCalled();
  });

  it('draws the target the last pass wrote, after a frame of odd passes', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);

    vi.mocked(texture).mockClear();
    render(<CursorRipple />, { wrapper: scene.Wrapper });
    const built = vi.mocked(texture).mock.results.at(-1);

    if (built?.type !== 'return') throw new Error('The ripple built no texture node');
    const fieldTexture = built.value;

    fireMoveOnWindow(100, 100);
    scene.tick();
    fireMoveOnWindow(300, 100);
    vi.mocked(renderer.render).mockClear();
    vi.mocked(renderer.setRenderTarget).mockClear();
    scene.tick();

    expect(vi.mocked(renderer.render).mock.calls.length % 2).toBe(1);
    const written = vi
      .mocked(renderer.setRenderTarget)
      .mock.calls.flatMap(([target]) => (target ? [target] : []));

    scene.draw();
    expect(fieldTexture.value).toBe(written.at(-1)?.texture);
  });

  it('stops requesting frames within a second of the drag at the default decay', () => {
    const scene = makeScene(makeRenderer());

    render(<CursorRipple />, { wrapper: scene.Wrapper });
    fireMoveOnWindow(100, 100);
    scene.tick();
    fireMoveOnWindow(300, 100);
    scene.tick();
    expect(scene.scheduler.requestRender).toHaveBeenCalled();
    for (let frame = 0; frame < 60; frame += 1) scene.tick();
    scene.scheduler.requestRender.mockClear();

    scene.tick();
    expect(scene.scheduler.requestRender).not.toHaveBeenCalled();
  });

  it('draws nothing under the paused reduced-motion policy', () => {
    setReducedMotionPolicy('paused');
    const renderer = makeRenderer();
    const scene = makeScene(renderer);

    render(<CursorRipple />, { wrapper: scene.Wrapper });
    fireMoveOnWindow(100, 100);
    scene.tick();
    fireMoveOnWindow(300, 100);
    scene.tick();

    expect(renderer.render).not.toHaveBeenCalled();
  });
});

describe('CursorRipple and reduced motion mid-session', () => {
  it('draws the flattened water once, then lets the scene park', () => {
    const scene = makeScene(makeRenderer());

    render(<CursorRipple decay={0} />, { wrapper: scene.Wrapper });
    fireMoveOnWindow(100, 100);
    scene.tick();
    fireMoveOnWindow(300, 100);
    for (let frame = 0; frame < 30; frame += 1) scene.tick();

    setReducedMotionPolicy('paused');
    scene.scheduler.requestRender.mockClear();
    scene.tick();
    expect(scene.scheduler.requestRender).toHaveBeenCalledTimes(1);

    scene.scheduler.requestRender.mockClear();
    scene.tick();
    expect(scene.scheduler.requestRender).not.toHaveBeenCalled();
  });

  it('clears and stops requesting frames when the policy switches to paused', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);

    render(<CursorRipple />, { wrapper: scene.Wrapper });
    fireMoveOnWindow(100, 100);
    scene.tick();
    fireMoveOnWindow(300, 100);
    scene.tick();
    expect(scene.scheduler.requestRender).toHaveBeenCalled();

    setReducedMotionPolicy('paused');
    for (let frame = 0; frame < 30; frame += 1) scene.tick();
    const drawsWhilePaused = vi.mocked(renderer.render).mock.calls.length;

    scene.scheduler.requestRender.mockClear();
    scene.tick();

    expect(scene.scheduler.requestRender).not.toHaveBeenCalled();
    expect(renderer.render).toHaveBeenCalledTimes(drawsWhilePaused);
  });

  it('runs fewer substeps under the slow policy', () => {
    const drawsFor = (policy: 'off' | 'slow') => {
      setReducedMotionPolicy(policy);
      const renderer = makeRenderer();
      const scene = makeScene(renderer);
      const { unmount } = render(<CursorRipple />, { wrapper: scene.Wrapper });

      fireMoveOnWindow(100, 100);
      scene.tick();
      fireMoveOnWindow(300, 100);
      for (let frame = 0; frame < 10; frame += 1) scene.tick();
      unmount();

      return vi.mocked(renderer.render).mock.calls.length;
    };

    expect(drawsFor('slow')).toBeLessThan(drawsFor('off'));
  });
});

describe('CursorRipple props', () => {
  it('re-registers nothing when refraction or shine change', () => {
    const scene = makeScene(makeRenderer());
    const { rerender } = render(<CursorRipple refraction={0.1} shine={0.4} />, {
      wrapper: scene.Wrapper,
    });
    const resamplesBefore = scene.resamples.length;
    const overlaysBefore = scene.overlays.length;
    const unregistersBefore = { ...scene.unregisters };

    rerender(<CursorRipple refraction={0.3} shine={0.9} />);

    expect(scene.resamples).toHaveLength(resamplesBefore);
    expect(scene.overlays).toHaveLength(overlaysBefore);
    expect(scene.unregisters).toEqual(unregistersBefore);
  });
});

describe('CursorRipple with an inert field', () => {
  it('leaves nothing registered, never throws, and warns once', () => {
    const renderer = makeRenderer({ floatTargets: false });
    const scene = makeScene(renderer);

    expect(() => {
      render(
        <>
          <CursorRipple />
          <CursorRipple />
        </>,
        { wrapper: scene.Wrapper },
      );
      fireMoveOnWindow(100, 100);
      scene.tick();
      fireMoveOnWindow(300, 100);
      scene.tick();
    }).not.toThrow();

    expect(scene.live()).toEqual({ uv: 0, overlay: 0 });
    expect(renderer.render).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(vi.mocked(console.warn).mock.calls[0]?.[0]).toContain('[CursorRipple]');
  });

  it('unregisters the shader when a running field loses its device', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);

    render(<CursorRipple />, { wrapper: scene.Wrapper });
    expect(scene.live()).toEqual({ uv: 1, overlay: 1 });

    (renderer as unknown as { _isDeviceLost: boolean })._isDeviceLost = true;
    act(() => scene.tick());

    expect(scene.live()).toEqual({ uv: 0, overlay: 0 });
  });
});

describe('CursorRipple and scroll push', () => {
  const touchDown = (canvas: HTMLCanvasElement) => {
    const touch = new Touch({ identifier: 1, target: canvas, clientX: 500, clientY: 500 });

    act(() => {
      canvas.dispatchEvent(
        new TouchEvent('touchstart', { touches: [touch], changedTouches: [touch], bubbles: true }),
      );
    });
  };

  const makeScrollableRenderer = () => {
    const renderer = makeRenderer();
    const canvas = renderer.domElement;
    let top = 0;

    canvas.getBoundingClientRect = () => ({ left: 0, top, width: 1000, height: 1000 }) as DOMRect;

    return {
      renderer,
      canvas,
      scrollTo: (next: number) => {
        top = next;
      },
    };
  };

  it('stirs the water when a touch scrolls the page over it', () => {
    const { renderer, canvas, scrollTo } = makeScrollableRenderer();
    const scene = makeScene(renderer, { scrollPush: true });

    render(<CursorRipple />, { wrapper: scene.Wrapper });
    touchDown(canvas);
    scene.tick();
    scrollTo(-30);
    scene.tick();

    expect(renderer.render).toHaveBeenCalled();
  });

  it('leaves the water still under the same touch without scroll push', () => {
    const { renderer, canvas, scrollTo } = makeScrollableRenderer();
    const scene = makeScene(renderer);

    render(<CursorRipple />, { wrapper: scene.Wrapper });
    touchDown(canvas);
    scene.tick();
    scrollTo(-30);
    scene.tick();

    expect(renderer.render).not.toHaveBeenCalled();
  });
});

describe('CursorRipple and scripted strokes', () => {
  const createPoint = (initial: readonly [number, number]) => {
    let value = initial;

    return {
      get: () => value,
      on: () => () => undefined,
      set: (next: readonly [number, number]) => {
        value = next;
      },
    };
  };

  it('stirs the water along a scripted stroke, with no pointer', () => {
    const renderer = makeRenderer();
    const point = createPoint([0.2, 0.5]);
    const scene = makeScene(renderer, { strokeAt: point });

    render(<CursorRipple />, { wrapper: scene.Wrapper });
    scene.tick();
    point.set([0.4, 0.5]);
    scene.tick();

    expect(renderer.render).toHaveBeenCalled();
  });

  it('leaves the water still under a scroll push while a scripted stroke is attached', () => {
    const renderer = makeRenderer();
    const canvas = renderer.domElement;
    let top = 0;

    canvas.getBoundingClientRect = () => ({ left: 0, top, width: 1000, height: 1000 }) as DOMRect;
    const scene = makeScene(renderer, { scrollPush: true, strokeAt: createPoint([0.2, 0.5]) });
    const touch = new Touch({ identifier: 1, target: canvas, clientX: 500, clientY: 500 });

    render(<CursorRipple />, { wrapper: scene.Wrapper });
    act(() => {
      canvas.dispatchEvent(
        new TouchEvent('touchstart', { touches: [touch], changedTouches: [touch], bubbles: true }),
      );
    });
    scene.tick();
    top = -30;
    scene.tick();

    expect(renderer.render).not.toHaveBeenCalled();
  });

  it('leaves the water still under the mouse while a scripted stroke is attached', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer, { strokeAt: createPoint([0.2, 0.5]) });

    render(<CursorRipple />, { wrapper: scene.Wrapper });
    fireMoveOnWindow(100, 100);
    scene.tick();
    fireMoveOnWindow(300, 100);
    scene.tick();

    expect(renderer.render).not.toHaveBeenCalled();
  });
});
