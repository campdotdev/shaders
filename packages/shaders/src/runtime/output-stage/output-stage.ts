import { type Camera, LinearSRGBColorSpace, NoToneMapping, type Scene } from 'three';
import type { ShaderNodeObject } from 'three/tsl';
import { pass, passTexture, renderOutput, uv, vec4 } from 'three/tsl';
import type { Node, WebGPURenderer } from 'three/webgpu';
import { NodeMaterial, QuadMesh } from 'three/webgpu';

import { dither } from '../../primitives/dither/dither.js';
import { createGpuTimer, type TimeGpu } from '../gpu-timer/gpu-timer.js';

export type PostProcessTransform = (input: ShaderNodeObject<Node>) => ShaderNodeObject<Node>;

export type Sampler = (coordinate: ShaderNodeObject<Node>) => ShaderNodeObject<Node>;

export type Resample = (sampleBeneath: Sampler) => Sampler;

export type UvTransform = (uv: ShaderNodeObject<Node>) => ShaderNodeObject<Node>;

export type Slot = object;

export type PrePass = () => void;

export interface OutputStage {
  registerOverlay: (transform: PostProcessTransform, slot?: Slot) => () => void;
  registerResample: (resample: Resample, slot?: Slot) => () => void;
  registerPrePass: (prePass: PrePass) => () => void;
  hasOverlays: () => boolean;
  timeGpu: TimeGpu;
  render: () => void;
  dispose: () => void;
}

function createOrderedList<T>() {
  const entries = new Map<Slot, { place: number; entry: T }>();
  const places = new WeakMap<Slot, number>();
  let nextPlace = 0;
  let ordered: T[] = [];

  const reorder = () => {
    ordered = [...entries.values()].sort((a, b) => a.place - b.place).map(({ entry }) => entry);
  };

  return {
    add(entry: T, slot: Slot): () => void {
      let place = places.get(slot);

      if (place === undefined) {
        place = nextPlace;
        nextPlace += 1;
        places.set(slot, place);
      }
      const added = { place, entry };

      entries.set(slot, added);
      reorder();

      return () => {
        if (entries.get(slot) !== added) return;
        entries.delete(slot);
        reorder();
      };
    },
    values: () => ordered,
  };
}

export function createOutputStage(
  renderer: WebGPURenderer,
  scene: Scene,
  camera: Camera,
): OutputStage {
  const outputMaterial = new NodeMaterial();

  outputMaterial.name = 'ShaderScene output';
  const outputQuad = new QuadMesh(outputMaterial);

  const overlays = createOrderedList<PostProcessTransform>();
  const resamples = createOrderedList<Resample>();
  const prePasses = new Map<symbol, PrePass>();
  const scenePass = pass(scene, camera, { depthBuffer: false });
  const gpuTimer = createGpuTimer(renderer);

  const rebuildOutputNode = () => {
    const scenePassTexture = passTexture(scenePass, scenePass.getTexture('output'));
    const sampleScene: Sampler = (coordinate) => scenePassTexture.uv(coordinate);
    const sampleTop = resamples
      .values()
      .reduce((sampleBeneath, resample) => resample(sampleBeneath), sampleScene);
    const basePassNode = resamples.values().length === 0 ? vec4(scenePass) : vec4(sampleTop(uv()));

    const composed = overlays
      .values()
      .reduce((currentPipeline, transform) => transform(currentPipeline), basePassNode);

    const { toneMapping, outputColorSpace } = renderer;

    outputMaterial.fragmentNode = dither(renderOutput(composed)).context({
      toneMapping,
      outputColorSpace,
    });
    outputMaterial.needsUpdate = true;
  };

  rebuildOutputNode();

  return {
    registerOverlay(transform, slot = {}) {
      const remove = overlays.add(transform, slot);

      rebuildOutputNode();

      return () => {
        remove();
        rebuildOutputNode();
      };
    },

    registerResample(resample, slot = {}) {
      const remove = resamples.add(resample, slot);

      rebuildOutputNode();

      return () => {
        remove();
        rebuildOutputNode();
      };
    },

    registerPrePass(prePass) {
      const key = Symbol('pre-pass');

      prePasses.set(key, prePass);

      return () => {
        prePasses.delete(key);
      };
    },

    hasOverlays: () => overlays.values().length > 0,

    timeGpu: gpuTimer.start,

    render() {
      gpuTimer.measure(() => {
        for (const prePass of prePasses.values()) prePass();
        const { toneMapping, outputColorSpace } = renderer;

        renderer.toneMapping = NoToneMapping;
        renderer.outputColorSpace = LinearSRGBColorSpace;
        try {
          outputQuad.render(renderer);
        } finally {
          renderer.toneMapping = toneMapping;
          renderer.outputColorSpace = outputColorSpace;
        }
      });
    },

    dispose() {
      outputMaterial.dispose();
    },
  };
}
