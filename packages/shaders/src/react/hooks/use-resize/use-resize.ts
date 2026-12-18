'use client';

import { type ResizeSignal } from '../../../inputs/canvas-size/canvas-size.js';
import { useShaderContext } from '../use-shader-context/use-shader-context.js';

export type { ResizeSignal, ResizeValue } from '../../../inputs/canvas-size/canvas-size.js';

const STUB_SIGNAL: ResizeSignal = {
  get: () => [0, 0, 1] as const,
  on: () => () => undefined,
};

export function useResize(): ResizeSignal {
  return useShaderContext()?.canvasSize ?? STUB_SIGNAL;
}

export function onBoxResize(
  signal: ResizeSignal,
  listener: (width: number, height: number) => void,
) {
  let [width, height] = signal.get();

  return signal.on('change', ([nextWidth, nextHeight]) => {
    if (width === nextWidth && height === nextHeight) return;
    width = nextWidth;
    height = nextHeight;
    listener(width, height);
  });
}
