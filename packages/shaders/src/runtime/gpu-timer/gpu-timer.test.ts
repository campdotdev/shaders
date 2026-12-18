import type { WebGPURenderer } from 'three/webgpu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createGpuTimer } from './gpu-timer.js';

interface FakeResultBuffer {
  mapAsync: ReturnType<typeof vi.fn>;
  getMappedRange: () => ArrayBuffer;
  unmap: ReturnType<typeof vi.fn>;
}

interface FakePassState {
  descriptor?: { timestampWrites?: unknown };
  timeStampQuerySet?: object;
  currentTimestampQueryBuffers?: { resultBuffer: FakeResultBuffer; isMappingPending: boolean };
}

function resultBuffer(beginNanoseconds: bigint, endNanoseconds: bigint): FakeResultBuffer {
  return {
    mapAsync: vi.fn(() => Promise.resolve()),
    getMappedRange: () => new BigUint64Array([beginNanoseconds, endNanoseconds]).buffer,
    unmap: vi.fn(),
  };
}

const nanoseconds = (milliseconds: number) => BigInt(Math.round(milliseconds * 1_000_000));

function timedPassState(beginMilliseconds: number, endMilliseconds: number): FakePassState {
  const querySet = {};

  return {
    descriptor: { timestampWrites: { querySet } },
    timeStampQuerySet: querySet,
    currentTimestampQueryBuffers: {
      resultBuffer: resultBuffer(nanoseconds(beginMilliseconds), nanoseconds(endMilliseconds)),
      isMappingPending: false,
    },
  };
}

interface FakePass {
  name: string;
}

function makeRenderer({ timestampQuery = true, webgpu = true, timestampFlag = true } = {}) {
  const passStates = new Map<object, FakePassState>();
  const backend = {
    isWebGPUBackend: webgpu,
    trackTimestamp: false,
    hasFeature: (name: string) => timestampQuery && name === 'timestamp-query',
    get: (renderContext: object) => {
      if (!passStates.has(renderContext)) passStates.set(renderContext, {});

      return passStates.get(renderContext)!;
    },
    initTimestampQuery: (renderContext: object, descriptor: { timestampWrites?: unknown }) => {
      const state = backend.get(renderContext);

      if (!backend.trackTimestamp || state.timeStampQuerySet) return;
      state.timeStampQuerySet = {};
      descriptor.timestampWrites = { querySet: state.timeStampQuerySet };
    },
  };

  if (!timestampFlag) Reflect.deleteProperty(backend, 'trackTimestamp');
  const renderContexts = new Map<FakePass, object>();
  const renderContextFor = (pass: FakePass) => {
    if (!renderContexts.has(pass)) renderContexts.set(pass, {});

    return renderContexts.get(pass)!;
  };
  const renderer = { backend } as unknown as WebGPURenderer;

  const setPassState = (pass: FakePass, state: FakePassState) => {
    passStates.set(renderContextFor(pass), state);
  };

  const drawPasses = (passes: readonly FakePass[]) => () => {
    for (const pass of passes) {
      const renderContext = renderContextFor(pass);

      backend.initTimestampQuery(renderContext, backend.get(renderContext).descriptor ?? {});
    }
  };

  return { renderer, backend, setPassState, drawPasses };
}

const makePasses = (): [FakePass, FakePass] => [{ name: 'scene' }, { name: 'output' }];

const makePrePass = (): FakePass => ({ name: 'pre-pass' });

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const drawNothing = () => undefined;

describe('createGpuTimer', () => {
  beforeEach(() => {
    vi.stubGlobal('GPUMapMode', { READ: 1 });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function frameTimeFor(scenePass: FakePassState, outputPass: FakePassState) {
    const { renderer, setPassState, drawPasses } = makeRenderer();
    const passes = makePasses();
    const timer = createGpuTimer(renderer);
    const onFrameTime = vi.fn();

    timer.start(onFrameTime);
    setPassState(passes[0], scenePass);
    setPassState(passes[1], outputPass);
    timer.measure(drawPasses(passes));
    await settle();

    return onFrameTime;
  }

  it('reports the sum of the passes when the GPU runs them one after another', async () => {
    const onFrameTime = await frameTimeFor(timedPassState(10, 13), timedPassState(13.5, 14));

    expect(onFrameTime).toHaveBeenCalledTimes(1);
    expect(onFrameTime.mock.calls[0]?.[0]).toBeCloseTo(3.5);
  });

  it('counts the time once where the passes overlap', async () => {
    const onFrameTime = await frameTimeFor(timedPassState(10, 19.7), timedPassState(10.1, 19.9));

    expect(onFrameTime.mock.calls[0]?.[0]).toBeCloseTo(9.9);
  });

  it('times every pass three begins inside the draw', async () => {
    const { renderer, setPassState, drawPasses } = makeRenderer();
    const [scenePass, outputPass] = makePasses();
    const fieldPass = makePrePass();
    const timer = createGpuTimer(renderer);
    const onFrameTime = vi.fn();

    timer.start(onFrameTime);
    setPassState(fieldPass, timedPassState(8, 9.5));
    setPassState(scenePass, timedPassState(10, 13));
    setPassState(outputPass, timedPassState(13.5, 14));
    timer.measure(drawPasses([fieldPass, scenePass, outputPass]));
    await settle();

    expect(onFrameTime.mock.calls[0]?.[0]).toBeCloseTo(5);
  });

  it('reads only the passes the latest draw began', async () => {
    const { renderer, setPassState, drawPasses } = makeRenderer();
    const [scenePass, outputPass] = makePasses();
    const fieldPass = makePrePass();
    const timer = createGpuTimer(renderer);
    const onFrameTime = vi.fn();
    const field = timedPassState(8, 9.5);

    timer.start(onFrameTime);
    setPassState(fieldPass, field);
    setPassState(scenePass, timedPassState(10, 13));
    setPassState(outputPass, timedPassState(13.5, 14));
    timer.measure(drawPasses([fieldPass, scenePass, outputPass]));
    await settle();
    vi.mocked(field.currentTimestampQueryBuffers!.resultBuffer.mapAsync).mockClear();
    timer.measure(drawPasses([scenePass, outputPass]));
    await settle();

    expect(onFrameTime.mock.calls.map(([milliseconds]) => milliseconds)).toEqual([
      expect.closeTo(5),
      expect.closeTo(3.5),
    ]);
    expect(field.currentTimestampQueryBuffers?.resultBuffer.mapAsync).not.toHaveBeenCalled();
  });

  it('leaves out a pass whose end timestamp was never written', async () => {
    const onFrameTime = await frameTimeFor(timedPassState(10, 0), timedPassState(10.1, 10.3));

    expect(onFrameTime.mock.calls[0]?.[0]).toBeCloseTo(0.2);
  });

  it("turns on the backend's timestamp flag only inside the draw, until the last stop", () => {
    const { renderer, backend } = makeRenderer();
    const timer = createGpuTimer(renderer);
    const flagInsideDraws: boolean[] = [];
    const drawRecordingFlag = () => {
      flagInsideDraws.push(backend.trackTimestamp);
    };

    const stopFirst = timer.start(vi.fn());
    const stopSecond = timer.start(vi.fn());

    expect(backend.trackTimestamp).toBe(false);
    timer.measure(drawRecordingFlag);
    expect(backend.trackTimestamp).toBe(false);
    stopFirst();
    timer.measure(drawRecordingFlag);
    stopSecond();
    timer.measure(drawRecordingFlag);

    expect(flagInsideDraws).toEqual([true, true, false]);
  });

  it.each([false, true])(
    'puts back the flag it found (%s) and initTimestampQuery, even when the draw throws',
    (found) => {
      const { renderer, backend } = makeRenderer();
      const timer = createGpuTimer(renderer);
      const { initTimestampQuery } = backend;

      backend.trackTimestamp = found;
      timer.start(vi.fn());
      timer.measure(drawNothing);

      expect(backend.trackTimestamp).toBe(found);
      expect(backend.initTimestampQuery).toBe(initTimestampQuery);
      expect(() =>
        timer.measure(() => {
          throw new Error('device lost');
        }),
      ).toThrow('device lost');
      expect(backend.trackTimestamp).toBe(found);
      expect(backend.initTimestampQuery).toBe(initTimestampQuery);
    },
  );

  it("removes the timestamp writes from the passes' descriptors after the last stop", () => {
    const { renderer, setPassState, drawPasses } = makeRenderer();
    const passes = makePasses();
    const timer = createGpuTimer(renderer);
    const states = [timedPassState(10, 11), timedPassState(10, 11)];

    const stop = timer.start(vi.fn());

    setPassState(passes[0], states[0]!);
    setPassState(passes[1], states[1]!);
    timer.measure(drawPasses(passes));
    stop();

    expect(states[0]?.descriptor).not.toHaveProperty('timestampWrites');
    expect(states[1]?.descriptor).not.toHaveProperty('timestampWrites');
  });

  it('keeps the timestamp writes after the last stop while app code has the flag on', () => {
    const { renderer, backend, setPassState, drawPasses } = makeRenderer();
    const passes = makePasses();
    const timer = createGpuTimer(renderer);
    const state = timedPassState(10, 11);

    backend.trackTimestamp = true;
    const stop = timer.start(vi.fn());

    setPassState(passes[0], state);
    timer.measure(drawPasses(passes));
    stop();

    expect(state.descriptor).toHaveProperty('timestampWrites');
  });

  it('puts the timestamp writes back when timing starts again, and times the next frame', async () => {
    const { renderer, setPassState, drawPasses } = makeRenderer();
    const passes = makePasses();
    const timer = createGpuTimer(renderer);
    const onFrameTime = vi.fn();

    setPassState(passes[0], timedPassState(10, 11));
    setPassState(passes[1], timedPassState(11, 12));
    const stop = timer.start(vi.fn());

    timer.measure(drawPasses(passes));
    await settle();
    stop();
    timer.start(onFrameTime);
    timer.measure(drawPasses(passes));
    await settle();

    expect(onFrameTime).toHaveBeenCalledTimes(1);
    expect(onFrameTime.mock.calls[0]?.[0]).toBeCloseTo(2);
  });

  it('skips a frame while any pass is still being read', async () => {
    const { renderer, setPassState, drawPasses } = makeRenderer();
    const passes = makePasses();
    const timer = createGpuTimer(renderer);
    const onFrameTime = vi.fn();
    const busy = timedPassState(10, 11);
    const ready = timedPassState(10, 11);

    busy.currentTimestampQueryBuffers!.isMappingPending = true;
    timer.start(onFrameTime);
    setPassState(passes[0], ready);
    setPassState(passes[1], busy);
    timer.measure(drawPasses(passes));
    await settle();

    expect(ready.currentTimestampQueryBuffers?.resultBuffer.mapAsync).not.toHaveBeenCalled();
    expect(onFrameTime).not.toHaveBeenCalled();
  });

  it('reports a frame only to the callers that were timing when it drew and still are', async () => {
    const { renderer, setPassState, drawPasses } = makeRenderer();
    const passes = makePasses();
    const timer = createGpuTimer(renderer);
    const staying = vi.fn();
    const leaving = vi.fn();
    const late = vi.fn();

    timer.start(staying);
    const stopLeaving = timer.start(leaving);

    setPassState(passes[0], timedPassState(10, 11));
    setPassState(passes[1], timedPassState(11, 12));
    timer.measure(drawPasses(passes));
    stopLeaving();
    timer.start(late);
    await settle();

    expect(staying).toHaveBeenCalledTimes(1);
    expect(leaving).not.toHaveBeenCalled();
    expect(late).not.toHaveBeenCalled();
  });

  it('puts the timestamp writes back on a rebuilt descriptor before its pass begins, and times that frame', async () => {
    const { renderer, setPassState, drawPasses } = makeRenderer();
    const passes = makePasses();
    const timer = createGpuTimer(renderer);
    const onFrameTime = vi.fn();
    const rebuilt = timedPassState(10, 11);
    const writesAtPassBegin: unknown[] = [];

    rebuilt.descriptor = {};
    timer.start(onFrameTime);
    setPassState(passes[0], rebuilt);
    setPassState(passes[1], timedPassState(10, 11));
    timer.measure(() => {
      drawPasses(passes)();
      writesAtPassBegin.push(rebuilt.descriptor?.timestampWrites);
    });
    await settle();

    expect(writesAtPassBegin).toEqual([
      { querySet: rebuilt.timeStampQuerySet, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 },
    ]);
    expect(onFrameTime).toHaveBeenCalledTimes(1);
  });

  it('skips a frame until three has drawn every pass with timing on', async () => {
    const { renderer, setPassState, drawPasses } = makeRenderer();
    const passes = makePasses();
    const timer = createGpuTimer(renderer);
    const onFrameTime = vi.fn();

    timer.start(onFrameTime);
    setPassState(passes[0], timedPassState(10, 11));
    timer.measure(drawPasses(passes));
    await settle();

    expect(onFrameTime).not.toHaveBeenCalled();
  });

  it('draws, and reads nothing, while no one is timing', async () => {
    const { renderer, setPassState } = makeRenderer();
    const passes = makePasses();
    const timer = createGpuTimer(renderer);
    const state = timedPassState(10, 11);
    const draw = vi.fn();

    setPassState(passes[0], state);
    setPassState(passes[1], timedPassState(10, 11));
    timer.measure(draw);
    await settle();

    expect(draw).toHaveBeenCalledTimes(1);
    expect(state.currentTimestampQueryBuffers?.resultBuffer.mapAsync).not.toHaveBeenCalled();
  });

  it.each([
    ['an adapter without timestamp queries', { timestampQuery: false }],
    ['the WebGL2 fallback', { webgpu: false }],
    ['a backend without the timestamp flag', { timestampFlag: false }],
  ])('never turns timing on for %s', async (_, options) => {
    const { renderer, backend, setPassState } = makeRenderer(options);
    const passes = makePasses();
    const timer = createGpuTimer(renderer);
    const onFrameTime = vi.fn();
    let flagInsideDraw: boolean | undefined;

    timer.start(onFrameTime);
    setPassState(passes[0], timedPassState(10, 11));
    setPassState(passes[1], timedPassState(10, 11));
    timer.measure(() => {
      flagInsideDraw = backend.trackTimestamp;
    });
    await settle();

    expect(flagInsideDraw).not.toBe(true);
    expect(onFrameTime).not.toHaveBeenCalled();
  });

  it('accepts a renderer with no backend, as the scene tests build', () => {
    const timer = createGpuTimer({} as WebGPURenderer);

    expect(() => {
      timer.start(vi.fn())();
      timer.measure(drawNothing);
    }).not.toThrow();
  });
});
