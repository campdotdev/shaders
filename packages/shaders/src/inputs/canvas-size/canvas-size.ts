export type ResizeValue = readonly [width: number, height: number, dpr: number];

export interface ResizeSignal {
  get(): ResizeValue;
  on(event: 'change', listener: (value: ResizeValue) => void): () => void;
}

export interface CanvasSize {
  signal: ResizeSignal;
  update: (ratioChanged?: boolean) => void;
  dispose: () => void;
}

export function createCanvasSize(
  canvas: HTMLCanvasElement,
  onDensityChange?: () => void,
): CanvasSize {
  const listeners = new Set<(value: ResizeValue) => void>();

  const measure = (): ResizeValue => [
    canvas.clientWidth,
    canvas.clientHeight,
    window.devicePixelRatio,
  ];
  let value = measure();

  const update = (ratioChanged = false) => {
    const next = measure();

    if (!ratioChanged && next[0] === value[0] && next[1] === value[1] && next[2] === value[2])
      return;
    value = next;
    for (const listener of listeners) listener(next);
  };

  let mediaQueryList: MediaQueryList | null = null;
  const onDensityQueryChange = () => {
    (onDensityChange ?? update)();
    watchDensity();
  };
  const watchDensity = () => {
    mediaQueryList?.removeEventListener('change', onDensityQueryChange);
    mediaQueryList = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    mediaQueryList.addEventListener('change', onDensityQueryChange);
  };

  watchDensity();

  return {
    signal: {
      get: () => value,
      on: (_event, listener) => {
        listeners.add(listener);

        return () => {
          listeners.delete(listener);
        };
      },
    },
    update,
    dispose() {
      mediaQueryList?.removeEventListener('change', onDensityQueryChange);
      mediaQueryList = null;
      listeners.clear();
    },
  };
}
