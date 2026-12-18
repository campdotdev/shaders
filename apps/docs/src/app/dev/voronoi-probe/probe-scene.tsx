'use client';

import { useEffect } from 'react';

import { ShaderScene, useShaderContext, voronoiCells } from '@camp-dev/shaders';
import { smoothstep, uniform, uv, vec3 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';

function VoronoiProbe() {
  const shaderContext = useShaderContext();

  useEffect(() => {
    if (!shaderContext) return;

    const cells = voronoiCells(uv().mul(6), { jitter: uniform(1) });

    const material = new MeshBasicNodeMaterial();

    material.colorNode = vec3(cells.hash.mul(smoothstep(0.0, 0.05, cells.edgeDistance)));

    const mesh = new Mesh(new PlaneGeometry(2, 2), material);

    shaderContext.scene.add(mesh);

    return () => {
      shaderContext.scene.remove(mesh);
      try {
        material.dispose();
      } catch {}
      try {
        mesh.geometry.dispose();
      } catch {}
    };
  }, [shaderContext]);

  return null;
}

export default function ProbeScene() {
  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      <ShaderScene>
        <VoronoiProbe />
      </ShaderScene>
    </div>
  );
}
