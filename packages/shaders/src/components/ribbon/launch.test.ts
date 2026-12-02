import { describe, expect, it } from 'vitest';

import { createHoverSweep, strokePoint, type SweepGuards } from './launch.js';

// A canvas 400 CSS pixels tall, a pulse that follows the cursor for 0.2
// seconds and 40 pixels before the next takes over, a free slot, and a
// ribbon that reaches 0.3 units from its axis.
const guards: SweepGuards = {
  spacing: 40,
  follow: 0.2,
  keep: 1,
  nextSlotAge: 10,
  farthest: 0.3,
  canvasHeight: 400,
};

/** A stroke along the ribbon's axis, from one x to another. */
const along = (from: number, to: number) => ({ from: [from, 0], to: [to, 0] }) as const;

describe('createHoverSweep', () => {
  it('starts a pulse along the first stroke on the ribbon', () => {
    const sweep = createHoverSweep();

    expect(sweep.step(along(0, 0.02), 0, guards)).toEqual({
      kind: 'start',
      from: [0, 0],
      to: [0.02, 0],
    });
  });

  it('does nothing for a cursor too far from the axis to touch the ribbon', () => {
    const sweep = createHoverSweep();

    expect(sweep.step({ from: [0, 0.4], to: [0, 0.31] }, 0, guards)).toBeNull();
    expect(sweep.step({ from: [0, -0.4], to: [0, -0.31] }, 0, guards)).toBeNull();
  });

  it('stretches the pulse to the cursor while the sweep goes on', () => {
    const sweep = createHoverSweep();

    sweep.step(along(0, 0.02), 0, guards);

    expect(sweep.step(along(0.02, 0.05), 0.05, guards)).toEqual({ kind: 'extend', to: [0.05, 0] });
    expect(sweep.step(along(0.05, 0.09), 0.1, guards)).toEqual({ kind: 'extend', to: [0.09, 0] });
  });

  it('holds the pulse through a tick with no move in it', () => {
    const sweep = createHoverSweep();

    sweep.step(along(0, 0.02), 0, guards);

    expect(sweep.step(null, 0.016, guards)).toEqual({ kind: 'extend', to: [0.02, 0] });
    expect(sweep.step(along(0.02, 0.04), 0.032, guards)).toEqual({ kind: 'extend', to: [0.04, 0] });
  });

  it('hands over to the next pulse, which starts where the last one ended', () => {
    const sweep = createHoverSweep();

    sweep.step(along(0, 0.1), 0, guards);
    sweep.step(along(0.1, 0.2), 0.1, guards);

    // 0.2 seconds on, and 0.3 units is 120 pixels from the start.
    expect(sweep.step(along(0.2, 0.3), 0.2, guards)).toEqual({
      kind: 'start',
      from: [0.2, 0],
      to: [0.3, 0],
    });
  });

  it('keeps one pulse for a cursor that creeps', () => {
    const sweep = createHoverSweep();

    sweep.step(along(0, 0.01), 0, guards);

    // Long past the follow time, but 0.05 units is 20 pixels: under the spacing.
    expect(sweep.step(along(0.01, 0.05), 5, guards)).toEqual({ kind: 'extend', to: [0.05, 0] });
  });

  it('goes on following when no slot is free for the next pulse', () => {
    const sweep = createHoverSweep();
    const full = { ...guards, nextSlotAge: 0.5 };

    sweep.step(along(0, 0.1), 0, guards);

    expect(sweep.step(along(0.1, 0.3), 0.3, full)).toEqual({ kind: 'extend', to: [0.3, 0] });
  });

  it('starts nothing while no slot is free', () => {
    const sweep = createHoverSweep();

    expect(sweep.step(along(0, 0.1), 0, { ...guards, nextSlotAge: 0.5 })).toBeNull();
  });

  it('lets the pulse go once the cursor has stopped', () => {
    const sweep = createHoverSweep();

    sweep.step(along(0, 0.1), 0, guards);

    expect(sweep.step(null, 0.2, guards)).toBeNull();
    // The next move starts a pulse of its own, at once.
    expect(sweep.step(along(0.1, 0.12), 0.25, guards)).toEqual({
      kind: 'start',
      from: [0.1, 0],
      to: [0.12, 0],
    });
  });

  it('lets the pulse go when the cursor leaves the ribbon, and starts anew when it is back', () => {
    const sweep = createHoverSweep();

    sweep.step(along(0, 0.1), 0, guards);

    expect(sweep.step({ from: [0.1, 0], to: [0.1, 0.4] }, 0.05, guards)).toBeNull();
    expect(sweep.step({ from: [0.1, 0.4], to: [0.1, 0.2] }, 0.1, guards)).toMatchObject({
      kind: 'start',
    });
  });
});

describe('strokePoint', () => {
  it('puts the canvas center at the origin, with y up, in canvas heights', () => {
    expect(strokePoint([0.5, 0.5], 2, 0)).toEqual([0, 0]);

    // The top-right corner of a canvas twice as wide as it is tall.
    const [x, y] = strokePoint([1, 0], 2, 0);

    expect(x).toBeCloseTo(1);
    expect(y).toBeCloseTo(0.5);
  });

  it('turns the point back by the angle the ribbon is turned', () => {
    // A ribbon turned 90 degrees counter-clockwise runs up the canvas, so
    // the top of the canvas is half a unit along the ribbon.
    const [x, y] = strokePoint([0.5, 0], 2, 90);

    expect(x).toBeCloseTo(0.5);
    expect(y).toBeCloseTo(0);
  });
});
