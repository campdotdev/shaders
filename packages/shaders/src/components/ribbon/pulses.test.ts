import type { Vector4 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';

import { createPulseSlots, HOVER_PULSE, PULSE_SLOT_COUNT, toRibbonSpace } from './pulses.js';

// The vectors behind a uniform array, which three types as unknown.
const vectors = (list: { array: unknown[] }) => list.array as Vector4[];

const launchAt = (slots: ReturnType<typeof createPulseSlots>, x: number) =>
  slots.launch({ x, y: 0, fromX: x, fromY: 0, kind: HOVER_PULSE, driftPhase: 0, twistPhase: 0 });

describe('createPulseSlots', () => {
  it('starts with every slot long dead', () => {
    const slots = createPulseSlots();

    expect(vectors(slots.points)).toHaveLength(PULSE_SLOT_COUNT);
    for (const point of vectors(slots.points)) {
      expect(slots.clock.value - point.z).toBeGreaterThan(1000);
    }
  });

  it('records a launch: the path, the clock, the kind, and the two phases', () => {
    const slots = createPulseSlots();

    slots.clock.value = 12.5;
    slots.launch({
      x: 0.3,
      y: -0.1,
      fromX: 0.2,
      fromY: 0.05,
      kind: HOVER_PULSE,
      driftPhase: 4,
      twistPhase: 7,
    });

    expect(vectors(slots.points)[0]?.toArray()).toEqual([0.3, -0.1, 12.5, HOVER_PULSE]);
    expect(vectors(slots.starts)[0]?.toArray()).toEqual([0.2, 0.05, 12.5, 0]);
    expect(vectors(slots.phases)[0]?.toArray()).toEqual([4, 7, 0, 0]);
  });

  it('extends a pulse: a new end with a time of now, and new phases', () => {
    const slots = createPulseSlots();
    const slot = slots.launch({
      x: 0.3,
      y: 0,
      fromX: 0.2,
      fromY: 0.05,
      kind: HOVER_PULSE,
      driftPhase: 4,
      twistPhase: 7,
    });

    slots.clock.value = 1;
    slots.extend(slot, { x: 0.6, y: 0.1, driftPhase: 5, twistPhase: 8 });

    // The start of the path keeps its place and its time, and the kind stays.
    expect(vectors(slots.points)[slot]?.toArray()).toEqual([0.6, 0.1, 1, HOVER_PULSE]);
    expect(vectors(slots.starts)[slot]?.toArray()).toEqual([0.2, 0.05, 0, 0]);
    expect(vectors(slots.phases)[slot]?.toArray()).toEqual([5, 8, 0, 0]);
  });

  it('clears every slot, so no pulse is alive', () => {
    const slots = createPulseSlots();

    launchAt(slots, 0.2);
    slots.clear();

    for (const list of [slots.points, slots.starts]) {
      for (const vector of vectors(list)) {
        expect(slots.clock.value - vector.z).toBeGreaterThan(1000);
      }
    }
  });

  it('tells how old the pulse in the next slot is', () => {
    const slots = createPulseSlots();

    slots.clock.value = 3;
    for (let launch = 0; launch < PULSE_SLOT_COUNT; launch += 1) launchAt(slots, launch);
    slots.clock.value = 5;

    // The ring is back at the first slot, launched 2 seconds ago.
    expect(slots.nextSlotAge()).toBe(2);
  });

  it('fills the slots in order, then overwrites the oldest', () => {
    const slots = createPulseSlots();

    for (let launch = 0; launch < PULSE_SLOT_COUNT + 2; launch += 1) {
      launchAt(slots, launch);
    }

    // Two launches more than there are slots: the last two took the first
    // two slots, and the rest hold their own launch.
    const expected = Array.from({ length: PULSE_SLOT_COUNT }, (_, slot) =>
      slot < 2 ? PULSE_SLOT_COUNT + slot : slot,
    );

    expect(vectors(slots.points).map((point) => point.x)).toEqual(expected);
  });
});

describe('toRibbonSpace', () => {
  it('leaves a point alone at an angle of 0', () => {
    expect(toRibbonSpace(0.4, -0.2, 0)).toEqual([0.4, -0.2]);
  });

  it('turns a point back by the angle the ribbon is turned', () => {
    // A ribbon turned 90 degrees counter-clockwise runs up the canvas, so a
    // point straight above the center is a point along the ribbon.
    const [x, y] = toRibbonSpace(0, 0.5, 90);

    expect(x).toBeCloseTo(0.5);
    expect(y).toBeCloseTo(0);
  });
});
