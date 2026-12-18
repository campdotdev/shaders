import { createContext } from 'react';

import type { Camera, Scene } from 'three';

import type {
  CursorInput,
  FrameScheduler,
  GpuRenderer,
  PostProcessTransform,
  PrePass,
  Resample,
  Sampler,
  Slot,
  TimeGpu,
  UvTransform,
} from '../../engine.js';
import type { ResizeSignal } from '../../inputs/canvas-size/canvas-size.js';

export type { PostProcessTransform, Resample, Sampler, Slot, UvTransform };

export interface ShaderContextValue {
  renderer: GpuRenderer;
  scene: Scene;
  camera: Camera;
  scheduler: FrameScheduler;
  registerOverlay: (transform: PostProcessTransform, slot?: Slot) => () => void;
  registerResample: (resample: Resample, slot?: Slot) => () => void;
  registerPrePass: (prePass: PrePass) => () => void;
  getCursorInput: () => CursorInput;
  canvasSize: ResizeSignal;
  timeGpu: TimeGpu;
}

export const ShaderContext = createContext<ShaderContextValue | null>(null);
