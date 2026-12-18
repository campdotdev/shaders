import { ColorManagement, SRGBColorSpace } from 'three';
import {
  DisplayP3ColorSpace,
  DisplayP3ColorSpaceImpl,
  LinearDisplayP3ColorSpace,
  LinearDisplayP3ColorSpaceImpl,
} from 'three/examples/jsm/math/ColorSpaces.js';
import type { WebGPURenderer } from 'three/webgpu';

import type { OutputGamut } from '../../primitives/color-space/cpu-convert.js';
import { readField } from '../renderer-capabilities/renderer-capabilities.js';
import type { GpuBackend } from './create-renderer.js';

export type { OutputGamut };

export function defineDisplayP3ColorSpaces(): void {
  ColorManagement.define({
    [DisplayP3ColorSpace]: DisplayP3ColorSpaceImpl,
    [LinearDisplayP3ColorSpace]: LinearDisplayP3ColorSpaceImpl,
  });
}

export function gamutToColorSpace(gamut: OutputGamut): string {
  if (gamut !== 'p3') return SRGBColorSpace;
  defineDisplayP3ColorSpaces();

  return DisplayP3ColorSpace;
}

interface WebGpuBackendInternals {
  device: GPUDevice;
  context: GPUCanvasContext;
}

function hasWebGpuBackendInternals(backend: unknown): backend is WebGpuBackendInternals {
  const device = readField(backend, 'device');
  const context = readField(backend, 'context');

  return (
    typeof device === 'object' &&
    device !== null &&
    typeof readField(context, 'configure') === 'function'
  );
}

export function applyCanvasGamut(
  renderer: WebGPURenderer,
  backend: GpuBackend,
  gamut: OutputGamut,
): void {
  if (gamut !== 'p3' || backend !== 'webgpu') return;

  if (typeof navigator === 'undefined' || !('gpu' in navigator)) return;

  const webGpuBackend = renderer.backend;

  if (!hasWebGpuBackendInternals(webGpuBackend)) return;

  webGpuBackend.context.configure({
    device: webGpuBackend.device,
    format: navigator.gpu.getPreferredCanvasFormat(),
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    alphaMode: 'premultiplied',
    colorSpace: 'display-p3',
  });
}
