import { OrthographicCamera, Scene } from 'three';
import { type ShaderNodeObject, vec2 } from 'three/tsl';
import {
  type Node,
  type NodeMaterial,
  NodeUpdateType,
  type PassNode,
  type QuadMesh,
  type TextureNode,
  type WebGPURenderer,
} from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';

import {
  createOutputStage,
  type PostProcessTransform,
  type Resample,
  type UvTransform,
} from './output-stage.js';

function makeRenderer() {
  return { render: vi.fn(), toneMapping: 3, outputColorSpace: 'srgb' } as unknown as WebGPURenderer;
}

const drawnQuad = (renderer: WebGPURenderer) =>
  vi.mocked(renderer.render).mock.calls.at(-1)?.[0] as QuadMesh | undefined;

const warpResample =
  (warp: UvTransform): Resample =>
  (sampleBeneath) =>
  (coordinate) =>
    sampleBeneath(warp(coordinate));

const sampleTwice: Resample = (sampleBeneath) => (coordinate) =>
  sampleBeneath(coordinate).add(sampleBeneath(coordinate.add(vec2(0.1, 0))));

const isScreenCoordinate = (node: ShaderNodeObject<Node> | undefined) =>
  (node as unknown as { getAttributeName?: () => string } | undefined)?.getAttributeName?.() ===
  'uv';

function sceneReads(material: NodeMaterial): TextureNode[] {
  const reads = new Map<number, TextureNode>();

  material.fragmentNode?.traverse((node) => {
    if (!('passNode' in node)) return;
    const read = node as unknown as TextureNode;

    if (read.uvNode !== null) reads.set(read.id, read);
  });

  return [...reads.values()];
}

function renderedMaterial() {
  const renderer = makeRenderer();
  const stage = createOutputStage(renderer, new Scene(), new OrthographicCamera());

  stage.render();

  return { stage, material: drawnQuad(renderer)?.material as NodeMaterial };
}

describe('createOutputStage', () => {
  it('draws one quad and restores the renderer settings after the draw', () => {
    const renderer = makeRenderer();
    const stage = createOutputStage(renderer, new Scene(), new OrthographicCamera());

    stage.render();

    expect(renderer.render).toHaveBeenCalledTimes(1);
    expect(drawnQuad(renderer)?.isQuadMesh).toBe(true);
    expect(renderer.toneMapping).toBe(3);
    expect(renderer.outputColorSpace).toBe('srgb');
  });

  it('restores the renderer settings when the draw throws', () => {
    const renderer = makeRenderer();
    const stage = createOutputStage(renderer, new Scene(), new OrthographicCamera());

    vi.mocked(renderer.render).mockImplementationOnce(() => {
      throw new Error('device lost');
    });

    expect(() => stage.render()).toThrow('device lost');
    expect(renderer.toneMapping).toBe(3);
    expect(renderer.outputColorSpace).toBe('srgb');
  });

  it('gives every stage its own quad and material', () => {
    const first = makeRenderer();
    const second = makeRenderer();

    createOutputStage(first, new Scene(), new OrthographicCamera()).render();
    createOutputStage(second, new Scene(), new OrthographicCamera()).render();

    const firstQuad = drawnQuad(first);
    const secondQuad = drawnQuad(second);

    expect(firstQuad).toBeDefined();
    expect(firstQuad).not.toBe(secondQuad);
    expect(firstQuad?.material).not.toBe(secondQuad?.material);
  });

  it('counts overlays and rebuilds the output when one registers or leaves', () => {
    const renderer = makeRenderer();
    const stage = createOutputStage(renderer, new Scene(), new OrthographicCamera());

    stage.render();
    const material = drawnQuad(renderer)?.material as { version: number };
    const versionBefore = material.version;

    expect(stage.hasOverlays()).toBe(false);

    const remove = stage.registerOverlay((input) => input);

    expect(stage.hasOverlays()).toBe(true);
    expect(material.version).toBeGreaterThan(versionBefore);

    const versionWithOverlay = material.version;

    remove();
    expect(stage.hasOverlays()).toBe(false);
    expect(material.version).toBeGreaterThan(versionWithOverlay);
  });

  it('reads the scene through resamples only while one is registered', () => {
    const { stage, material } = renderedMaterial();
    const versionBefore = material.version;

    expect(sceneReads(material)).toHaveLength(0);

    const remove = stage.registerResample(warpResample((coordinate) => coordinate));

    expect(material.version).toBeGreaterThan(versionBefore);
    expect(sceneReads(material)).toHaveLength(1);

    const versionWithResample = material.version;

    remove();
    expect(material.version).toBeGreaterThan(versionWithResample);
    expect(sceneReads(material)).toHaveLength(0);
  });

  it('moves the screen coordinate through the last-registered UV warp first', () => {
    const { stage, material } = renderedMaterial();
    const calls: Array<{ warp: string; coordinate: ShaderNodeObject<Node> }> = [];
    const firstOutput = vec2(0.5, 0.5);
    const secondOutput = vec2(0.25, 0.75);

    stage.registerResample(
      warpResample((coordinate) => {
        calls.push({ warp: 'first', coordinate });

        return firstOutput;
      }),
    );
    calls.length = 0;
    stage.registerResample(
      warpResample((coordinate) => {
        calls.push({ warp: 'second', coordinate });

        return secondOutput;
      }),
    );

    expect(calls.map(({ warp }) => warp)).toEqual(['second', 'first']);
    expect(isScreenCoordinate(calls[0]?.coordinate)).toBe(true);
    expect(calls[1]?.coordinate).toBe(secondOutput);
    expect(sceneReads(material).map((read) => read.uvNode)).toEqual([firstOutput]);
  });

  it('puts a resample registered again under its slot back in its place', () => {
    const { stage } = renderedMaterial();
    const calls: string[] = [];
    const recording = (name: string) =>
      warpResample((coordinate) => {
        calls.push(name);

        return coordinate;
      });
    const firstSlot = {};
    const removeFirst = stage.registerResample(recording('first'), firstSlot);

    stage.registerResample(recording('second'));
    removeFirst();
    calls.length = 0;
    stage.registerResample(recording('first again'), firstSlot);

    expect(calls).toEqual(['second', 'first again']);
  });

  it('puts an overlay registered again under its slot back in its place', () => {
    const { stage } = renderedMaterial();
    const calls: string[] = [];
    const recording =
      (name: string): PostProcessTransform =>
      (input) => {
        calls.push(name);

        return input;
      };
    const firstSlot = {};
    const removeFirst = stage.registerOverlay(recording('first'), firstSlot);

    stage.registerOverlay(recording('second'));
    removeFirst();
    calls.length = 0;
    stage.registerOverlay(recording('first again'), firstSlot);

    expect(calls).toEqual(['first again', 'second']);
  });

  it('leaves a newer entry under the same slot when an old remover runs', () => {
    const { stage, material } = renderedMaterial();
    const slot = {};
    const passThrough = warpResample((coordinate) => coordinate);
    const removeOld = stage.registerResample(passThrough, slot);

    stage.registerResample(passThrough, slot);
    removeOld();

    expect(sceneReads(material)).toHaveLength(1);
  });

  it('lets a resample sample the image beneath it more than once', () => {
    const { stage, material } = renderedMaterial();
    let warpRuns = 0;

    stage.registerResample(
      warpResample((coordinate) => {
        warpRuns += 1;

        return coordinate;
      }),
    );
    warpRuns = 0;
    stage.registerResample(sampleTwice);

    expect(warpRuns).toBe(2);
    expect(sceneReads(material)).toHaveLength(2);
  });

  it('reads the scene texture without the texture matrix', () => {
    const { stage, material } = renderedMaterial();

    stage.registerResample(sampleTwice);

    const reads = sceneReads(material);

    expect(reads).toHaveLength(2);
    expect(reads.map((read) => read.updateMatrix)).toEqual([false, false]);
  });

  it('draws every pre-pass before the scene, in the order they registered, until removed', () => {
    const renderer = makeRenderer();
    const stage = createOutputStage(renderer, new Scene(), new OrthographicCamera());
    const draws: string[] = [];

    vi.mocked(renderer.render).mockImplementation(() => {
      draws.push('scene');

      return undefined;
    });
    stage.registerPrePass(() => draws.push('first'));
    const removeSecond = stage.registerPrePass(() => draws.push('second'));

    stage.render();
    removeSecond();
    stage.render();

    expect(draws).toEqual(['first', 'second', 'scene', 'first', 'scene']);
  });

  it('renders the scene pass without a depth buffer', () => {
    const renderer = makeRenderer();
    const stage = createOutputStage(renderer, new Scene(), new OrthographicCamera());

    stage.render();
    const material = drawnQuad(renderer)?.material as NodeMaterial;
    const scenePasses = new Set<PassNode>();

    material.fragmentNode?.traverse((node) => {
      if ('isPassNode' in node) scenePasses.add(node as PassNode);
    });

    expect(scenePasses.size).toBe(1);
    expect([...scenePasses][0]?.renderTarget.depthBuffer).toBe(false);
  });

  it('hands a resample a sampler whose reads carry the scene pass', () => {
    const { stage } = renderedMaterial();
    let read: ShaderNodeObject<Node> | undefined;

    stage.registerResample((sampleBeneath) => {
      read = sampleBeneath(vec2(0.5, 0.5));

      return sampleBeneath;
    });
    const scenePasses = new Set<PassNode>();

    read?.traverse((node) => {
      if ('isPassNode' in node) scenePasses.add(node as PassNode);
    });

    expect(scenePasses.size).toBe(1);
    expect([...scenePasses][0]?.updateBeforeType).toBe(NodeUpdateType.FRAME);
  });

  it('disposes the quad material', () => {
    const renderer = makeRenderer();
    const stage = createOutputStage(renderer, new Scene(), new OrthographicCamera());

    stage.render();
    const material = drawnQuad(renderer)?.material as { dispose: () => void };
    const dispose = vi.spyOn(material, 'dispose');

    stage.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  });
});
