import type { WebGPURenderer } from 'three/webgpu';

import { readField } from '../renderer-capabilities/renderer-capabilities.js';

export type TimeGpu = (onFrameTime: (milliseconds: number) => void) => () => void;

export interface GpuTimer {
  start: TimeGpu;
  measure: (draw: () => void) => void;
}

interface PassTimestampState {
  descriptor?: GPURenderPassDescriptor;
  timeStampQuerySet?: GPUQuerySet;
  currentTimestampQueryBuffers?: TimestampBuffers;
}

interface TimestampBuffers {
  resultBuffer: GPUBuffer;
  isMappingPending: boolean;
}

interface TimestampBackend {
  trackTimestamp: boolean;
  hasFeature: (name: string) => boolean;
  get: (renderContext: object) => PassTimestampState;
  initTimestampQuery: (renderContext: object, descriptor: GPURenderPassDescriptor) => void;
}

function isTimestampBackend(backend: unknown): backend is TimestampBackend {
  return (
    readField(backend, 'isWebGPUBackend') === true &&
    typeof readField(backend, 'trackTimestamp') === 'boolean' &&
    typeof readField(backend, 'hasFeature') === 'function' &&
    typeof readField(backend, 'get') === 'function' &&
    typeof readField(backend, 'initTimestampQuery') === 'function'
  );
}

export function createGpuTimer(renderer: WebGPURenderer): GpuTimer {
  const backend: unknown = renderer.backend;
  const timestampBackend =
    isTimestampBackend(backend) && backend.hasFeature('timestamp-query') ? backend : null;
  const listeners = new Set<{ onFrameTime: (milliseconds: number) => void }>();
  let timedContexts: readonly object[] = [];

  const passStates = (activeBackend: TimestampBackend): PassTimestampState[] =>
    timedContexts.map((renderContext) => activeBackend.get(renderContext));

  const collect = (activeBackend: TimestampBackend) => {
    const buffers = passStates(activeBackend).map(bufferToRead);

    if (buffers.length === 0 || !buffers.every((buffer) => buffer !== null)) return;

    const timing = [...listeners];

    Promise.all(buffers.map(readPassSpan)).then(
      (spans) => {
        const frameMilliseconds = busyMilliseconds(spans);

        if (frameMilliseconds === null) return;
        for (const listener of timing) {
          if (listeners.has(listener)) listener.onFrameTime(frameMilliseconds);
        }
      },
      () => undefined,
    );
  };

  return {
    start(onFrameTime) {
      if (!timestampBackend) return () => undefined;

      const listener = { onFrameTime };

      listeners.add(listener);

      return () => {
        if (!listeners.delete(listener) || listeners.size > 0) return;
        if (timestampBackend.trackTimestamp) return;
        for (const state of passStates(timestampBackend)) {
          delete state.descriptor?.timestampWrites;
        }
      };
    },

    measure(draw) {
      if (!timestampBackend || listeners.size === 0) {
        draw();

        return;
      }
      const wasTracking = timestampBackend.trackTimestamp;
      const { initTimestampQuery } = timestampBackend;
      const begun = new Set<object>();

      timestampBackend.trackTimestamp = true;
      timestampBackend.initTimestampQuery = (renderContext, descriptor) => {
        initTimestampQuery.call(timestampBackend, renderContext, descriptor);
        restoreTimestampWrites({
          descriptor,
          timeStampQuerySet: timestampBackend.get(renderContext).timeStampQuerySet,
        });
        begun.add(renderContext);
      };
      try {
        draw();
      } finally {
        timestampBackend.trackTimestamp = wasTracking;
        timestampBackend.initTimestampQuery = initTimestampQuery;
        timedContexts = [...begun];
      }
      collect(timestampBackend);
    },
  };
}

function restoreTimestampWrites({ descriptor, timeStampQuerySet }: PassTimestampState) {
  if (!descriptor || !timeStampQuerySet || descriptor.timestampWrites) return;
  descriptor.timestampWrites = {
    querySet: timeStampQuerySet,
    beginningOfPassWriteIndex: 0,
    endOfPassWriteIndex: 1,
  };
}

function bufferToRead(state: PassTimestampState): TimestampBuffers | null {
  const { descriptor, currentTimestampQueryBuffers } = state;

  if (!descriptor?.timestampWrites) return null;
  if (!currentTimestampQueryBuffers || currentTimestampQueryBuffers.isMappingPending) return null;

  return currentTimestampQueryBuffers;
}

interface PassSpan {
  begin: bigint;
  end: bigint;
}

async function readPassSpan(buffers: TimestampBuffers): Promise<PassSpan> {
  const { resultBuffer } = buffers;

  buffers.isMappingPending = true;
  try {
    await resultBuffer.mapAsync(GPUMapMode.READ);
    const [begin = 0n, end = 0n] = new BigUint64Array(resultBuffer.getMappedRange());

    resultBuffer.unmap();

    return { begin, end };
  } finally {
    buffers.isMappingPending = false;
  }
}

function busyMilliseconds(spans: readonly PassSpan[]): number | null {
  const usable = spans
    .filter(({ begin, end }) => begin > 0n && end >= begin)
    .sort((first, second) => Number(first.begin - second.begin));

  if (usable.length === 0) return null;

  let busyNanoseconds = 0n;
  let coveredUntil = 0n;

  for (const { begin, end } of usable) {
    const uncoveredFrom = begin > coveredUntil ? begin : coveredUntil;

    if (end > uncoveredFrom) busyNanoseconds += end - uncoveredFrom;
    if (end > coveredUntil) coveredUntil = end;
  }

  return Number(busyNanoseconds) / 1_000_000;
}
