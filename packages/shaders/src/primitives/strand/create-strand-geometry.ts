import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three/webgpu';

export interface StrandGeometryOptions {
  strands: number;
  samples: number;
}

export const STRAND_ACROSS = 'strandAcross';
export const STRAND_SEED = 'strandSeed';
export const STRAND_ALONG = 'strandAlong';
export const STRAND_SIDE = 'strandSide';

function strandSeed(strand: number): number {
  let hash = strand + 1;

  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x846ca68b);
  hash ^= hash >>> 16;

  return (hash >>> 0) / 4294967296;
}

function requireWholeNumber(name: string, value: number, minimum: number): void {
  if (!Number.isInteger(value) || value < minimum) {
    throw new RangeError(
      `createStrandGeometry: ${name} must be a whole number above ${minimum - 1}, got ${value}`,
    );
  }
}

export function createStrandGeometry(options: StrandGeometryOptions): BufferGeometry {
  const { strands, samples } = options;

  requireWholeNumber('strands', strands, 1);
  requireWholeNumber('samples', samples, 2);

  const vertexCount = strands * samples * 2;
  const across = new Float32Array(vertexCount);
  const seed = new Float32Array(vertexCount);
  const along = new Float32Array(vertexCount);
  const side = new Float32Array(vertexCount);
  const index: number[] = [];

  for (let strand = 0; strand < strands; strand += 1) {
    const strandAcross = strands === 1 ? 0.5 : strand / (strands - 1);
    const seedOfStrand = strandSeed(strand);

    for (let sample = 0; sample < samples; sample += 1) {
      const vertex = (strand * samples + sample) * 2;

      across.fill(strandAcross, vertex, vertex + 2);
      seed.fill(seedOfStrand, vertex, vertex + 2);
      along.fill(sample / (samples - 1), vertex, vertex + 2);
      side[vertex] = -1;
      side[vertex + 1] = 1;

      if (sample < samples - 1) {
        index.push(vertex, vertex + 2, vertex + 1, vertex + 2, vertex + 3, vertex + 1);
      }
    }
  }

  const geometry = new BufferGeometry();

  geometry.setAttribute(STRAND_ACROSS, new BufferAttribute(across, 1));
  geometry.setAttribute(STRAND_SEED, new BufferAttribute(seed, 1));
  geometry.setAttribute(STRAND_ALONG, new BufferAttribute(along, 1));
  geometry.setAttribute(STRAND_SIDE, new BufferAttribute(side, 1));
  geometry.setIndex(index);

  geometry.boundingSphere = new Sphere(new Vector3(), Number.POSITIVE_INFINITY);

  return geometry;
}
