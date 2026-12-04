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
// calls `move`, the Input reports a mouse at that point instead.
function makeScene() {
  const clients: Array<(tick: { delta: number }) => void> = [];
  const releaseVote = vi.fn();
  const scheduler = {
    add: vi.fn((client: (tick: { delta: number }) => void) => clients.push(client)),
    remove: vi.fn(),
    requestRender: vi.fn(() => true),
    setIdle: vi.fn(() => releaseVote),
    onPauseChange: vi.fn(() => () => undefined),
  };
  let stroke: PushStroke | null = null;
  let mouse: readonly [number, number] | null = null;
  let moveListener: () => void = () => undefined;
  const getCursorInput = vi.fn(() => ({
    onMove: (listener: () => void) => {
      moveListener = listener;

      return () => undefined;
    },
    isInside: () => mouse !== null,
    getTarget: () => mouse,
    isScripting: () => mouse === null,
    getScriptedStroke: () => stroke,
    getPush: () => null,
  }));
  const canvas = document.createElement('canvas');
  const renderer = { three: { domElement: canvas } };
  const shaderContext = { scheduler, getCursorInput, renderer } as unknown as ShaderContextValue;

  function wrapper({ children }: { children: ReactNode }) {
    return <ShaderContext.Provider value={shaderContext}>{children}</ShaderContext.Provider>;
  }

  return {
    wrapper,
    scheduler,
    getCursorInput,
    releaseVote,
    canvas,
    /**
     * Move the mouse to a point on the canvas, then run one scheduler tick,
     * the way a pointer move wakes the scene.
     */
    move(to: readonly [number, number]) {
      mouse = to;
      moveListener();
      for (const client of clients) client({ delta: 0 });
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

const firstSlot = (inputs: HoverPulseInputs) =>
  (inputs.pulses.points.array as Vector4[])[0]?.toArray();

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

  // The pointer sends no move while it is off the browser window, or while
  // another window covers this one, so each of these is the last the hook
  // hears before the pointer comes back somewhere else.
  it.each([
    ['the window loses focus', () => window.dispatchEvent(new Event('blur'))],
    [
      'the pointer leaves the canvas',
      (canvas: HTMLCanvasElement) => canvas.dispatchEvent(new Event('pointerleave')),
    ],
    [
      'the pointer is cancelled',
      (canvas: HTMLCanvasElement) => canvas.dispatchEvent(new Event('pointercancel')),
    ],
  ])('starts a new stroke where the mouse comes back after %s', (_name, leave) => {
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
