'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import type { ShaderNodeObject } from 'three/tsl';
import { AdditiveBlending, MeshBasicNodeMaterial } from 'three/webgpu';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../../../engine.js';

export type ColorTSL = Node | ShaderNodeObject<Node>;

export interface ShaderMaterialNodes {
  color: ColorTSL;
  vertex: TSLNode;
}

export interface ShaderMaterialOptions {
  blending?: 'normal' | 'additive';
}

const isNode = (built: ColorTSL | ShaderMaterialNodes): built is ColorTSL => 'isNode' in built;

export function useShaderMaterial(
  build: () => ColorTSL | ShaderMaterialNodes,
  options: ShaderMaterialOptions = {},
): MeshBasicNodeMaterial {
  const { blending = 'normal' } = options;

  const [generation, setGeneration] = useState(0);
  const disposedRef = useRef<MeshBasicNodeMaterial | null>(null);

  const material = useMemo(() => {
    const nodeMaterial = new MeshBasicNodeMaterial();

    const built = build();

    if (isNode(built)) {
      nodeMaterial.colorNode = built;
    } else {
      nodeMaterial.colorNode = built.color;
      nodeMaterial.vertexNode = built.vertex;
    }

    if (blending === 'additive') {
      nodeMaterial.blending = AdditiveBlending;
      nodeMaterial.transparent = true;
      nodeMaterial.depthWrite = false;
    }

    return nodeMaterial;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build, blending, generation]);

  useEffect(() => {
    if (disposedRef.current === material) {
      disposedRef.current = null;
      setGeneration((count) => count + 1);

      return undefined;
    }

    disposedRef.current = null;

    return () => {
      material.dispose();
      disposedRef.current = material;
    };
  }, [material]);

  return material;
}
