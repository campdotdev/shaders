import { type ReactNode, StrictMode } from 'react';

import { render } from '@testing-library/react';
import { type RenderTarget, Scene, type Texture, type WebGPURenderer } from 'three/webgpu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PrePass, SchedulerTick } from '../../engine.js';
import { ShaderContext, type ShaderContextValue } from '../../react/context/shader-context.js';
import { LiquidGradient } from './liquid-gradient.js';

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

interface StubOptions {
  floatTargets?: boolean;
}

function makeRenderer({ floatTargets = true }: StubOptions = {}) {
  let boundTarget: RenderTarget | null = null;

  return {
    render: vi.fn(),
    setRenderTarget: vi.fn((target: RenderTarget | null) => {
      boundTarget = target;
    }),
    getRenderTarget: vi.fn(() => boundTarget),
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
  const clients = new Set<(tick: SchedulerTick) => void>();
  const scheduler = {
    idle: true,
    add: vi.fn((client: (tick: SchedulerTick) => void) => {
      clients.add(client);
    }),
    remove: vi.fn((client: (tick: SchedulerTick) => void) => {
      clients.delete(client);
    }),
    requestRender: vi.fn(() => true),
    setIdle: vi.fn(() => () => undefined),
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
      get: () => [800, 400, 2],
      on: () => () => undefined,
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

  const tick = (delta: number) => {
    for (const client of clients) client({ delta, elapsed: delta } as SchedulerTick);
  };

  const livePrePasses = () => prePasses.filter((prePass) => !removedPrePasses.includes(prePass));

  return { Wrapper, scene, tick, livePrePasses };
}

function drawPrePass(renderer: WebGPURenderer, prePass: PrePass): Texture[] {
  vi.mocked(renderer.setRenderTarget).mockClear();
  prePass();

  return vi
    .mocked(renderer.setRenderTarget)
    .mock.calls.flatMap(([target]) => (target ? [target.texture] : []));
}

const PASS_BY_SIZE: Record<string, string> = {
  '257x257': 'flow',
  '1025x1025': 'paint',
  '1024x1': 'ramp',
  '1x1': 'average',
};

function drawFirstFrame(renderer: WebGPURenderer, live: PrePass[]) {
  const passes: Record<string, PrePass> = {};

  for (const prePass of live) {
    const [drawn] = drawPrePass(renderer, prePass);

    if (!drawn) throw new Error('expected every pre-pass to draw on the first frame');
    const name = PASS_BY_SIZE[`${drawn.image.width}x${drawn.image.height}`];

    if (!name) throw new Error('expected a texture the size of a known pass');
    passes[name] = prePass;
  }

  return passes;
}

function drawCounts(renderer: WebGPURenderer, passes: Record<string, PrePass>) {
  return Object.fromEntries(
    Object.entries(passes).map(([name, prePass]) => [name, drawPrePass(renderer, prePass).length]),
  );
}

describe('LiquidGradient with half-float targets', () => {
  it('registers one pre-pass each for the flow, the paint, the ramp, and the average', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);
    const { unmount } = render(<LiquidGradient />, { wrapper: scene.Wrapper });
    const live = scene.livePrePasses();

    expect(live).toHaveLength(4);
    expect(Object.keys(drawFirstFrame(renderer, live)).sort()).toEqual([
      'average',
      'flow',
      'paint',
      'ramp',
    ]);
    expect(scene.scene.children).toHaveLength(1);

    unmount();
    expect(scene.livePrePasses()).toHaveLength(0);
    expect(scene.scene.children).toHaveLength(0);
  });

  it('skips every draw while nothing a texture depends on has changed', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);

    render(<LiquidGradient speed={0} />, { wrapper: scene.Wrapper });
    const passes = drawFirstFrame(renderer, scene.livePrePasses());

    expect(drawCounts(renderer, passes)).toEqual({ flow: 0, paint: 0, ramp: 0, average: 0 });
  });

  it('redraws the flow and the paint once when the seed changes', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);
    const { rerender } = render(<LiquidGradient speed={0} />, { wrapper: scene.Wrapper });
    const passes = drawFirstFrame(renderer, scene.livePrePasses());

    rerender(<LiquidGradient seed={3} speed={0} />);

    expect(drawCounts(renderer, passes)).toEqual({ flow: 1, paint: 1, ramp: 0, average: 0 });
    expect(drawCounts(renderer, passes)).toEqual({ flow: 0, paint: 0, ramp: 0, average: 0 });
  });

  it('redraws only the average once when softness changes', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);
    const { rerender } = render(<LiquidGradient speed={0} />, { wrapper: scene.Wrapper });
    const passes = drawFirstFrame(renderer, scene.livePrePasses());

    rerender(<LiquidGradient softness={0.5} speed={0} />);

    expect(drawCounts(renderer, passes)).toEqual({ flow: 0, paint: 0, ramp: 0, average: 1 });
    expect(drawCounts(renderer, passes)).toEqual({ flow: 0, paint: 0, ramp: 0, average: 0 });
  });

  it('redraws only the ramp and the average once when a color changes', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);
    const blue = { color: '#0000ff' };
    const { rerender } = render(<LiquidGradient speed={0} stops={[{ color: '#ff0000' }, blue]} />, {
      wrapper: scene.Wrapper,
    });
    const passes = drawFirstFrame(renderer, scene.livePrePasses());

    rerender(<LiquidGradient speed={0} stops={[{ color: '#00ff00' }, blue]} />);

    expect(drawCounts(renderer, passes)).toEqual({ flow: 0, paint: 0, ramp: 1, average: 1 });
    expect(drawCounts(renderer, passes)).toEqual({ flow: 0, paint: 0, ramp: 0, average: 0 });
  });

  it('redraws only the flow on each frame the flow moves', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);

    render(<LiquidGradient speed={0.15} />, { wrapper: scene.Wrapper });
    const passes = drawFirstFrame(renderer, scene.livePrePasses());

    scene.tick(1 / 60);
    expect(drawCounts(renderer, passes)).toEqual({ flow: 1, paint: 0, ramp: 0, average: 0 });

    scene.tick(1 / 60);
    expect(drawCounts(renderer, passes)).toEqual({ flow: 1, paint: 0, ramp: 0, average: 0 });
  });
});

describe('LiquidGradient without half-float targets', () => {
  it('registers no pre-pass and still draws its mesh', () => {
    const renderer = makeRenderer({ floatTargets: false });
    const scene = makeScene(renderer);

    render(<LiquidGradient />, { wrapper: scene.Wrapper });

    expect(scene.livePrePasses()).toHaveLength(0);
    expect(scene.scene.children).toHaveLength(1);
  });
});
