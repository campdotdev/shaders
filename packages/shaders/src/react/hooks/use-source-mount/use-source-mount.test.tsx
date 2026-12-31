import { renderHook } from '@testing-library/react';
import { vec3 } from 'three/tsl';
import type { Material, Mesh, MeshBasicNodeMaterial } from 'three/webgpu';
import { describe, expect, it, vi } from 'vitest';

import { ShaderContext } from '../../context/shader-context.js';
import { createTestScene } from '../../test-scene.js';
import type { AnimatableSignal } from '../animatable-signal/animatable-signal.js';
import type { SourceSpeeds } from './is-still.js';
import { type SourceMountOptions, useSourceMount } from './use-source-mount.js';

const makeSource = (options: Partial<SourceMountOptions> = {}): SourceMountOptions => ({
  build: () => vec3(1, 0, 0),
  bakedKey: 'red',
  speeds: [0],
  ...options,
});

const materialOf = (mesh: Mesh | undefined) => mesh?.material as MeshBasicNodeMaterial;

const watchDisposal = (mesh: Mesh | undefined) => {
  const onMaterial = vi.fn();
  const onGeometry = vi.fn();

  (mesh?.material as Material).addEventListener('dispose', onMaterial);
  mesh?.geometry.addEventListener('dispose', onGeometry);

  return { onMaterial, onGeometry };
};

const mountSource = (
  testScene: ReturnType<typeof createTestScene>,
  options: Partial<SourceMountOptions> = {},
) =>
  renderHook(useSourceMount, {
    wrapper: testScene.Wrapper,
    initialProps: makeSource(options),
  });

const parkBesideIdleVoter = (testScene: ReturnType<typeof createTestScene>) => {
  testScene.scheduler.setIdle(true);
  testScene.stepFrame();
  expect(testScene.isFrameQueued()).toBe(false);
};

describe('useSourceMount', () => {
  it('adds one mesh that draws the built color node', () => {
    const testScene = createTestScene();
    const colorNode = vec3(1, 0, 0);

    mountSource(testScene, { build: () => colorNode });

    expect(testScene.scene.children).toHaveLength(1);
    expect(materialOf(testScene.meshes()[0]).colorNode).toBe(colorNode);
  });

  it('hands build the enclosing scene', () => {
    const testScene = createTestScene();
    const build = vi.fn(() => vec3(1, 0, 0));

    mountSource(testScene, { build });

    expect(build).toHaveBeenCalledExactlyOnceWith(testScene.shaderContext);
  });

  it('removes the mesh and disposes its material and geometry on unmount', () => {
    const testScene = createTestScene();
    const { unmount } = mountSource(testScene);
    const { onMaterial, onGeometry } = watchDisposal(testScene.meshes()[0]);

    unmount();

    expect(testScene.scene.children).toHaveLength(0);
    expect(onMaterial).toHaveBeenCalledOnce();
    expect(onGeometry).toHaveBeenCalledOnce();
  });

  it('queues a frame when a still Source unmounts from a scene another vote keeps parked', () => {
    const testScene = createTestScene();
    const { unmount } = mountSource(testScene);

    parkBesideIdleVoter(testScene);
    unmount();

    expect(testScene.scheduler.idle).toBe(true);
    expect(testScene.isFrameQueued()).toBe(true);
  });

  it('calls the returned dispose once per rebuild and once on unmount', () => {
    const testScene = createTestScene();
    const disposeFirst = vi.fn();
    const disposeSecond = vi.fn();
    const { rerender, unmount } = mountSource(testScene, {
      build: () => ({ colorNode: vec3(1, 0, 0), dispose: disposeFirst }),
    });

    expect(testScene.meshes()).toHaveLength(1);
    expect(disposeFirst).not.toHaveBeenCalled();

    rerender(
      makeSource({
        build: () => ({ colorNode: vec3(0, 0, 1), dispose: disposeSecond }),
        bakedKey: 'blue',
      }),
    );
    expect(disposeFirst).toHaveBeenCalledOnce();
    expect(disposeSecond).not.toHaveBeenCalled();

    unmount();
    expect(disposeFirst).toHaveBeenCalledOnce();
    expect(disposeSecond).toHaveBeenCalledOnce();
  });

  it('draws the color node of a build that also returns a dispose', () => {
    const testScene = createTestScene();
    const colorNode = vec3(1, 0, 0);

    mountSource(testScene, { build: () => ({ colorNode, dispose: () => undefined }) });

    expect(materialOf(testScene.meshes()[0]).colorNode).toBe(colorNode);
  });

  it('adds no mesh when build returns null, and mounts once a rebuild can draw', () => {
    const testScene = createTestScene();
    const { rerender } = mountSource(testScene, { build: () => null });

    expect(testScene.scene.children).toHaveLength(0);

    rerender(makeSource({ bakedKey: 'blue' }));
    expect(testScene.scene.children).toHaveLength(1);
  });

  it('leaves one mesh after the Strict Mode double mount', () => {
    const testScene = createTestScene();
    const build = vi.fn(() => vec3(1, 0, 0));

    renderHook(() => useSourceMount(makeSource({ build })), {
      wrapper: testScene.Wrapper,
      reactStrictMode: true,
    });

    expect(build).toHaveBeenCalledTimes(2);
    expect(testScene.scene.children).toHaveLength(1);
  });

  it('swaps the mesh and queues a frame on a parked scene when bakedKey changes', () => {
    const testScene = createTestScene();
    const { rerender } = mountSource(testScene);
    const [firstMesh] = testScene.meshes();
    const { onMaterial, onGeometry } = watchDisposal(firstMesh);
    const blue = vec3(0, 0, 1);

    parkBesideIdleVoter(testScene);
    rerender(makeSource({ build: () => blue, bakedKey: 'blue' }));

    const [secondMesh] = testScene.meshes();

    expect(testScene.scene.children).toHaveLength(1);
    expect(secondMesh).not.toBe(firstMesh);
    expect(materialOf(secondMesh).colorNode).toBe(blue);
    expect(onMaterial).toHaveBeenCalledOnce();
    expect(onGeometry).toHaveBeenCalledOnce();
    expect(testScene.isFrameQueued()).toBe(true);
  });

  it('queues a frame when a still Source mounts into a parked scene', () => {
    const testScene = createTestScene();

    parkBesideIdleVoter(testScene);
    mountSource(testScene);

    expect(testScene.isFrameQueued()).toBe(true);
  });

  it('moves the Source when the enclosing scene changes', () => {
    const firstScene = createTestScene();
    const secondScene = createTestScene();
    const source = makeSource();
    let { shaderContext } = firstScene;
    const { rerender } = renderHook(() => useSourceMount(source), {
      wrapper: ({ children }) => (
        <ShaderContext.Provider value={shaderContext}>{children}</ShaderContext.Provider>
      ),
    });

    expect(firstScene.meshes()).toHaveLength(1);

    ({ shaderContext } = secondScene);
    rerender();

    expect(firstScene.scene.children).toHaveLength(0);
    expect(secondScene.meshes()).toHaveLength(1);
  });

  it('keeps the material and the parked scene when bakedKey is unchanged', () => {
    const testScene = createTestScene();
    const { rerender } = mountSource(testScene);
    const material = materialOf(testScene.meshes()[0]);

    parkBesideIdleVoter(testScene);
    rerender(makeSource({ build: () => vec3(1, 0, 0) }));

    expect(materialOf(testScene.meshes()[0])).toBe(material);
    expect(testScene.isFrameQueued()).toBe(false);
  });

  const signalAtZero: AnimatableSignal<number> = { get: () => 0, on: () => () => undefined };

  it.each<{ dials: string; speeds: SourceSpeeds; parks: boolean }>([
    { dials: 'only literal zeros', speeds: [0, 0], parks: true },
    { dials: 'a nonzero speed', speeds: [0, 0.5], parks: false },
    { dials: 'a signal that reads 0', speeds: [0, signalAtZero], parks: false },
    { dials: "'always'", speeds: 'always', parks: false },
  ])('beside an idle voter, speeds of $dials parks the scene: $parks', ({ speeds, parks }) => {
    const testScene = createTestScene();

    testScene.scheduler.setIdle(true);
    mountSource(testScene, { speeds });
    testScene.stepFrame();

    expect(testScene.isFrameQueued()).toBe(!parks);
  });

  it('parks a scene whose only component is a still Source', () => {
    const testScene = createTestScene();

    mountSource(testScene, { speeds: [0] });
    expect(testScene.isFrameQueued()).toBe(true);
    testScene.stepFrame();

    expect(testScene.isFrameQueued()).toBe(false);
  });

  it.each([
    [undefined, false, false],
    ['opaque', false, false],
    ['straight', true, false],
    ['premultiplied', true, true],
  ] as const)(
    'with alpha %s sets transparent %s and premultipliedAlpha %s',
    (alpha, transparent, premultipliedAlpha) => {
      const testScene = createTestScene();

      mountSource(testScene, { alpha });

      expect(materialOf(testScene.meshes()[0])).toMatchObject({ transparent, premultipliedAlpha });
    },
  );

  it('builds nothing outside a scene', () => {
    const build = vi.fn(() => vec3(1, 0, 0));

    renderHook(() => useSourceMount(makeSource({ build })));

    expect(build).not.toHaveBeenCalled();
  });
});
