import type { ReactNode } from 'react';

import { renderHook } from '@testing-library/react';
import type { Vector4 } from 'three/webgpu';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type PushStroke, setReducedMotionPolicy } from '../../engine.js';
import { CursorInput, type Vector2 } from '../../inputs/cursor-input/cursor-input.js';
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

function makeScene(cursorInput?: CursorInput) {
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
  let moveListener: () => void = () => undefined;
  const mockInput = {
    onMove: (listener: () => void) => {
      moveListener = listener;

      return () => undefined;
    },
    isInside: () => mouse !== null && mouse[0] >= 0 && mouse[0] < 1,
    getTarget: () => mouse,
    isScripting: () => mouse === null,
    getScriptedStroke: () => stroke,
    getPush: () => null,
  };
  const getCursorInput = vi.fn(() => cursorInput ?? mockInput);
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
    setPaused(paused: boolean) {
      pauseListener(paused);
    },
    moveWithoutTick,
    move(to: readonly [number, number]) {
      moveWithoutTick(to);
      for (const client of clients) client({ delta: 0 });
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

function renderWithCursorInput() {
  const target = new EventTarget();
  const input = new CursorInput({
    target,
    element: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 }) },
  });
  const scene = makeScene(input);
  const inputs = makeInputs(true);
  let scripted: Vector2 = [0.5, 0.5];
  const frame = (delta: number) => {
    input.tick(delta);
    scene.advance(delta);
  };

  renderHook(() => useHoverPulses(inputs), { wrapper: scene.wrapper });

  return {
    inputs,
    releaseVote: scene.releaseVote,
    frame,
    attach(point: Vector2) {
      scripted = point;
      input.setStrokePoint({ get: () => scripted, on: () => () => undefined });
    },
    detach: () => input.setStrokePoint(null),
    moveScript(to: Vector2) {
      scripted = to;
      frame(0.02);
    },
    moveMouse([x, y]: Vector2) {
      target.dispatchEvent(new MouseEvent('pointermove', { clientX: x * 800, clientY: y * 400 }));
      frame(0.02);
    },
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
    function expectNewPulseWhereTheMouseCameBack(inputs: HoverPulseInputs) {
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

      expectNewPulseWhereTheMouseCameBack(inputs);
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

      expectNewPulseWhereTheMouseCameBack(inputs);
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

      expectNewPulseWhereTheMouseCameBack(inputs);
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

  describe('when the stroke changes hands within the hold', () => {
    type Scene = ReturnType<typeof renderWithCursorInput>;

    function expectSeparatePulses({ inputs, releaseVote, frame }: Scene, moveOn: () => void) {
      const first = slotPath(inputs, 0);

      expect(first.fromX).toBeCloseTo(-0.6);
      expect(first.toX).toBeCloseTo(-0.4);
      expect(first.startedAt).toBeCloseTo(0.04);
      expect(first.endedAt).toBeCloseTo(0.06);

      const second = slotPath(inputs, 1);

      expect(second.fromX).toBeCloseTo(0.6);
      expect(second.toX).toBeCloseTo(0.7);
      expect(second.startedAt).toBeCloseTo(0.1);

      moveOn();
      expect(slotPath(inputs, 1).fromX).toBeCloseTo(0.6);
      expect(slotPath(inputs, 1).toX).toBeCloseTo(0.8);
      expect(slotPath(inputs, 2).startedAt).toBeLessThan(0);

      frame(2.5);
      expect(slotPath(inputs, 0)).toEqual(first);
      expect(releaseVote).not.toHaveBeenCalled();
      frame(0.2);
      expect(releaseVote).toHaveBeenCalledOnce();
    }

    it('starts a new pulse at the mouse after a scripted stroke detaches', () => {
      const scene = renderWithCursorInput();

      scene.moveMouse([0.8, 0.5]);
      scene.attach([0.2, 0.5]);
      scene.frame(0);
      scene.moveScript([0.25, 0.5]);
      scene.moveScript([0.3, 0.5]);
      scene.detach();
      scene.frame(0.02);
      scene.moveMouse([0.85, 0.5]);

      expectSeparatePulses(scene, () => scene.moveMouse([0.9, 0.5]));
    });

    it('starts a new pulse at a scripted point attached after a mouse stroke', () => {
      const scene = renderWithCursorInput();

      scene.moveMouse([0.2, 0.5]);
      scene.moveMouse([0.25, 0.5]);
      scene.moveMouse([0.3, 0.5]);
      scene.attach([0.8, 0.5]);
      scene.frame(0.02);
      scene.moveScript([0.85, 0.5]);

      expectSeparatePulses(scene, () => scene.moveScript([0.9, 0.5]));
    });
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
