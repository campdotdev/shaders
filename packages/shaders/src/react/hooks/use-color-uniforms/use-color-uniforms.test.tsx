import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTestScene } from '../../test-scene.js';
import { useColorUniforms } from './use-color-uniforms.js';

const RED = '#ff0000';
const GREEN = '#00ff00';
const BLUE = '#0000ff';

const setup = (colors: string[]) => {
  const testScene = createTestScene();
  const hook = renderHook((current: string[]) => useColorUniforms(current), {
    initialProps: colors,
    wrapper: testScene.Wrapper,
  });
  const values = () => hook.result.current.colorUniforms().map(({ value }) => value.toArray());

  testScene.scheduler.setIdle(true);
  testScene.stepFrame();
  testScene.stepFrame();

  return { ...hook, testScene, values };
};

describe('useColorUniforms', () => {
  it('writes a new color into the same uniforms, moves the revision, and asks for a frame', () => {
    const { result, rerender, testScene, values } = setup([RED, BLUE]);
    const [first] = result.current.colorUniforms();
    const before = result.current.revision.current;

    expect(testScene.isFrameQueued()).toBe(false);
    rerender([GREEN, BLUE]);

    expect(result.current.colorUniforms()[0]).toBe(first);
    expect(values()).toEqual([
      [0, 1, 0],
      [0, 0, 1],
    ]);
    expect(result.current.revision.current).toBeGreaterThan(before);
    expect(testScene.isFrameQueued()).toBe(true);
  });

  it('follows the list as colors are added and removed', () => {
    const { rerender, values } = setup([RED]);

    rerender([GREEN, BLUE, RED]);
    expect(values()).toEqual([
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 0],
    ]);
    rerender([BLUE]);
    expect(values()).toEqual([[0, 0, 1]]);
  });

  it('does nothing when a new array holds the same colors', () => {
    const { result, rerender, testScene } = setup([RED, BLUE]);
    const before = result.current.revision.current;

    rerender([RED, BLUE]);

    expect(result.current.revision.current).toBe(before);
    expect(testScene.isFrameQueued()).toBe(false);
  });
});
