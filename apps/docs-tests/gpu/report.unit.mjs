// Worked examples for the GPU benchmark. These run without a GPU in CI,
// including the cases where throughput hides a slow frame.
import assert from 'node:assert/strict';
import test from 'node:test';

import { delivery, timing } from './report.mjs';

test('counts overlapping passes once per frame, even when successive frames overlap', () => {
  const frames = [
    [
      [0, 1, 5],
      [1, 2, 3],
      [2, 4, 7],
      [3, 8, 9],
    ],
    [
      [0, 7, 11],
      [1, 8, 9],
      [2, 10, 13],
      [3, 14, 15],
    ],
  ];
  assert.deepEqual(timing(frames, 2), { passes: 4, medianMs: 7, p95Ms: 7, msPerMegapixel: 3.5 });
});

test('rejects incomplete frames, changed pass order and invalid timestamps', () => {
  const frame = [
    [0, 1, 2],
    [1, 2, 3],
  ];
  for (const bad of [
    [],
    frame.toReversed(),
    [
      [0, 1, 2],
      [0, 2, 3],
    ],
    [
      [0, 1, 2],
      [1, 3, 0],
    ],
  ]) {
    assert.throws(() => timing([frame, bad], 1));
  }
});

test('reports a growing queue even when every draw arrives on time', () => {
  assert.deepEqual(
    delivery(
      [
        { start: 0, done: 5 },
        { start: 20, done: 35 },
        { start: 40, done: 120 },
      ],
      0,
      60,
    ),
    {
      drawsPerSecond: 50,
      completionsPerSecond: 25,
      gapsOver25ms: 0,
      queueP95Ms: 80,
    },
  );
});

test('uses both middle values for the median of an even number of frames', () => {
  const frames = Array.from({ length: 192 }, (_, i) => [[0, 1, i < 96 ? 3 : 5]]);
  assert.equal(timing(frames, 1).medianMs, 3);
});

test('counts time before the first draw and after the last, including a stalled scene', () => {
  const frames = Array.from({ length: 30 }, (_, i) => ({
    start: 100 + (i * 1000) / 60,
    done: 105 + (i * 1000) / 60,
  }));
  const report = delivery(frames, 0, 1000);
  assert.equal(report.drawsPerSecond, 30);
  assert.equal(report.completionsPerSecond, 30);
  assert.equal(report.gapsOver25ms, 2);
});
