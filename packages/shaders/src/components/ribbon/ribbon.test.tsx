import { type ReactNode, StrictMode } from 'react';

import { act, render } from '@testing-library/react';
import {
  type Color,
  HalfFloatType,
  type Mesh,
  type RenderTarget,
  RGBAFormat,
  Scene,
  UnsignedByteType,
  type WebGPURenderer,
} from 'three/webgpu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type PrePass, type SchedulerTick, setReducedMotionPolicy } from '../../engine.js';
import { ShaderContext, type ShaderContextValue } from '../../react/context/shader-context.js';
import type { ResizeValue } from '../../react/hooks/use-resize/use-resize.js';
import { Ribbon } from './ribbon.js';

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  setReducedMotionPolicy('auto');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

interface StubOptions {
  floatTargets?: boolean;
}

function makeRenderer({ floatTargets = true }: StubOptions = {}) {
  let boundTarget: RenderTarget | null = null;

  return {
    domElement: document.createElement('canvas'),
    render: vi.fn(),
    setRenderTarget: vi.fn((target: RenderTarget | null) => {
      boundTarget = target;
    }),
    getRenderTarget: vi.fn(() => boundTarget),
    getClearColor: (into: Color) => into.set(0x000000),
    getClearAlpha: () => 0,
    setClearColor: () => undefined,
    getPixelRatio: () => 2,
    getDrawingBufferSize: (target: { set: (x: number, y: number) => unknown }) =>
      target.set(1600, 800),
    backend: {
      isWebGLBackend: true,
      extensions: { has: (name: string) => floatTargets && name === 'EXT_color_buffer_float' },
      gl: { MAX_TEXTURE_SIZE: 0x0d33, getParameter: () => 4096 },
    },
  } as unknown as WebGPURenderer;
}

function makeScene(renderer: WebGPURenderer) {
  const scene = new Scene();
  const prePasses: PrePass[] = [];
  const removedPrePasses: PrePass[] = [];
  const sizeListeners = new Set<(value: ResizeValue) => void>();
  let size: ResizeValue = [800, 400, 2];
  const scheduler = {
    idle: true,
    add: vi.fn(),
    remove: vi.fn(),
    requestRender: vi.fn(() => true),
    setIdle: vi.fn(() => () => undefined),
    onPauseChange: vi.fn(() => () => undefined),
    onPhaseReset: vi.fn(() => () => undefined),
  };
  const shaderContext = {
    renderer: { three: renderer },
    scene,
    camera: {},
    scheduler,
    registerOverlay: () => () => undefined,
    registerResample: () => () => undefined,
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
    timeGpu: () => () => undefined,
  } as unknown as ShaderContextValue;

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <StrictMode>
        <ShaderContext.Provider value={shaderContext}>{children}</ShaderContext.Provider>
      </StrictMode>
    );
  }

  const resizeCanvas = (next: ResizeValue) => {
    size = next;
    for (const listener of sizeListeners) listener(next);
  };

  const livePrePasses = () => prePasses.filter((prePass) => !removedPrePasses.includes(prePass));

  return { Wrapper, scene, scheduler, livePrePasses, resizeCanvas };
}

function drawPrePass(renderer: WebGPURenderer, prePass: PrePass) {
  vi.mocked(renderer.setRenderTarget).mockClear();
  vi.mocked(renderer.render).mockClear();
  prePass();
  const [target] = vi.mocked(renderer.setRenderTarget).mock.calls[0] ?? [];
  const [drawn] = vi.mocked(renderer.render).mock.calls[0] ?? [];

  if (!target || !drawn) throw new Error('expected the pre-pass to draw into a render target');

  return { texture: target.texture, drawn };
}

const SAMPLE_COUNT = 361;
const strandsIn = (drawn: { children: unknown[] }) => {
  const mesh = drawn.children[0] as {
    geometry: { getAttribute: (name: string) => { count: number } };
  };

  return mesh.geometry.getAttribute('strandAlong').count / (SAMPLE_COUNT * 2);
};

describe('Ribbon', () => {
  it('draws its strands in one pre-pass, into a four-channel half-float texture', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);
    const { unmount } = render(<Ribbon />, { wrapper: scene.Wrapper });
    const live = scene.livePrePasses();

    expect(live).toHaveLength(1);
    const { texture, drawn } = drawPrePass(renderer, live[0]!);

    expect(texture.type).toBe(HalfFloatType);
    expect(texture.format).toBe(RGBAFormat);
    expect(strandsIn(drawn)).toBe(64);
    expect(scene.scene.children).toHaveLength(1);

    unmount();
    expect(scene.livePrePasses()).toHaveLength(0);
    expect(scene.scene.children).toHaveLength(0);
  });

  it('draws the empty orbs once when presses turn on, then skips them while idle', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);
    const { rerender } = render(<Ribbon />, { wrapper: scene.Wrapper });
    const prePass = scene.livePrePasses()[0]!;
    const strands = drawPrePass(renderer, prePass).drawn.children[0]!;

    expect(strands.children).toHaveLength(0);
    scene.scheduler.requestRender.mockClear();
    rerender(<Ribbon pressPulse />);
    expect(scene.scheduler.requestRender).toHaveBeenCalled();
    expect(scene.livePrePasses()).toEqual([prePass]);

    prePass();
    const orbs = strands.children[0];

    expect(orbs?.visible).toBe(true);
    prePass();
    expect(orbs?.visible).toBe(false);
  });

  it('sizes the texture to the canvas in device pixels, on every resize', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);

    render(<Ribbon />, { wrapper: scene.Wrapper });
    const [prePass] = scene.livePrePasses();

    expect(drawPrePass(renderer, prePass!).texture.image).toMatchObject({
      width: 1600,
      height: 800,
    });

    scene.resizeCanvas([500, 300, 2]);

    expect(drawPrePass(renderer, prePass!).texture.image).toMatchObject({
      width: 1000,
      height: 600,
    });
  });

  it('asks for a frame after it refits the texture', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);

    render(<Ribbon />, { wrapper: scene.Wrapper });
    scene.scheduler.requestRender.mockClear();
    scene.resizeCanvas([1200, 400, 2]);

    expect(scene.scheduler.requestRender).toHaveBeenCalled();
  });

  it('rebuilds the strand mesh when strandCount changes, and not when strandWidth does', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);
    const { rerender } = render(<Ribbon strandCount={8} />, { wrapper: scene.Wrapper });
    const first = scene.livePrePasses()[0]!;

    rerender(<Ribbon strandCount={8} strandWidth={6} />);
    expect(scene.livePrePasses()).toEqual([first]);

    rerender(<Ribbon strandCount={12} strandWidth={6} />);
    const live = scene.livePrePasses();

    expect(live).toHaveLength(1);
    expect(live[0]).not.toBe(first);
    expect(strandsIn(drawPrePass(renderer, live[0]!).drawn)).toBe(12);
  });

  it('keeps the strand mesh and the quad material when the colors or stripeCount change', () => {
    const scene = makeScene(makeRenderer());
    const { rerender } = render(<Ribbon colors={['#ff0000', '#0000ff']} stripeCount={2} />, {
      wrapper: scene.Wrapper,
    });
    const first = scene.livePrePasses()[0]!;
    const { material } = scene.scene.children[0] as Mesh;

    scene.scheduler.requestRender.mockClear();
    rerender(<Ribbon colors={['#00ff00', '#0000ff']} stripeCount={5} />);

    expect(scene.livePrePasses()).toEqual([first]);
    expect((scene.scene.children[0] as Mesh).material).toBe(material);
    expect(scene.scheduler.requestRender).toHaveBeenCalled();
  });

  it('keeps the same quad when the strand mesh rebuilds', () => {
    const scene = makeScene(makeRenderer());
    const { rerender } = render(<Ribbon strandCount={8} />, { wrapper: scene.Wrapper });
    const quad = scene.scene.children[0] as Mesh;
    const { material } = quad;

    rerender(<Ribbon strandCount={12} />);

    expect(scene.scene.children).toEqual([quad]);
    expect(quad.material).not.toBe(material);
  });

  it('builds a new quad material when the mode changes, on the same quad', () => {
    const scene = makeScene(makeRenderer());
    const { rerender } = render(<Ribbon mode="glow" />, { wrapper: scene.Wrapper });
    const quad = scene.scene.children[0] as Mesh;
    const { material } = quad;

    rerender(<Ribbon mode="ink" />);

    expect(scene.scene.children).toEqual([quad]);
    expect(quad.material).not.toBe(material);
  });
});

describe('Ribbon idle vote', () => {
  it('votes animated at its defaults', () => {
    const scene = makeScene(makeRenderer());

    render(<Ribbon />, { wrapper: scene.Wrapper });

    expect(scene.scheduler.setIdle).toHaveBeenLastCalledWith(false);
  });

  it('votes animated while either rate is not 0', () => {
    const scene = makeScene(makeRenderer());
    const { rerender } = render(<Ribbon intro={false} speed={0} twistRoll={0.1} />, {
      wrapper: scene.Wrapper,
    });

    expect(scene.scheduler.setIdle).toHaveBeenLastCalledWith(false);

    rerender(<Ribbon intro={false} speed={0.5} twistRoll={0} />);
    expect(scene.scheduler.setIdle).toHaveBeenLastCalledWith(false);
  });

  it('votes animated while the stripes drift', () => {
    const scene = makeScene(makeRenderer());

    render(<Ribbon intro={false} speed={0} stripeDrift={0.5} twistRoll={0} />, {
      wrapper: scene.Wrapper,
    });

    expect(scene.scheduler.setIdle).toHaveBeenLastCalledWith(false);
  });

  it('votes idle from the start when every rate is 0 and the intro is off', () => {
    setReducedMotionPolicy('off');
    const scene = makeScene(makeRenderer());

    render(<Ribbon intro={false} speed={0} stripeDrift={0} twistRoll={0} />, {
      wrapper: scene.Wrapper,
    });

    expect(scene.scheduler.setIdle).not.toHaveBeenCalledWith(false);
    expect(scene.scheduler.setIdle).toHaveBeenLastCalledWith(true);
  });
});

describe('Ribbon intro', () => {
  const still = { speed: 0, stripeDrift: 0, twistRoll: 0 } as const;

  const run = (scene: ReturnType<typeof makeScene>, seconds: number) => {
    for (let elapsed = 0; elapsed < seconds; elapsed += 0.05) {
      act(() => {
        for (const [client] of scene.scheduler.add.mock.calls) {
          (client as (tick: SchedulerTick) => void)({ delta: 0.05, elapsed: 0, now: 0 });
        }
      });
    }
  };

  it('votes animated while the intro plays, and idle once it lands', () => {
    setReducedMotionPolicy('off');
    const scene = makeScene(makeRenderer());

    render(<Ribbon {...still} />, { wrapper: scene.Wrapper });
    expect(scene.scheduler.setIdle, 'vote at mount').toHaveBeenLastCalledWith(false);

    run(scene, 0.5);
    expect(scene.scheduler.setIdle, 'vote half a second in').toHaveBeenLastCalledWith(false);

    run(scene, 10);
    expect(scene.scheduler.setIdle, 'vote once the intro lands').toHaveBeenLastCalledWith(true);

    scene.scheduler.requestRender.mockClear();
    run(scene, 0.05);
    expect(scene.scheduler.requestRender, 'frames after the intro lands').not.toHaveBeenCalled();
  });

  it('does not replay the intro on a prop change', () => {
    setReducedMotionPolicy('off');
    const scene = makeScene(makeRenderer());
    const { rerender } = render(<Ribbon {...still} />, { wrapper: scene.Wrapper });

    run(scene, 10);
    rerender(<Ribbon {...still} width={0.4} />);
    rerender(<Ribbon {...still} intro={false} width={0.4} />);
    rerender(<Ribbon {...still} strandCount={12} width={0.4} />);

    scene.scheduler.requestRender.mockClear();
    run(scene, 0.05);
    expect(scene.scheduler.setIdle).toHaveBeenLastCalledWith(true);
    expect(scene.scheduler.requestRender).not.toHaveBeenCalled();
  });

  it('carries the intro on through a strand rebuild', () => {
    setReducedMotionPolicy('off');
    const scene = makeScene(makeRenderer());
    const { rerender } = render(<Ribbon {...still} />, { wrapper: scene.Wrapper });

    run(scene, 1);
    rerender(<Ribbon {...still} mode="ink" strandCount={12} />);
    expect(scene.scheduler.setIdle, 'vote after the rebuild').toHaveBeenLastCalledWith(false);

    run(scene, 1);
    expect(scene.scheduler.setIdle, 'vote two seconds in').toHaveBeenLastCalledWith(true);
  });

  it.each(['slow', 'paused'] as const)('skips the intro under the %s policy', (policy) => {
    setReducedMotionPolicy(policy);
    const scene = makeScene(makeRenderer());

    render(<Ribbon {...still} />, { wrapper: scene.Wrapper });

    expect(scene.scheduler.setIdle).not.toHaveBeenCalledWith(false);
    expect(scene.scheduler.setIdle).toHaveBeenLastCalledWith(true);
  });
});

describe('Ribbon without half-float targets', () => {
  it('still draws its strands, into an 8-bit texture', () => {
    const renderer = makeRenderer({ floatTargets: false });
    const scene = makeScene(renderer);

    render(<Ribbon />, { wrapper: scene.Wrapper });
    const live = scene.livePrePasses();

    expect(live).toHaveLength(1);
    expect(drawPrePass(renderer, live[0]!).texture.type).toBe(UnsignedByteType);
    expect(scene.scene.children).toHaveLength(1);
  });
});
