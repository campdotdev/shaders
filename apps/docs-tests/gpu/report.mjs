// Turn pass timestamps and browser callbacks into two separate reports.
// Passes can overlap within a frame and across frames. A callback only
// tells us when the browser learned that all the queued work had finished.
import assert from 'node:assert/strict';

// ---- Uncapped pass timing

function percentile(values, fraction) {
  return values.toSorted((a, b) => a - b)[Math.floor(fraction * values.length)];
}

function duration(frame) {
  let latest = 0;
  let total = 0;
  for (const [, start, end] of frame.toSorted((a, b) => a[1] - b[1])) {
    total += Math.max(0, end - Math.max(latest, start));
    latest = Math.max(latest, end);
  }
  return total;
}

export function timing(frames, megapixels) {
  const order = frames[0].map(([id]) => id);
  assert(order.length > 0 && new Set(order).size === order.length, 'Missing or repeated GPU pass');
  for (const frame of frames) {
    assert.deepEqual(
      frame.map(([id]) => id),
      order,
      'GPU pass sequence changed',
    );
    assert(
      frame.every(([, start, end]) => start > 0 && end >= start && Number.isFinite(end)),
      'Invalid GPU timestamp',
    );
  }
  const times = frames.map(duration).sort((a, b) => a - b);
  const middle = Math.floor(times.length / 2);
  const medianMs = times.length % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2;
  return {
    passes: frames[0].length,
    medianMs,
    p95Ms: times[Math.floor(times.length * 0.95)],
    msPerMegapixel: medianMs / megapixels,
  };
}

// ---- Delivery over the entire sampling window, including queue drain

export function delivery(frames, begin, end) {
  assert(frames.length >= 2, 'Too few draws to measure cadence');
  assert(
    frames.every(({ start, done }) => done >= start),
    'Missing queue completion',
  );
  const draws = [begin, ...frames.map((frame) => frame.start), end];
  // One and a half 60 Hz intervals flags missed draws without counting
  // small scheduling variations. Include stalls at either boundary.
  const gapsOver25ms = draws.slice(1).filter((time, i) => time - draws[i] > 25).length;
  return {
    drawsPerSecond: (frames.length * 1000) / (end - begin),
    completionsPerSecond: (frames.length * 1000) / (Math.max(end, frames.at(-1).done) - begin),
    gapsOver25ms,
    queueP95Ms: percentile(
      frames.map(({ start, done }) => done - start),
      0.95,
    ),
  };
}
