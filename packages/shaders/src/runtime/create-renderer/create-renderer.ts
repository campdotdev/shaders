import { Color, Vector2 } from 'three';
import { WebGPURenderer } from 'three/webgpu';

import { applyCanvasGamut, gamutToColorSpace, type OutputGamut } from './gamut.js';

export type { OutputGamut } from './gamut.js';

export type GpuBackend = 'webgpu' | 'webgl2';

export interface CreateRendererOptions {
  antialias?: boolean;
  depth?: boolean;
  forceWebGL?: boolean;
  clearColor?: number | string | Color;
  clearAlpha?: number;
  maxDPR?: number;
  gamut?: OutputGamut;
}

export interface GpuRenderer {
  three: WebGPURenderer;
  backend: GpuBackend;
  dispose: () => void;
  resize: () => void;
}

export async function createRenderer(
  canvas: HTMLCanvasElement,
  opts: CreateRendererOptions = {},
): Promise<GpuRenderer> {
  const {
    antialias = false,
    depth = false,
    forceWebGL = false,
    clearColor = 0x000000,
    clearAlpha = 0,
    gamut = 'srgb',
  } = opts;

  const three = new WebGPURenderer({
    canvas,
    antialias,
    depth,
    forceWebGL,
  });

  await three.init();

  three.outputColorSpace = gamutToColorSpace(gamut);

  const cappedPixelRatio = () => Math.min(window.devicePixelRatio, opts.maxDPR ?? 2);

  three.setPixelRatio(cappedPixelRatio());
  const resolvedClearColor = clearColor instanceof Color ? clearColor : new Color(clearColor);

  three.setClearColor(resolvedClearColor, clearAlpha);

  const rendererSize = new Vector2();
  const resize = () => {
    const canvasWidth = canvas.clientWidth;
    const canvasHeight = canvas.clientHeight;

    if (canvasWidth === 0 || canvasHeight === 0) return;

    const pixelRatio = cappedPixelRatio();

    if (three.getPixelRatio() !== pixelRatio) three.setPixelRatio(pixelRatio);

    three.getSize(rendererSize);

    if (rendererSize.width !== canvasWidth || rendererSize.height !== canvasHeight) {
      three.setSize(canvasWidth, canvasHeight, false);
    }
  };

  resize();

  const isWebGL = 'isWebGLBackend' in three.backend && three.backend.isWebGLBackend === true;
  const backend: GpuBackend = forceWebGL || isWebGL ? 'webgl2' : 'webgpu';

  applyCanvasGamut(three, backend, gamut);

  return {
    three,
    backend,
    dispose: () => three.dispose(),
    resize,
  };
}
