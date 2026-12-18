import type { WebGPURenderer } from 'three/webgpu';

interface NodeFrameClock {
  time?: number;
  deltaTime?: number;
  lastTime?: number;
}

function getNodeFrame(renderer: WebGPURenderer): NodeFrameClock | undefined {
  const candidate: unknown = renderer;

  if (!(typeof candidate === 'object' && candidate !== null && '_nodes' in candidate)) {
    return undefined;
  }
  const nodes: unknown = candidate._nodes;

  if (!(typeof nodes === 'object' && nodes !== null && 'nodeFrame' in nodes)) {
    return undefined;
  }
  const frame: unknown = nodes.nodeFrame;

  if (typeof frame !== 'object' || frame === null) return undefined;

  return frame;
}

export function resetRendererClock(renderer: WebGPURenderer): void {
  const nodeFrame = getNodeFrame(renderer);

  if (!nodeFrame) return;
  nodeFrame.time = 0;
  nodeFrame.deltaTime = 0;
  nodeFrame.lastTime = undefined;
}

export function holdRendererClock(renderer: WebGPURenderer): () => void {
  const nodeFrame = getNodeFrame(renderer);
  const heldTime = nodeFrame?.time;

  return () => {
    if (!nodeFrame || heldTime === undefined) return;
    nodeFrame.time = heldTime;
    nodeFrame.deltaTime = 0;
    nodeFrame.lastTime = undefined;
  };
}
