// Run one preset per browser, against the local composition benchmark.
// Keep the frame cap and telemetry out of the uncapped timestamp capture.
// See docs/development/gpu.md for the procedure and Drift baseline.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { parseArgs, promisify } from 'node:util';

import { installProbe } from './browser.mjs';
import { installReplay, verifyCopies } from './replay.mjs';
import { delivery, timing } from './report.mjs';
import { installTiming } from './timestamps.mjs';

// ---- One preset and one drawing buffer per invocation

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    size: { type: 'string', default: 'hero' },
    dpr: { type: 'string' },
    seconds: { type: 'string' },
    copies: { type: 'string' },
  },
});
const [mode, composition, preset] = positionals;
assert(
  ['time', 'power', 'idle', 'stress'].includes(mode) &&
    composition &&
    preset &&
    positionals.length === 3,
  'Usage: pnpm bench:gpu <time|power|idle|stress> <composition> <preset> [--size card|hero|full] [--dpr 1|1.5|2] [--copies 1..4] [--seconds N]',
);
const sizes = { card: [360, 240], hero: [1636, 696], full: [1728, 1117] };
assert(Object.hasOwn(sizes, values.size), 'Unknown canvas size');
const [width, height] = sizes[values.size];
const dpr = Number(values.dpr ?? (mode === 'stress' ? 1.5 : 2));
const seconds = Number(values.seconds ?? (mode === 'stress' ? 60 : 10));
const copies = Number(values.copies ?? 3);
const port = Number(process.env.PORT ?? 3000);
assert([1, 1.5, 2].includes(dpr), 'Use DPR 1, 1.5 or 2');
assert(Number.isInteger(port) && port > 0 && port < 65536, 'Invalid PORT');
assert(
  [1, 2, 3, 4].includes(copies) && (mode === 'stress' || values.copies === undefined),
  'Only stress takes 1 to 4 copies',
);
assert(
  Number.isInteger(seconds) &&
    seconds >= 1 &&
    seconds <= 900 &&
    (mode !== 'time' || values.seconds === undefined),
  'Use 1 to 900 seconds for capped runs only',
);
// ---- Sample after warmup

// Match the 192 consecutive GPU frames in the approved Drift captures.
const frameCount = 192;

async function capture(page) {
  await page.evaluate(() => window.startTiming());
  await page.waitForFunction(() => window.gpu.finished);
  const frames = await page.evaluate(() => window.readTiming());
  assert.equal(frames.length, frameCount);
  return {
    frames: frameCount,
    ...timing(frames, (Math.floor(width * dpr) * Math.floor(height * dpr)) / 1e6),
  };
}

async function power(page) {
  if (mode === 'idle') {
    await page.evaluate(() => window.dispatchEvent(new Event('pause-benchmark')));
    await wait(1000);
  }
  const snapshot = () =>
    page.evaluate(() => ({ count: window.gpu.count, time: performance.now() }));
  const begin = await snapshot();
  const { stdout } = await promisify(execFile)(
    'macmon',
    ['pipe', '-i', '1000', '-s', String(seconds)],
    { timeout: seconds * 1000 + 10000, maxBuffer: 16777216 },
  );
  const end = await snapshot();
  const draws = end.count - begin.count;
  if (mode === 'idle') assert.equal(draws, 0, 'The paused scene kept drawing');
  const samples = stdout
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  assert.equal(samples.length, seconds);
  function mean(key) {
    assert(
      samples.every((row) => Number.isFinite(row[key])),
      'Missing macmon counter ' + key,
    );
    return samples.reduce((sum, row) => sum + row[key], 0) / samples.length;
  }
  return {
    seconds,
    draws,
    drawsPerSecond: (draws * 1000) / (end.time - begin.time),
    gpuActivePct: 100 * mean('gpu_active_ratio'),
    gpuMHz: mean('gpu_freq_mhz'),
    gpuWatts: mean('gpu_power'),
  };
}

async function stress(page) {
  const passes = await page.evaluate(verifyCopies, copies);
  // Give the clock 650 ms to adjust to the extra passes after verification.
  await wait(650);
  const begin = await page.evaluate(() => {
    window.replay.record = true;
    return performance.now();
  });
  await wait(seconds * 1000);
  const { frames, end } = await page.evaluate(async () => {
    window.replay.record = false;
    const end = performance.now();
    await window.gpu.device.queue.onSubmittedWorkDone();
    return { frames: window.replay.frames, end };
  });
  assert(
    frames.every((frame) => frame.passes === passes),
    'Pass count changed during replay',
  );
  return { seconds, copies, passes, frames: frames.length, ...delivery(frames, begin, end) };
}

// ---- Browser setup and capture checks

async function measure(page) {
  await page.route('**/favicon.ico', (route) => route.fulfill({ status: 204 }));
  await page.addInitScript(installProbe, mode);
  if (mode === 'stress') await page.addInitScript(installReplay);
  if (mode === 'time') await page.addInitScript(installTiming, frameCount);
  const query = new URLSearchParams({ composition, preset, dpr: String(dpr), run: mode });
  await page.goto('http://127.0.0.1:' + port + '/dev/composition-benchmark?' + query, {
    timeout: 60000,
  });
  assert.equal(
    await page.locator('[data-preset]').getAttribute('data-preset', { timeout: 10000 }),
    preset,
  );
  await page.waitForFunction(() => window.gpu?.count > 0 || !navigator.gpu);
  assert(
    await page.evaluate(() => window.gpu?.count > 0),
    'WebGPU unavailable. Use full Chromium on a supported GPU.',
  );
  // Drift's three-second intro starts at the first draw. Let the GPU settle.
  await wait(5000);
  const adapter = await page.evaluate(() => window.gpu.adapter);
  assert(adapter && !adapter.isFallbackAdapter, 'Expected hardware WebGPU');
  const pixels = await page.locator('canvas').evaluate((canvas) => [canvas.width, canvas.height]);
  assert.deepEqual(pixels, [Math.floor(width * dpr), Math.floor(height * dpr)]);
  const run = { time: capture, power, idle: power, stress };
  const metrics = await run[mode](page);
  assert.deepEqual(await page.evaluate(() => window.gpu.errors), []);
  return { mode, composition, preset, size: values.size, dpr, pixels, adapter, ...metrics };
}

const browser = await chromium.launch({
  channel: 'chromium',
  args: [
    '--enable-unsafe-webgpu',
    '--ignore-gpu-blocklist',
    '--enable-gpu',
    ...(mode === 'time' ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
  ],
});
try {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 2,
    reducedMotion: 'no-preference',
  });
  const errors = [];
  page.on('pageerror', (error) => {
    console.error(error.message);
    errors.push(error.message);
  });
  const report = await measure(page);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ chromium: browser.version(), ...report }));
} finally {
  await browser.close();
}
