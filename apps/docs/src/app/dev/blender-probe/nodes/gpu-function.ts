import type { equal, ShaderNodeObject } from 'three/tsl';
import { Fn } from 'three/tsl';
import type { Node } from 'three/webgpu';

export type TSLNode = ShaderNodeObject<Node>;

declare module 'three/src/nodes/tsl/TSLCore.js' {
  interface NodeElements {
    notEqual: typeof equal;
  }
}

export type GpuType = 'float' | 'uint' | 'vec3' | 'ivec3' | 'vec4';

type Inputs = ReadonlyArray<readonly [name: string, type: GpuType]>;

type Args<I extends Inputs> = { -readonly [K in keyof I]: TSLNode };

interface LayoutFn {
  (...args: TSLNode[]): TSLNode;
  setLayout(layout: {
    name: string;
    type: GpuType;
    inputs: Array<{ name: string; type: GpuType }>;
  }): LayoutFn;
}

export function gpuFunction<const I extends Inputs>(
  name: string,
  type: GpuType,
  inputs: I,
  body: (args: Args<I>) => TSLNode,
): (...args: Args<I>) => TSLNode {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const fn = Fn(body as (args: TSLNode[]) => TSLNode) as unknown as LayoutFn;

  return fn.setLayout({
    name,
    type,
    inputs: inputs.map(([inputName, inputType]) => ({ name: inputName, type: inputType })),
  });
}
