import type { ReactNode } from 'react';

import { renderHook } from '@testing-library/react';
import type { Vector4 } from 'three/webgpu';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type PushStroke, setReducedMotionPolicy } from '../../engine.js';
import { ShaderContext, type ShaderContextValue } from '../../react/context/shader-context.js';
import type { ResizeValue } from '../../react/hooks/use-resize/use-resize.js';
import { createPulseSlots } from './pulses.js';
import type { RibbonTuningUniforms } from './tuning.js';
import { type HoverPulseInputs, useHoverPulses } from './use-hover-pulses.js';

afterEach(() => {
  setReducedMotionPolicy('auto');
});

// When the Ribbon launches a hover pulse and how long it keeps the scene
// drawing, never what a pulse looks like. A stub scene stands in for the
// real one: its scheduler records the client the hook adds, and its cursor
// Input hands back whatever scripted stroke the test sets. Once a test
// calls `move`, the Input reports a mouse at that point instead, until the
// test calls `attachPoint`.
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
    /** Pause or resume the scheduler. */
    setPaused(paused: boolean) {
      pauseListener(paused);
    },
    /** Move the mouse to a point on the canvas with no tick, as in a pause. */
    moveWithoutTick,
    /**
     * Move the mouse to a point on the canvas, then run one scheduler tick,
     * the way a pointer move wakes the scene.
     */
    move(to: readonly [number, number]) {
      moveWithoutTick(to);
      for (const client of clients) client({ delta: 0 });
    },
    /** Attach a scripted stroke's point after the mouse has moved. */
    attachPoint() {
      pointAttached = true;
    },
    /**
     * Run one scheduler tick with a scripted stroke that ends at `to`, or
     * with none. A stroke starts at the canvas's center unless told
     * otherwise.
     */
    tick(to: readonly [number, number] | null, from: readonly [number, number] = [0.5, 0.5]) {
      stroke = to ? { from, to, presence: 1 } : null;
      // No time passes in a tick: each test sets the pulse clock itself.
      for (const client of clients) client({ delta: 0 });
    },
  };
}

// A canvas 800 by 400 CSS pixels, a level ribbon, and a pulse that lasts
// 1 second with no stagger.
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
    tuning: {
      pulseLife: { value: 1 },
      pulseStagger: { value: 0 },
      pulseReach: { value: 24 },
      spacingShift: { value: 0 },
      wobbleSize: { value: 0 },
    } as unknown as RibbonTuningUniforms,
  };
}

// A slot's path along the ribbon, in units, and the pulse clock at each end.
const slotPath = ({ pulses }: HoverPulseInputs, slot: number) => {
  const start = (pulses.starts.array as Vector4[])[slot];
  const end = (pulses.points.array as Vector4[])[slot];

  return { fromX: start?.x, startedAt: start?.z, toX: end?.x, endedAt: end?.z };
};

const firstSlot = (inputs: HoverPulseInputs) =>
  (inputs.pulses.points.array as Vector4[])[0]?.toArray();

// The pointer sends no move while it is off the browser window, or while
// another window covers this one, so each of these is the last the hook
// hears before the pointer comes back somewhere else.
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
    // The middle of the canvas's right half: 0.5 units along the ribbon.
    scene.tick([0.75, 0.5]);

    expect(firstSlot(inputs)).toEqual([0.5, 0, 2, 0]);
    expect((inputs.pulses.phases.array as Vector4[])[0]?.toArray()).toEqual([3, 5, 0, 0]);
  });

  it('stretches the same pulse to the cursor while the sweep goes on', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.55, 0.5]);
    // 0.02 seconds on: under the 1 second life divided by 31 slots.
    inputs.pulses.clock.value = 0.02;
    scene.tick([0.75, 0.5], [0.55, 0.5]);

    // Still the first slot: its end moved and is timed now, and its path
    // still starts at the canvas's center, timed at the launch.
    expect(firstSlot(inputs)).toEqual([0.5, 0, 0.02, 0]);
    expect((inputs.pulses.starts.array as Vector4[])[0]?.toArray()).toEqual([0, 0, 0, 0]);
    expect((inputs.pulses.phases.array as Vector4[])[0]?.toArray()).toEqual([3, 5, 0, 0]);
    expect((inputs.pulses.points.array as Vector4[])[1]?.z).toBeLessThan(0);
  });

  it('launches nothing for a stroke that misses the ribbon', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    // Along the top edge of the canvas, half a unit from the ribbon's axis.
    scene.tick([0.6, 0], [0.5, 0]);

    expect(scene.scheduler.setIdle).not.toHaveBeenCalled();
  });

  it('launches for a stroke along the outer strand of a curled ribbon', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    // At a curl of 1 the outer strands reach past half the width once the
    // twist turns the lift sideways. 0.34 units from the axis is beyond
    // the swing, half the width, and the reach (0.335), but inside the
    // curled bound (about 0.35).
    inputs.curl.value = 1;
    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.6, 0.16], [0.5, 0.16]);

    expect(scene.scheduler.setIdle).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('keeps voting animated when the life grows while a pulse is alive', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.5, 0.5]);
    inputs.tuning.pulseLife.value = 2;

    inputs.pulses.clock.value = 1.5;
    scene.tick(null);
    expect(scene.releaseVote).not.toHaveBeenCalled();

    inputs.pulses.clock.value = 2;
    scene.tick(null);
    expect(scene.releaseVote).toHaveBeenCalledOnce();
  });

  it('empties the slots when it takes the vote back', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.5, 0.5]);
    inputs.pulses.clock.value = 1;
    scene.tick(null);

    // A longer life now finds no pulse to bring back.
    expect(scene.releaseVote).toHaveBeenCalledOnce();
    expect(firstSlot(inputs)?.[2]).toBeLessThan(0);
  });

  it('votes animated from a launch until the pulse is over', () => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.5, 0.5]);

    expect(scene.scheduler.setIdle).toHaveBeenCalledExactlyOnceWith(false);

    inputs.pulses.clock.value = 0.9;
    scene.tick(null);
    expect(scene.releaseVote).not.toHaveBeenCalled();

    inputs.pulses.clock.value = 1;
    scene.tick(null);
    expect(scene.releaseVote).toHaveBeenCalledOnce();
  });

  it.each(LEAVES)('starts a new stroke where the mouse comes back after %s', (_name, leave) => {
    const scene = makeScene();
    const inputs = makeInputs(true);

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    // A short sweep on the ribbon's left launches the first pulse.
    scene.move([0.2, 0.5]);
    scene.move([0.25, 0.5]);
    expect(scene.scheduler.setIdle).toHaveBeenCalledOnce();

    // The pulse ends, the pointer goes away, and it comes back far to the
    // right. That one move is no stroke, so the slots stay empty.
    inputs.pulses.clock.value = 5;
    scene.tick(null);
    leave(scene.canvas);
    scene.move([0.8, 0.5]);
    expect(scene.scheduler.setIdle).toHaveBeenCalledOnce();

    // The next move strokes from where the mouse came back, into the next
    // slot around the ring.
    scene.move([0.85, 0.5]);
    expect((inputs.pulses.starts.array as Vector4[])[1]?.x).toBeCloseTo(0.6);
    expect((inputs.pulses.points.array as Vector4[])[1]?.x).toBeCloseTo(0.7);
  });

  // The pulse from before the event is still within its hold of 0.1 seconds
  // when the next stroke comes. At 0.02 seconds a pulse that went on
  // following would stretch to that stroke. At 0.05 its successor would
  // start from its old end.
  describe.each([0.02, 0.05])('with a pulse launched %s seconds ago', (age) => {
    function expectNewPulseWhereTheNextStrokeStarts(inputs: HoverPulseInputs) {
      // The old pulse keeps its slot, its path, and its times, so it plays out.
      const first = slotPath(inputs, 0);

      expect(first.fromX).toBeCloseTo(-0.6);
      expect(first.toX).toBeCloseTo(-0.5);
      expect(first).toMatchObject({ startedAt: 0, endedAt: 0 });

      // The new one starts at 0.8 of the canvas, where the next stroke starts.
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

    // A finger dragged off the canvas keeps sending it moves, and sends no
    // pointerleave until it lifts.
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

      // The first mouse move also detaches the fake Input's point.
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
