import { type ReactNode, StrictMode } from 'react';

import { render } from '@testing-library/react';
import {
  HalfFloatType,
  RedFormat,
  type RenderTarget,
  Scene,
  type WebGPURenderer,
} from 'three/webgpu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PrePass } from '../../engine.js';
import { ShaderContext, type ShaderContextValue } from '../../react/context/shader-context.js';
import type { ResizeValue } from '../../react/hooks/use-resize/use-resize.js';
import { Aurora } from './aurora.js';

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
  const sizeListeners = new Set<(value: ResizeValue) => void>();
  let size: ResizeValue = [800, 400, 2];
  const scheduler = {
    idle: true,
    add: vi.fn(),
    remove: vi.fn(),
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
  prePass();
  const [target] = vi.mocked(renderer.setRenderTarget).mock.calls[0] ?? [];

  if (!target) throw new Error('expected the pre-pass to bind a render target');

  return target.texture;
}

function findFieldPass(renderer: WebGPURenderer, prePasses: PrePass[]) {
  const fieldPass = prePasses.at(-1);

  if (!fieldPass || drawPrePass(renderer, fieldPass).format !== RedFormat)
    throw new Error('expected the field pass to run last');

  return fieldPass;
}

const texelCount = (texture: { image: { width: number; height: number } }) =>
  texture.image.width * texture.image.height;

describe('Aurora with a field pass', () => {
  it('draws its field in one pre-pass beside the palette, into a one-channel half-float texture', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);
    const { unmount } = render(<Aurora />, { wrapper: scene.Wrapper });
    const live = scene.livePrePasses();

    expect(live).toHaveLength(2);
    const field = drawPrePass(renderer, findFieldPass(renderer, live));

    expect(field.type).toBe(HalfFloatType);
    expect(field.format).toBe(RedFormat);
    expect(scene.scene.children).toHaveLength(1);

    unmount();
    expect(scene.livePrePasses()).toHaveLength(0);
    expect(scene.scene.children).toHaveLength(0);
  });

  it('sizes the field texture from the canvas size and the pixel ratio on every resize', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);

    render(<Aurora />, { wrapper: scene.Wrapper });
    const fieldPass = findFieldPass(renderer, scene.livePrePasses());
    const before = texelCount(drawPrePass(renderer, fieldPass));

    scene.resizeCanvas([1600, 800, 2]);
    const after = texelCount(drawPrePass(renderer, fieldPass));

    expect(after / before).toBeCloseTo(4, 1);
  });

  it('draws its palette once, and again only after a color changes', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);
    const blue = { color: '#0000ff' };
    const { rerender } = render(<Aurora stops={[{ color: '#ff0000' }, blue]} />, {
      wrapper: scene.Wrapper,
    });
    const [palettePass] = scene.livePrePasses();
    const drawsPalette = () => {
      vi.mocked(renderer.setRenderTarget).mockClear();
      palettePass!();

      return vi.mocked(renderer.setRenderTarget).mock.calls.length > 0;
    };

    expect(drawsPalette()).toBe(true);
    expect(drawsPalette()).toBe(false);

    rerender(<Aurora stops={[{ color: '#00ff00' }, blue]} />);
    expect(scene.livePrePasses()[0]).toBe(palettePass);
    expect(drawsPalette()).toBe(true);
    expect(drawsPalette()).toBe(false);
  });

  it('asks for a frame after it refits the field', () => {
    const renderer = makeRenderer();
    const scene = makeScene(renderer);

    render(<Aurora />, { wrapper: scene.Wrapper });
    scene.scheduler.requestRender.mockClear();
    scene.resizeCanvas([1200, 400, 2]);

    expect(scene.scheduler.requestRender).toHaveBeenCalled();
  });
});

describe('Aurora without half-float targets', () => {
  it('registers no pre-pass and still draws its mesh', () => {
    const renderer = makeRenderer({ floatTargets: false });
    const scene = makeScene(renderer);

    render(<Aurora />, { wrapper: scene.Wrapper });

    expect(scene.livePrePasses()).toHaveLength(0);
    expect(scene.scene.children).toHaveLength(1);
  });
});
