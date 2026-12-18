import { writeFileSync } from 'node:fs';

const SIZE = 64;
const COUNT = SIZE * SIZE;
const SIGMA = 1.9;

function mulberry32(seed) {
  let state = seed;

  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);

    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const kernel = new Float64Array(COUNT);

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const dx = Math.min(x, SIZE - x);
    const dy = Math.min(y, SIZE - y);

    kernel[y * SIZE + x] = Math.exp(-(dx * dx + dy * dy) / (2 * SIGMA * SIGMA));
  }
}

const energy = new Float64Array(COUNT);

function toggle(index, sign) {
  const px = index % SIZE;
  const py = (index / SIZE) | 0;

  for (let y = 0; y < SIZE; y++) {
    const wrappedY = (y - py + SIZE) % SIZE;

    for (let x = 0; x < SIZE; x++) {
      const wrappedX = (x - px + SIZE) % SIZE;

      energy[y * SIZE + x] += sign * kernel[wrappedY * SIZE + wrappedX];
    }
  }
}

function extreme(pattern, wantSet, pick) {
  let best = -1;
  let bestEnergy = pick === 'max' ? -Infinity : Infinity;

  for (let i = 0; i < COUNT; i++) {
    if (pattern[i] !== wantSet) continue;
    const better = pick === 'max' ? energy[i] > bestEnergy : energy[i] < bestEnergy;

    if (better) {
      bestEnergy = energy[i];
      best = i;
    }
  }

  return best;
}

const random = mulberry32(0x4d415438);
const pattern = new Uint8Array(COUNT);
const seedCount = Math.floor(COUNT / 10);
let placed = 0;

while (placed < seedCount) {
  const index = (random() * COUNT) | 0;

  if (pattern[index]) continue;
  pattern[index] = 1;
  toggle(index, +1);
  placed += 1;
}
for (;;) {
  const cluster = extreme(pattern, 1, 'max');

  pattern[cluster] = 0;
  toggle(cluster, -1);
  const voidCell = extreme(pattern, 0, 'min');

  pattern[voidCell] = 1;
  toggle(voidCell, +1);
  if (voidCell === cluster) break;
}

const rank = new Int32Array(COUNT).fill(-1);

const phase1 = Uint8Array.from(pattern);
let currentRank = seedCount - 1;

while (currentRank >= 0) {
  const cluster = extreme(phase1, 1, 'max');

  phase1[cluster] = 0;
  toggle(cluster, -1);
  rank[cluster] = currentRank;
  currentRank -= 1;
}

energy.fill(0);
for (let i = 0; i < COUNT; i++) if (pattern[i]) toggle(i, +1);
for (let insertRank = seedCount; insertRank < COUNT; insertRank++) {
  const voidCell = extreme(pattern, 0, 'min');

  pattern[voidCell] = 1;
  toggle(voidCell, +1);
  rank[voidCell] = insertRank;
}

const bytes = Uint8Array.from(rank, (value) => value >> 4);
const base64 = Buffer.from(bytes).toString('base64');
const output = `export const BLUE_NOISE_SIZE = 64;

export const BLUE_NOISE_TILE: Uint8Array<ArrayBuffer> = Uint8Array.from(
  atob(
    '${base64}',
  ),
  (character) => character.charCodeAt(0),
);
`;

writeFileSync(
  new URL('../packages/shaders/src/primitives/dither-pattern/blue-noise-tile.ts', import.meta.url),
  output,
);
console.log('blue-noise-tile.ts written');
