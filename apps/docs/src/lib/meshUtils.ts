import type { ShaderContextValue } from '@camp-dev/shaders';
import type { ShaderNodeObject } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';
import type { Node } from 'three/webgpu';

export function addPlaneMesh(
  shaderContext: ShaderContextValue,
  colorNode: ShaderNodeObject<Node>,
): () => void {
  const material = new MeshBasicNodeMaterial();

  material.colorNode = colorNode;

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
}
