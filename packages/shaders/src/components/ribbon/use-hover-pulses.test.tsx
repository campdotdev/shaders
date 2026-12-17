import type { ReactNode } from 'react';

import { renderHook } from '@testing-library/react';
import type { Vector4 } from 'three/webgpu';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type PushStroke, setReducedMotionPolicy } from '../../engine.js';
import {
  createPressController,
  type GestureListener,
  PressInput,
} from '../../inputs/press-input/press-input.js';
import { ShaderContext, type ShaderContextValue } from '../../react/context/shader-context.js';
import { PressContext } from '../../react/hooks/use-press/use-press.js';
import type { ResizeValue } from '../../react/hooks/use-resize/use-resize.js';
import { createPulseSlots, HOVER_PULSE, PRESS_PULSE, PULSE_SLOT_COUNT } from './pulses.js';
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
  const clients = new Set<(tick: { delta: number }) => void>();
  const releaseVote = vi.fn();
  let pauseListener: (paused: boolean) => void = () => undefined;
  const scheduler = {
    add: vi.fn((client: (tick: { delta: number }) => void) => clients.add(client)),
    remove: vi.fn((client: (tick: { delta: number }) => void) => clients.delete(client)),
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

  const controller = createPressController();
  let send: GestureListener = () => undefined;
  const presses = new PressInput(scheduler.requestRender, (_record, gesture) => {
    send = gesture;

    return () => {
      send = () => undefined;
    };
  });

  presses.setController(controller);

  function wrapper({ children }: { children: ReactNode }) {
    return (
      <ShaderContext.Provider value={shaderContext}>
        <PressContext.Provider value={presses}>{children}</PressContext.Provider>
      </ShaderContext.Provider>
    );
  }

  function moveWithoutTick(to: readonly [number, number]) {
    mouse = to;
    moveListener();
  }

  return {
    wrapper,
    controller,
    gesture: (event: Parameters<GestureListener>[0]) => send(event),
    advance(delta: number) {
      for (const client of clients) client({ delta });
    },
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

// A canvas 800 by 400 CSS pixels and a level ribbon. A pulse can still be
// drawing for 2.65 seconds after the cursor lets it go: PULSE_LIFE plus
// PULSE_STAGGER in ./pulses.ts.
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
  it('launches every press at the wake frame, even in empty space after a long rest', () => {
    const scene = makeScene();
    const inputs = { ...makeInputs(false), pressEnabled: true };

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.controller.press({ x: 0.25, y: 0 });
    scene.controller.press();
    scene.advance(60);

    expect(scene.getCursorInput).not.toHaveBeenCalled();
    expect(firstSlot(inputs)).toEqual([-0.5, 0.5, 60, PRESS_PULSE]);
    expect((inputs.pulses.points.array as Vector4[])[1]?.toArray()).toEqual([
      0,
      0,
      60,
      PRESS_PULSE,
    ]);
    expect(scene.scheduler.setIdle).toHaveBeenCalledExactlyOnceWith(false);
    scene.advance(3);
    expect(scene.releaseVote).toHaveBeenCalledOnce();
  });

  it('keeps a hold and a queued press when hover changes, but drops both when presses turn off', () => {
    const scene = makeScene();
    const inputs = { ...makeInputs(true), pressEnabled: true };
    const { rerender } = renderHook(useHoverPulses, {
      initialProps: inputs,
      wrapper: scene.wrapper,
    });
    const point = { x: 0.75, y: 0.5 };

    scene.gesture({ type: 'start', point });
    scene.advance(0);
    scene.controller.press();
    rerender({ ...inputs, enabled: false });
    scene.advance(0.25);
    expect(inputs.pulses.charge.value.w).toBe(1);
    expect(firstSlot(inputs)).toEqual([0, 0, 0.25, PRESS_PULSE]);
    scene.gesture({ type: 'release', point });
    scene.advance(0.25);
    expect(slotPath(inputs, 1).toX).toBe(0.5);

    scene.gesture({ type: 'start', point });
    scene.controller.press();
    rerender({ ...inputs, pressEnabled: false });
    rerender(inputs);
    scene.gesture({ type: 'release', point });
    scene.advance(0.25);
    expect(inputs.pulses.hasLivePress()).toBe(false);
  });

  it('keeps a press fixed while the hover stroke follows the cursor', () => {
    const scene = makeScene();
    const inputs = { ...makeInputs(true), pressEnabled: true };

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.tick([0.55, 0.5]);
    scene.controller.press({ x: 0.25, y: 0.5 });
    inputs.pulses.clock.value = 0.02;
    scene.tick([0.75, 0.5], [0.55, 0.5]);

    expect(firstSlot(inputs)).toEqual([0.5, 0, 0.02, HOVER_PULSE]);
    expect(slotPath(inputs, 1)).toEqual({ fromX: -0.5, toX: -0.5, startedAt: 0.02, endedAt: 0.02 });
    expect(scene.scheduler.setIdle).toHaveBeenCalledOnce();
  });

  it('lets a press take the following hover slot without dragging a press on the next move', () => {
    const scene = makeScene();
    const inputs = { ...makeInputs(true), pressEnabled: true };

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.controller.press({ x: 0, y: 0.5 });
    scene.tick([0.55, 0.5]);
    for (let i = 0; i < PULSE_SLOT_COUNT - 1; i += 1) scene.controller.press();
    scene.tick([0.75, 0.5]);

    expect(firstSlot(inputs)).toEqual([-1, 0, 0, PRESS_PULSE]);
    const points = inputs.pulses.points.array as Vector4[];

    expect(points.slice(1).every((point) => point.w === PRESS_PULSE && point.x === 0)).toBe(true);
    scene.advance(3);
    scene.tick([0.25, 0.5]);
    expect(points.some((point) => point.w === HOVER_PULSE && point.x === -0.5)).toBe(true);
  });

  it('clears both kinds and forgets queued presses when the motion policy changes to paused', () => {
    const scene = makeScene();
    const inputs = { ...makeInputs(true), pressEnabled: true };

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.controller.press();
    scene.tick([0.55, 0.5]);
    scene.controller.press();
    setReducedMotionPolicy('paused');
    scene.controller.press();
    scene.tick([0.65, 0.5]);

    expect(inputs.pulses.hasLivePress()).toBe(false);
    expect(slotPath(inputs, 1).endedAt).toBeLessThan(0);
    expect(scene.releaseVote).toHaveBeenCalledOnce();
    setReducedMotionPolicy('slow');
    scene.tick(null);
    expect(inputs.pulses.hasLivePress()).toBe(false);
    scene.controller.press();
    scene.tick(null);
    expect(inputs.pulses.hasLivePress()).toBe(true);
  });

  it('lets a scripted pulse travel during a hold and releases at the new point', () => {
    const scene = makeScene();
    const inputs = { ...makeInputs(true), pressEnabled: true };
    const { pulses } = inputs;
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);

    try {
      renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
      scene.gesture({ type: 'start', point: { x: 0.2, y: 0.5 } });
      scene.advance(60);
      expect(pulses.charge.value.x).toBeCloseTo(-0.6);
      expect(slotPath(inputs, 0).startedAt).toBeLessThan(0);
      now.mockReturnValue(300);
      scene.gesture({ type: 'move', point: { x: 0.75, y: 0.5 } });
      scene.controller.press();
      scene.advance(0.3);
      expect(pulses.charge.value.x).toBeCloseTo(0.5);
      expect(pulses.charge.value.y).toBeCloseTo(0);
      expect(pulses.charge.value.z).toBeCloseTo(0.5);
      expect(firstSlot(inputs)).toEqual([0, 0, 60.3, PRESS_PULSE]);
      now.mockReturnValue(950);
      scene.gesture({ type: 'release', point: { x: 0.875, y: 0.5 } });
      scene.advance(0.65);
      expect(pulses.charge.value.w).toBe(0);
      expect(slotPath(inputs, 1).toX).toBe(0.75);
      expect((pulses.starts.array as Vector4[])[1]?.w).toBe(1);
    } finally {
      now.mockRestore();
    }
  });

  it('caps charge and shake at the pointer, with no shake under reduced motion', () => {
    const scene = makeScene();
    const inputs = { ...makeInputs(false), pressEnabled: true };
    const charge = inputs.pulses.charge.value;
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);

    try {
      renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
      scene.gesture({ type: 'start', point: { x: 0.25, y: 0.125 } });
      scene.advance(0);
      expect(charge.toArray()).toEqual([-0.5, 0.375, 0, 1]);
      let largest = 0;

      for (let ms = 600; ms < 3000; ms += 16) {
        now.mockReturnValue(ms);
        scene.advance(0.016);
        expect(charge.z).toBe(1);
        largest = Math.max(largest, Math.hypot(charge.x + 0.5, charge.y - 0.375) * 400);
      }
      expect(largest).toBeGreaterThan(2);
      expect(largest).toBeLessThanOrEqual(3);

      setReducedMotionPolicy('slow');
      scene.advance(0.016);
      expect(charge.toArray()).toEqual([-0.5, 0.375, 1, 1]);
    } finally {
      now.mockRestore();
    }
  });

  it('drops a cancelled hold without launching or keeping a still scene awake', () => {
    const scene = makeScene();
    const inputs = { ...makeInputs(false), pressEnabled: true };
    const point = { x: 0.5, y: 0.5 };

    renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });
    scene.gesture({ type: 'start', point });
    scene.advance(0.1);
    expect(inputs.pulses.hasLivePress()).toBe(true);
    scene.gesture({ type: 'cancel' });
    scene.gesture({ type: 'release', point });
    scene.advance(0.1);
    expect(inputs.pulses.hasLivePress()).toBe(false);
    expect(scene.releaseVote).toHaveBeenCalledOnce();
  });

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
    // 0.02 seconds on: under the 2.65 seconds divided by 31 slots.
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
    // the swing, half the width, and the reach (0.338), but inside the
    // curled bound (about 0.354).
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
  // following would stretch to that stroke. At 0.09 its successor would
  // start from its old end.
  describe.each([0.02, 0.09])('with a pulse launched %s seconds ago', (age) => {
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
