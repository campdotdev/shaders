import type { ShaderNodeObject } from 'three/tsl';
import { float } from 'three/tsl';
import type { Node } from 'three/webgpu';
import { describe, expect, it } from 'vitest';

import { stableHash, stableHashUint } from './stable-hash.js';

const PCG_CONSTANTS = [747796405, 2891336453, 277803737];

interface GraphNode {
  isNode?: boolean;
  nodeType?: string;
  value?: unknown;
  method?: string;
  bNode?: GraphNode;
  self?: GraphNode;
  getSerializeChildren?: () => Iterable<{ childNode: GraphNode }>;
}

function collectNodes(root: GraphNode, visited = new Set<GraphNode>()): GraphNode[] {
  if (visited.has(root)) return [];
  visited.add(root);
  const nodes = [root];

  if (root.getSerializeChildren) {
    for (const { childNode } of root.getSerializeChildren()) {
      nodes.push(...collectNodes(childNode, visited));
    }
  }

  return nodes;
}

function buildPcgBody(seed: ShaderNodeObject<Node>): GraphNode {
  const proxied = stableHashUint(seed) as unknown as GraphNode;
  const callNode = (proxied.self ?? proxied) as unknown as {
    shaderNode: { jsFunc: (inputs: unknown[]) => GraphNode };
  };

  return callNode.shaderNode.jsFunc([seed]);
}

describe('stableHash', () => {
  it('returns a node', () => {
    expect(stableHash(float(1))).toBeDefined();
  });

  it('caps the float output below 1 through min()', () => {
    const proxied = stableHash(float(1)) as unknown as GraphNode;
    const nodes = collectNodes(proxied.self ?? proxied);
    const caps = nodes.filter(
      (node) => node.method === 'min' && node.bNode?.value === 1 - 2 ** -24,
    );

    expect(caps.length).toBe(1);
  });

  it('stableHashUint carries every PCG constant as a uint-typed node', () => {
    const outputNode = buildPcgBody(float(1));
    const nodes = collectNodes(outputNode.self ?? outputNode);
    const found = new Set<number>();

    for (const node of nodes) {
      if (typeof node.value === 'number' && PCG_CONSTANTS.includes(node.value)) {
        expect(node.nodeType, `constant ${node.value}`).toBe('uint');
        found.add(node.value);
      }
    }

    expect([...found].sort()).toEqual([...PCG_CONSTANTS].sort());
  });

  it('carries every PCG constant as a uint-typed node, never float', () => {
    const proxied = stableHash(float(1)) as unknown as GraphNode;
    const nodes = collectNodes(proxied.self ?? proxied);

    const constantsFound = new Map<number, string[]>();

    for (const node of nodes) {
      if (typeof node.value === 'number' && PCG_CONSTANTS.includes(node.value)) {
        const types = constantsFound.get(node.value) ?? [];

        types.push(node.nodeType ?? 'unknown');
        constantsFound.set(node.value, types);
      }
    }

    for (const [value, types] of constantsFound) {
      for (const type of types) {
        expect(type, `constant ${value} must be uint, got ${type}`).toBe('uint');
      }
    }
  });

  it('lays out stableHashUint so its type comes from the layout, not a walk into the PCG body', () => {
    const proxied = stableHashUint(float(1)) as unknown as GraphNode;
    const raw = (proxied.self ?? proxied) as unknown as {
      constructor: { name: string };
      shaderNode: { layout: unknown };
    };

    expect(raw.constructor.name).toBe('ShaderCallNodeInternal');
    expect(raw.shaderNode.layout).toMatchObject({ name: 'stableHashUint', type: 'uint' });
  });
});
