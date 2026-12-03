import { describe, expect, it } from 'vitest';

import { createHoverSweep, strokePoint, type SweepGuards } from './launch.js';

// A pulse that follows the cursor for 0.06 seconds, every slot free, and a
// ribbon that reaches 0.3 units from its axis.
const guards: SweepGuards = { follow: 0.06, keep: 1, nextSlotAge: 10, farthest: 0.3 };

// No slot free: the next slot's pulse was let go half a life ago.
const full: SweepGuards = { ...guards, nextSlotAge: 0.5 };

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

    expect(sweep.step(along(0.02, 0.05), 0.02, guards)).toEqual({ kind: 'extend', to: [0.05, 0] });
    expect(sweep.step(along(0.05, 0.09), 0.04, guards)).toEqual({ kind: 'extend', to: [0.09, 0] });
  });

  it('keeps following through a tick with no move in it', () => {
    const sweep = createHoverSweep();

    sweep.step(along(0, 0.02), 0, guards);

    expect(sweep.step(null, 0.016, guards)).toBeNull();
    expect(sweep.step(along(0.02, 0.04), 0.032, guards)).toEqual({ kind: 'extend', to: [0.04, 0] });
  });

  it('hands over to the next pulse, which starts where the last one ended', () => {
    const sweep = createHoverSweep();

    sweep.step(along(0, 0.1), 0, guards);
    sweep.step(along(0.1, 0.2), 0.03, guards);

    expect(sweep.step(along(0.2, 0.3), 0.06, guards)).toEqual({
      kind: 'start',
      from: [0.2, 0],
      to: [0.3, 0],
    });
  });

  it('goes on following when no slot is free for the next pulse', () => {
    const sweep = createHoverSweep();

    sweep.step(along(0, 0.1), 0, guards);

    expect(sweep.step(along(0.1, 0.3), 0.3, full)).toEqual({ kind: 'extend', to: [0.3, 0] });
  });

  it('waits for a free slot to start, then starts from that stroke alone', () => {
    const sweep = createHoverSweep();

    expect(sweep.step(along(0, 0.1), 0, full)).toBeNull();
    expect(sweep.step(along(0.1, 0.2), 0.05, full)).toBeNull();
    expect(sweep.step(along(0.2, 0.3), 0.1, guards)).toEqual({
      kind: 'start',
      from: [0.2, 0],
      to: [0.3, 0],
    });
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

  it('follows the cursor out of the ribbon, lets go, and starts anew when it is back', () => {
    const sweep = createHoverSweep();

    sweep.step(along(0, 0.1), 0, guards);

    // The stroke that leaves still counts: its first part is on the ribbon.
    expect(sweep.step({ from: [0.1, 0], to: [0.1, 0.4] }, 0.02, guards)).toEqual({
      kind: 'extend',
      to: [0.1, 0.4],
    });
    expect(sweep.step({ from: [0.1, 0.4], to: [0.1, 0.5] }, 0.04, guards)).toBeNull();
    expect(sweep.step({ from: [0.1, 0.5], to: [0.1, 0.2] }, 0.1, guards)).toMatchObject({
      kind: 'start',
    });
  });

  it('starts a pulse for a stroke that crosses the whole ribbon in one tick', () => {
    const sweep = createHoverSweep();

    expect(sweep.step({ from: [0, 0.4], to: [0, -0.4] }, 0, guards)).toMatchObject({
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
