function rotateJs(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

function hashUint2Js(kx: number, ky: number): number {
  const seed = (0xdeadbeef + (2 << 2) + 13) >>> 0;
  let a = (seed + kx) >>> 0;
  let b = (seed + ky) >>> 0;
  let c = seed;

  c = (c ^ b) >>> 0;
  c = (c - rotateJs(b, 14)) >>> 0;
  a = (a ^ c) >>> 0;
  a = (a - rotateJs(c, 11)) >>> 0;
  b = (b ^ a) >>> 0;
  b = (b - rotateJs(a, 25)) >>> 0;
  c = (c ^ b) >>> 0;
  c = (c - rotateJs(b, 16)) >>> 0;
  a = (a ^ c) >>> 0;
  a = (a - rotateJs(c, 4)) >>> 0;
  b = (b ^ a) >>> 0;
  b = (b - rotateJs(a, 14)) >>> 0;
  c = (c ^ b) >>> 0;
  c = (c - rotateJs(b, 24)) >>> 0;

  return c;
}

function floatBits(value: number): number {
  const view = new DataView(new ArrayBuffer(4));

  view.setFloat32(0, value);

  return view.getUint32(0);
}

function hashVec2ToFloatJs(x: number, y: number): number {
  return Math.fround(Math.fround(hashUint2Js(floatBits(x), floatBits(y))) / 2 ** 32);
}

export function randomVec3Offset(seed: number): [number, number, number] {
  const offset = (axis: number) => Math.fround(100 + hashVec2ToFloatJs(seed, axis) * 100);

  return [offset(0), offset(1), offset(2)];
}
