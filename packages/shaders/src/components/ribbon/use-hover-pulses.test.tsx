import type { ReactNode } from 'react';

import { renderHook } from '@testing-library/react';
import type { Vector4 } from 'three/webgpu';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type PushStroke, setReducedMotionPolicy } from '../../engine.js';
import { ShaderContext, type ShaderContextValue } from '../../react/context/shader-context.js';
import type { ResizeValue } from '../../react/hooks/use-resize/use-resize.js';
import { createPulseSlots } from './pulses.js';
import { type HoverPulseInputs, useHoverPulses } from './use-hover-pulses.js';

afterEach(() => {
  setReducedMotionPolicy('auto');
});

function makeScene() {
  const clients: Array<(tick: { delta: number }) => void> = [];
  const releaseVote = vi.fn();
  let pauseListener: (paused: boolean) => void = () => undefined;
  const scheduler = {
    add: vi.fn((client: (tick: { delta: number }) => void) => clients.push(client)),
    remove: vi.fn(),
    requestRender: vi.fn(() => true),
    setIdle: vi.fn(() => releaseVote),
    onPauseChange: vi.fn((listener: (paused: boolean) => void) => {
      pauseListener = listener;

      return () => undefined;
    }),
  };
  let stroke: PushStroke | null = null;
  let mouse: readonly [number, number] | null = null;
  let pointAttached = false;
  let moveListener: () => void = () => undefined;
  const getCursorInput = vi.fn(() => ({
    onMove: (listener: () => void) => {
      moveListener = listener;

      return () => undefined;
    },
    isInside: () => mouse !== null && mouse[0] >= 0 && mouse[0] < 1,
    getTarget: () => mouse,
    isScripting: () => pointAttached || mouse === null,
    getScriptedStroke: () => stroke,
    getPush: () => null,
  }));
  const canvas = document.createElement('canvas');
  const renderer = { three: { domElement: canvas } };
  const shaderContext = { scheduler, getCursorInput, renderer } as unknown as ShaderContextValue;

  function wrapper({ children }: { children: ReactNode }) {
    return <ShaderContext.Provider value={shaderContext}>{children}</ShaderContext.Provider>;
  }

  function moveWithoutTick(to: readonly [number, number]) {
    mouse = to;
    moveListener();
  }

  return {
    wrapper,
    scheduler,
    getCursorInput,
    releaseVote,
    canvas,
    setPaused(paused: boolean) {
      pauseListener(paused);
    },
    moveWithoutTick,
    move(to: readonly [number, number]) {
      moveWithoutTick(to);
      for (const client of clients) client({ delta: 0 });
    },
    attachPoint() {
      pointAttached = true;
    },
    tick(to: readonly [number, number] | null, from: readonly [number, number] = [0.5, 0.5]) {
      stroke = to ? { from, to, presence: 1 } : null;
      for (const client of clients) client({ delta: 0 });
    },
  };
}

function makeInputs(enabled: boolean): HoverPulseInputs {
  const size: ResizeValue = [800, 400, 2];

  return {
    enabled,
    pulses: createPulseSlots(),
    resize: { get: () => size, on: () => () => undefined },
    angle: { value: 0 },
    swing: { value: 0.15 },
    width: { value: 0.25 },
    curl: { value: 0 },
    phasesNow: () => ({ driftPhase: 3, twistPhase: 5 }),
  };
}

const slotPath = ({ pulses }: HoverPulseInputs, slot: number) => {
  const start = (pulses.starts.array as Vector4[])[slot];
  const end = (pulses.points.array as Vector4[])[slot];

  return { fromX: start?.x, startedAt: start?.z, toX: end?.x, endedAt: end?.z };
};

const firstSlot = (inputs: HoverPulseInputs) =>
  (inputs.pulses.points.array as Vector4[])[0]?.toArray();

const LEAVES: Array<[string, (canvas: HTMLCanvasElement) => void]> = [
  ['the window loses focus', () => window.dispatchEvent(new Event('blur'))],
  ['the pointer leaves the canvas', (canvas) => canvas.dispatchEvent(new Event('pointerleave'))],
  ['the pointer is cancelled', (canvas) => canvas.dispatchEvent(new Event('pointercancel'))],
];

describe('useHoverPulses', () => {
  it('never asks for the cursor Input while hover pulses are off', () => {
    const scene = makeScene();

    renderHook(() => useHoverPulses(makeInputs(false)), { wrapper: scene.wrapper });

    expect(scene.getCursorInput).not.toHaveBeenCalled();
    expect(scene.scheduler.add).not.toHaveBeenCalled();
  });

  it('launches a pulse along a stroke on the ribbon, with the phases at that moment', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    inputs.pulses.clock.value = 2;
    scene.tick([0.75, 0.5]);

    expect(firstSlot(inputs)).toEqual([0.5, 0, 2, 0]);
    expect((inputs.pulses.phases.array as Vector4[])[0]?.toArray()).toEqual([3, 5, 0, 0]);
  });

  it('stretches the same pulse to the cursor while the sweep goes on', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.55, 0.5]);
    inputs.pulses.clock.value = 0.02;
    scene.tick([0.75, 0.5], [0.55, 0.5]);

    expect(firstSlot(inputs)).toEqual([0.5, 0, 0.02, 0]);
    expect((inputs.pulses.starts.array as Vector4[])[0]?.toArray()).toEqual([0, 0, 0, 0]);
    expect((inputs.pulses.phases.array as Vector4[])[0]?.toArray()).toEqual([3, 5, 0, 0]);
    expect((inputs.pulses.points.array as Vector4[])[1]?.z).toBeLessThan(0);
  });

  it('launches nothing for a stroke that misses the ribbon', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.6, 0], [0.5, 0]);

    expect(scene.scheduler.setIdle).not.toHaveBeenCalled();
  });

  it('launches for a stroke along the outer strand of a curled ribbon', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    inputs.curl.value = 1;
    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.6, 0.16], [0.5, 0.16]);

    expect(scene.scheduler.setIdle).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('empties the slots when it takes the vote back', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.5, 0.5]);
    inputs.pulses.clock.value = 3;
    scene.tick(null);

    expect(scene.releaseVote).toHaveBeenCalledOnce();
    expect(firstSlot(inputs)?.[2]).toBeLessThan(0);
  });

  it('votes animated from a launch until the pulse is over', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.5, 0.5]);

    expect(scene.scheduler.setIdle).toHaveBeenCalledExactlyOnceWith(false);

    inputs.pulses.clock.value = 2.6;
    scene.tick(null);
    expect(scene.releaseVote).not.toHaveBeenCalled();

    inputs.pulses.clock.value = 2.7;
    scene.tick(null);
    expect(scene.releaseVote).toHaveBeenCalledOnce();
  });

  it.each(LEAVES)('starts a new stroke where the mouse comes back after %s', (_name, leave) => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.move([0.2, 0.5]);
    scene.move([0.25, 0.5]);
    expect(scene.scheduler.setIdle).toHaveBeenCalledOnce();

    inputs.pulses.clock.value = 5;
    scene.tick(null);
    leave(scene.canvas);
    scene.move([0.8, 0.5]);
    expect(scene.scheduler.setIdle).toHaveBeenCalledOnce();

    scene.move([0.85, 0.5]);
    expect((inputs.pulses.starts.array as Vector4[])[1]?.x).toBeCloseTo(0.6);
    expect((inputs.pulses.points.array as Vector4[])[1]?.x).toBeCloseTo(0.7);
  });

  describe.each([0.02, 0.09])('with a pulse launched %s seconds ago', (age) => {
    function expectNewPulseWhereTheNextStrokeStarts(inputs: HoverPulseInputs) {
      const first = slotPath(inputs, 0);

      expect(first.fromX).toBeCloseTo(-0.6);
      expect(first.toX).toBeCloseTo(-0.5);
      expect(first).toMatchObject({ startedAt: 0, endedAt: 0 });

      const second = slotPath(inputs, 1);

      expect(second.fromX).toBeCloseTo(0.6);
      expect(second.toX).toBeCloseTo(0.7);
      expect(second).toMatchObject({ startedAt: age, endedAt: age });
    }

    it('starts a new pulse where the mouse is after a pause', () => {
      const scene = makeScene();
      const inputs = makeInputs(true);

      renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
      scene.move([0.2, 0.5]);
      scene.move([0.25, 0.5]);

      inputs.pulses.clock.value = age;
      scene.setPaused(true);
      scene.moveWithoutTick([0.8, 0.5]);
      scene.setPaused(false);
      scene.move([0.85, 0.5]);

      expectNewPulseWhereTheNextStrokeStarts(inputs);
    });

    it.each(LEAVES)('starts a new pulse where the mouse comes back after %s', (_name, leave) => {
      const scene = makeScene();
      const inputs = makeInputs(true);

      renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
      scene.move([0.2, 0.5]);
      scene.move([0.25, 0.5]);

      inputs.pulses.clock.value = age;
      leave(scene.canvas);
      scene.move([0.8, 0.5]);
      scene.move([0.85, 0.5]);

      expectNewPulseWhereTheNextStrokeStarts(inputs);
    });

    it('starts a new pulse where the pointer comes back after a move off the canvas', () => {
      const scene = makeScene();
      const inputs = makeInputs(true);

      renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
      scene.move([0.2, 0.5]);
      scene.move([0.25, 0.5]);

      inputs.pulses.clock.value = age;
      scene.move([-0.1, 0.5]);
      scene.move([0.8, 0.5]);
      scene.move([0.85, 0.5]);

      expectNewPulseWhereTheNextStrokeStarts(inputs);
    });

    it('starts a new pulse where the mouse is after a scripted stroke', () => {
      const scene = makeScene();
      const inputs = makeInputs(true);

      renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
      scene.tick([0.25, 0.5], [0.2, 0.5]);

      inputs.pulses.clock.value = age;
      scene.move([0.8, 0.5]);
      scene.move([0.85, 0.5]);

      expectNewPulseWhereTheNextStrokeStarts(inputs);
    });

    it('starts a new pulse where a scripted stroke starts after a mouse stroke', () => {
      const scene = makeScene();
      const inputs = makeInputs(true);

      renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
      scene.move([0.2, 0.5]);
      scene.move([0.25, 0.5]);

      inputs.pulses.clock.value = age;
      scene.attachPoint();
      scene.tick([0.85, 0.5], [0.8, 0.5]);

      expectNewPulseWhereTheNextStrokeStarts(inputs);
    });
  });

  it.each(LEAVES)('goes on stretching a scripted pulse after %s', (_name, leave) => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.55, 0.5]);
    inputs.pulses.clock.value = 0.02;
    leave(scene.canvas);
    scene.tick([0.75, 0.5], [0.55, 0.5]);

    expect(slotPath(inputs, 0)).toEqual({ fromX: 0, startedAt: 0, toX: 0.5, endedAt: 0.02 });
  });

  it('launches nothing under the paused reduced-motion policy', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    setReducedMotionPolicy('paused');
    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.5, 0.5]);

    expect(scene.scheduler.setIdle).not.toHaveBeenCalled();
  });

  it('still launches under the slow reduced-motion policy', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    setReducedMotionPolicy('slow');
    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.5, 0.5]);

    expect(scene.scheduler.setIdle).toHaveBeenCalledExactlyOnceWith(false);
  });
});
