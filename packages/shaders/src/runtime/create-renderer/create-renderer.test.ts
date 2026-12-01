import { WebGPURenderer } from 'three/webgpu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createRenderer } from './create-renderer.js';

// init() is the one step that needs a GPU device. The rest of what
// createRenderer asks of three runs on the renderer object alone, so the
// tests skip init and read the settings three resolved from the options.
beforeEach(() => {
  vi.spyOn(WebGPURenderer.prototype, 'init').mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function canvasOfSize(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');

  Object.defineProperty(canvas, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(canvas, 'clientHeight', { configurable: true, value: height });

  return canvas;
}

describe('createRenderer', () => {
  it('keeps one sample and no depth value per pixel by default', async () => {
    const { three } = await createRenderer(document.createElement('canvas'));

    expect(three.samples).toBe(0);
    expect(three.depth).toBe(false);
  });

  it('turns MSAA back on when the caller asks for antialias', async () => {
    const { three } = await createRenderer(document.createElement('canvas'), { antialias: true });

    expect(three.samples).toBe(4);
  });

  it('gives the canvas a depth buffer when the caller asks for depth', async () => {
    const { three } = await createRenderer(document.createElement('canvas'), { depth: true });

    expect(three.depth).toBe(true);
  });

  // A window dragged to a display with another scale, or a page zoom,
  // changes devicePixelRatio after the renderer exists. A renderer that kept
  // its first ratio would draw a 2x display at 1x, and the canvas would look
  // soft.
  it('takes up a new display pixel ratio on resize', async () => {
    vi.stubGlobal('devicePixelRatio', 1);
    const { three, resize } = await createRenderer(canvasOfSize(800, 400));

    vi.stubGlobal('devicePixelRatio', 2);
    resize();

    expect(three.getPixelRatio()).toBe(2);
  });
});
