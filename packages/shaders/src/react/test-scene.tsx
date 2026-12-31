import type { ReactNode } from 'react';

import { Mesh, OrthographicCamera, Scene } from 'three/webgpu';
import { onTestFinished, vi } from 'vitest';

import { CursorInput, FrameScheduler, type GpuRenderer } from '../engine.js';
import { ShaderContext, type ShaderContextValue } from './context/shader-context.js';

const FRAME_MS = 16;

function stubFrameQueue() {
  const queue = new Map<number, FrameRequestCallback>();
  let lastId = 0;
  let now = 0;

  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    lastId += 1;
    queue.set(lastId, callback);

    return lastId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    queue.delete(id);
  });

  return {
    isFrameQueued: () => queue.size > 0,
    stepFrame: () => {
      const callbacks = [...queue.values()];

      queue.clear();
      now += FRAME_MS;
      for (const callback of callbacks) callback(now);
    },
  };
}

export function createTestScene() {
  const { isFrameQueued, stepFrame } = stubFrameQueue();

  const scene = new Scene();
  const camera = new OrthographicCamera();
  const scheduler = new FrameScheduler();
  const canvas = document.createElement('canvas');
  const cursorInput = new CursorInput({ element: canvas });
  const render = vi.fn();
  const renderer = {
    three: { domElement: canvas, render },
    backend: 'webgl2',
    dispose: () => undefined,
    resize: () => undefined,
  } as unknown as GpuRenderer;

  const shaderContext: ShaderContextValue = {
    renderer,
    scene,
    camera,
    scheduler,
    registerOverlay: () => () => undefined,
    registerResample: () => () => undefined,
    registerPrePass: () => () => undefined,
    getCursorInput: () => cursorInput,
    canvasSize: { get: () => [800, 400, 1], on: () => () => undefined },
    timeGpu: () => () => undefined,
  };

  scheduler.add(() => render(scene, camera));
  scheduler.start();

  onTestFinished(() => {
    scheduler.dispose();
    cursorInput.dispose();
    vi.unstubAllGlobals();
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return <ShaderContext.Provider value={shaderContext}>{children}</ShaderContext.Provider>;
  }

  const meshes = () => scene.children.filter((child): child is Mesh => child instanceof Mesh);

  return { Wrapper, shaderContext, scene, scheduler, meshes, isFrameQueued, stepFrame };
}
