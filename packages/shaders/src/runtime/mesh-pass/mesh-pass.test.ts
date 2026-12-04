// Unit tests for the mesh pass, through a stub renderer: what the pass asks
// the renderer to draw and when, never what the texture holds. What it holds
// is the Ribbon's visual spec. Modelled on the texture pass's tests, which
// cover the target handling the two passes share.
import {
  Color,
  HalfFloatType,
  Mesh,
  OrthographicCamera,
  RedFormat,
  type RenderTarget,
  RGBAFormat,
  type Scene,
  UnsignedByteType,
  type WebGPURenderer,
} from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';

import { createMeshPass } from './mesh-pass.js';

interface StubOptions {
  /** WebGL2: whether EXT_color_buffer_float lets it render to float targets. */
  floatTargets?: boolean;
  /** Whether three has recorded a lost device. */
  deviceLost?: boolean;
}

/**
 * A WebGL2 renderer with a white, opaque clear color, so a test can see the
 * pass swap it out and put it back. `render` records the target and the
 * clear color it was called under.
 */
function makeRenderer({ floatTargets = true, deviceLost = false }: StubOptions = {}) {
  let boundTarget: RenderTarget | null = null;
  const clearColor = new Color(1, 1, 1);
  let clearAlpha = 1;
  const draws: Array<{ target: RenderTarget | null; clear: number; alpha: number; scene: Scene }> =
    [];

  const renderer = {
    render: vi.fn((scene: Scene) => {
      draws.push({ target: boundTarget, clear: clearColor.getHex(), alpha: clearAlpha, scene });
    }),
    setRenderTarget: vi.fn((target: RenderTarget | null) => {
      boundTarget = target;
    }),
    getRenderTarget: vi.fn(() => boundTarget),
    getClearColor: (into: Color) => into.copy(clearColor),
    getClearAlpha: () => clearAlpha,
    setClearColor: (color: Color, alpha = 1) => {
      clearColor.copy(color);
      clearAlpha = alpha;
    },
    _isDeviceLost: deviceLost,
    backend: {
      isWebGLBackend: true,
      extensions: { has: (name: string) => floatTargets && name === 'EXT_color_buffer_float' },
      gl: { MAX_TEXTURE_SIZE: 0x0d33, getParameter: () => 4096 },
    },
  };

  return { renderer: renderer as unknown as WebGPURenderer, draws, clearColor, stub: renderer };
}

const makeOptions = () => ({
  mesh: new Mesh(),
  camera: new OrthographicCamera(),
  type: HalfFloatType,
  format: RedFormat,
});

describe('createMeshPass', () => {
  it('gives its texture the requested type and format', () => {
    const pass = createMeshPass(makeRenderer().renderer, makeOptions());

    expect(pass.texture?.type).toBe(HalfFloatType);
    expect(pass.texture?.format).toBe(RedFormat);
  });

  it('holds four channels by default', () => {
    const { mesh, camera, type } = makeOptions();
    const pass = createMeshPass(makeRenderer().renderer, { mesh, camera, type });

    expect(pass.texture?.format).toBe(RGBAFormat);
  });

  // The Ribbon has no way to draw its strands without the pass, so where
  // the renderer can't draw into floats the pass draws into 8 bits instead
  // of going inert (ADR 0008).
  it('falls back to an 8-bit target where the renderer cannot draw into floats', () => {
    const pass = createMeshPass(makeRenderer({ floatTargets: false }).renderer, makeOptions());

    expect(pass.texture?.type).toBe(UnsignedByteType);
  });

  it('has no texture on a renderer that has already lost its device', () => {
    const { renderer, stub } = makeRenderer({ deviceLost: true });
    const pass = createMeshPass(renderer, makeOptions());

    pass.render();

    expect(pass.texture).toBeNull();
    expect(stub.render).not.toHaveBeenCalled();
  });
});

describe('render', () => {
  it('draws the mesh through the camera into its own target, then restores the bound target', () => {
    const { renderer, draws, stub } = makeRenderer();
    const options = makeOptions();
    const pass = createMeshPass(renderer, options);

    pass.render();

    expect(draws).toHaveLength(1);
    expect(draws[0]!.target?.texture).toBe(pass.texture);
    expect(draws[0]!.scene.children).toEqual([options.mesh]);
    expect(stub.render).toHaveBeenCalledWith(draws[0]!.scene, options.camera);
    expect(renderer.getRenderTarget()).toBeNull();
  });

  // Additive light sums from whatever the target was cleared to, so the
  // pass clears to nothing whatever clear color the scene uses.
  it('clears to transparent black for its draw, then restores the clear color', () => {
    const { renderer, draws, clearColor } = makeRenderer();
    const pass = createMeshPass(renderer, makeOptions());

    pass.render();

    expect(draws[0]).toMatchObject({ clear: 0x000000, alpha: 0 });
    expect(clearColor.getHex()).toBe(0xffffff);
    expect(renderer.getClearAlpha()).toBe(1);
  });

  it('goes inert when a draw throws, without rethrowing, and restores the clear color', () => {
    const { renderer, clearColor, stub } = makeRenderer();
    const pass = createMeshPass(renderer, makeOptions());
    // The pass target logs a throw with the device intact, as this one is.
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});

    stub.render.mockImplementationOnce(() => {
      throw new Error('draw failed');
    });

    expect(() => pass.render()).not.toThrow();
    expect(pass.texture).toBeNull();
    expect(clearColor.getHex()).toBe(0xffffff);
    expect(logError).toHaveBeenCalledTimes(1);
    logError.mockRestore();
  });
});

describe('resize', () => {
  it('resizes the same texture and marks it for update', () => {
    const pass = createMeshPass(makeRenderer().renderer, makeOptions());
    const texture = pass.texture;
    const version = texture?.version ?? 0;

    pass.resize(800, 400);

    expect(pass.texture).toBe(texture);
    expect([pass.width, pass.height]).toEqual([800, 400]);
    expect(texture?.version).toBeGreaterThan(version);
  });

  it('clamps each side to the longest the device allows', () => {
    const pass = createMeshPass(makeRenderer().renderer, makeOptions());

    pass.resize(10000, 400);

    expect([pass.width, pass.height]).toEqual([4096, 400]);
  });
});

describe('dispose', () => {
  it('releases the target and leaves the mesh to the caller', () => {
    const { renderer, stub } = makeRenderer();
    const options = makeOptions();
    const pass = createMeshPass(renderer, options);

    pass.dispose();
    pass.render();

    expect(pass.texture).toBeNull();
    expect(stub.render).not.toHaveBeenCalled();
    expect(options.mesh.parent).toBeNull();
  });
});
