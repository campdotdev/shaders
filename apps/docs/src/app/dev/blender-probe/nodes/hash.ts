import { int, ivec3, uint, uvec3, vec3 } from 'three/tsl';

import { gpuFunction, type TSLNode } from './gpu-function';

function rotate(x: TSLNode, k: number): TSLNode {
  return x.shiftLeft(uint(k)).bitOr(x.shiftRight(uint(32 - k)));
}

function finalMix(a: TSLNode, b: TSLNode, c: TSLNode) {
  c.assign(c.bitXor(b));
  c.assign(c.sub(rotate(b, 14)));
  a.assign(a.bitXor(c));
  a.assign(a.sub(rotate(c, 11)));
  b.assign(b.bitXor(a));
  b.assign(b.sub(rotate(a, 25)));
  c.assign(c.bitXor(b));
  c.assign(c.sub(rotate(b, 16)));
  a.assign(a.bitXor(c));
  a.assign(a.sub(rotate(c, 4)));
  b.assign(b.bitXor(a));
  b.assign(b.sub(rotate(a, 14)));
  c.assign(c.bitXor(b));
  c.assign(c.sub(rotate(b, 24)));
}

function seedFor(wordCount: number): TSLNode {
  return uint((0xdeadbeef + (wordCount << 2) + 13) >>> 0);
}

export const hashUint3 = gpuFunction(
  'blenderHashUint3',
  'uint',
  [
    ['kx', 'uint'],
    ['ky', 'uint'],
    ['kz', 'uint'],
  ],
  ([kx, ky, kz]) => {
    const a = seedFor(3).add(kx).toVar();
    const b = seedFor(3).add(ky).toVar();
    const c = seedFor(3).add(kz).toVar();

    finalMix(a, b, c);

    return c;
  },
);

export const hashInt3ToVec3 = gpuFunction(
  'blenderHashInt3ToVec3',
  'vec3',
  [['k', 'ivec3']],
  ([k]) => {
    const multiplier = int(1664525);
    const v = k.mul(multiplier).add(int(1013904223)).toVar();

    v.x.addAssign(v.y.mul(v.z));
    v.y.addAssign(v.z.mul(v.x));
    v.z.addAssign(v.x.mul(v.y));
    v.assign(v.bitXor(v.shiftRight(uvec3(16))));
    v.x.addAssign(v.y.mul(v.z));
    v.y.addAssign(v.z.mul(v.x));
    v.z.addAssign(v.x.mul(v.y));

    return vec3(v.bitAnd(ivec3(int(0x7fffffff)))).mul(2 ** -31);
  },
);
