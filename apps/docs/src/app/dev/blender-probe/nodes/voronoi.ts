import { dot, float, floor, If, int, ivec3, Loop, min, mix, normalize, vec3 } from 'three/tsl';

import { gpuFunction, type TSLNode } from './gpu-function';
import { hashInt3ToVec3 } from './hash';

const FLT_MAX = 3.402823466e38;

function forEachNeighbor(body: (offset: TSLNode) => void) {
  Loop({ start: int(-1), end: int(1), condition: '<=', name: 'k' }, ({ k }: { k: TSLNode }) => {
    Loop({ start: int(-1), end: int(1), condition: '<=', name: 'j' }, ({ j }: { j: TSLNode }) => {
      Loop({ start: int(-1), end: int(1), condition: '<=', name: 'i' }, ({ i }: { i: TSLNode }) => {
        body(ivec3(i, j, k));
      });
    });
  });
}

const distanceToEdge3 = gpuFunction(
  'blenderVoronoiDistanceToEdge3',
  'float',
  [
    ['coord', 'vec3'],
    ['randomness', 'float'],
  ],
  ([coord, randomness]) => {
    const cellFloat = floor(coord).toVar();
    const local = coord.sub(cellFloat).toVar();
    const cell = ivec3(cellFloat).toVar();
    const toPoint = (offset: TSLNode) =>
      vec3(offset)
        .add(hashInt3ToVec3(cell.add(offset)).mul(randomness))
        .sub(local);

    const toClosest = vec3(0).toVar();
    const minDistance = float(FLT_MAX).toVar();

    forEachNeighbor((offset) => {
      const vectorToPoint = toPoint(offset).toVar();
      const distanceToPoint = dot(vectorToPoint, vectorToPoint).toVar();

      If(distanceToPoint.lessThan(minDistance), () => {
        minDistance.assign(distanceToPoint);
        toClosest.assign(vectorToPoint);
      });
    });

    minDistance.assign(FLT_MAX);
    forEachNeighbor((offset) => {
      const vectorToPoint = toPoint(offset).toVar();
      const perpendicular = vectorToPoint.sub(toClosest).toVar();

      If(dot(perpendicular, perpendicular).greaterThan(0.0001), () => {
        const distanceToEdge = dot(toClosest.add(vectorToPoint).div(2), normalize(perpendicular));

        minDistance.assign(min(minDistance, distanceToEdge));
      });
    });

    return minDistance;
  },
);

export interface VoronoiEdge3DInputs {
  vector: TSLNode;
  scale: TSLNode;
  detail: number;
  roughness: TSLNode;
  lacunarity: TSLNode;
  randomness: TSLNode;
  roughnessIsZero: boolean;
  normalize: boolean;
}

export function voronoiDistanceToEdge3D(inputs: VoronoiEdge3DInputs): TSLNode {
  const detail = Math.min(Math.max(inputs.detail, 0), 15);
  const roughness = inputs.roughness.clamp(0, 1).toVar();
  const randomness = inputs.randomness.clamp(0, 1).toVar();
  const maxDistance = float(0.5).add(randomness.mul(0.5)).toVar();
  const coord = inputs.vector.mul(inputs.scale).toVar();

  if (detail === 0 || inputs.roughnessIsZero) {
    const distance = distanceToEdge3(coord, randomness);

    return inputs.normalize ? distance.div(maxDistance) : distance;
  }

  const amplitude = float(1).toVar();
  const maxAmplitude = maxDistance.toVar();
  const scale = float(1).toVar();
  const distance = float(8).toVar();

  Loop({ start: 0, end: Math.floor(detail), condition: '<=' }, () => {
    const octave = distanceToEdge3(coord.mul(scale), randomness);

    maxAmplitude.assign(mix(maxAmplitude, maxDistance.div(scale), amplitude));
    distance.assign(mix(distance, min(distance, octave.div(scale)), amplitude));
    scale.mulAssign(inputs.lacunarity);
    amplitude.mulAssign(roughness);
  });

  const remainder = detail - Math.floor(detail);

  if (remainder !== 0) {
    const octave = distanceToEdge3(coord.mul(scale), randomness);
    const lerpAmplitude = mix(maxAmplitude, maxDistance.div(scale), amplitude);
    const lerpDistance = mix(distance, min(distance, octave.div(scale)), amplitude);

    maxAmplitude.assign(mix(maxAmplitude, lerpAmplitude, remainder));
    distance.assign(mix(distance, min(distance, lerpDistance), remainder));
  }

  return inputs.normalize ? distance.div(maxAmplitude) : distance;
}
