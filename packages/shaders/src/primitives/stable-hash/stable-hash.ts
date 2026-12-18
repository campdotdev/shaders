import type { ShaderNodeObject } from 'three/tsl';
import { Fn, min, uint } from 'three/tsl';
import type { Node } from 'three/webgpu';

const pcgHashFn = Fn(([seed]: [ShaderNodeObject<Node>]) => {
  const state = seed.toUint().mul(uint(747796405)).add(uint(2891336453));

  const word = state
    .shiftRight(state.shiftRight(uint(28)).add(uint(4)))
    .bitXor(state)
    .mul(uint(277803737));

  return word.shiftRight(uint(22)).bitXor(word);
});

interface LayoutFn<Args extends unknown[], Result> {
  (...args: Args): Result;
  setLayout(layout: {
    name: string;
    type: string;
    inputs: Array<{ name: string; type: string }>;
  }): LayoutFn<Args, Result>;
}

const pcgHash =
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  (pcgHashFn as unknown as LayoutFn<[ShaderNodeObject<Node>], ShaderNodeObject<Node>>).setLayout({
    name: 'stableHashUint',
    type: 'uint',
    inputs: [{ name: 'seed', type: 'uint' }],
  });

export function stableHashUint(seed: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  return pcgHash(seed.toUint());
}

export function stableHash(seed: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  return min(
    stableHashUint(seed)
      .toFloat()
      .mul(1 / 2 ** 32),
    1 - 2 ** -24,
  );
}
