import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTestScene } from '../../react/test-scene.js';
import { LinearGradient, type LinearGradientProps } from './linear-gradient.js';

const still: LinearGradientProps = {
  speed: 0,
  stops: [{ color: '#ff0000' }, { color: '#0000ff' }],
};

const parkGradient = () => {
  const testScene = createTestScene();
  const { rerender } = render(<LinearGradient {...still} />, { wrapper: testScene.Wrapper });

  testScene.stepFrame();
  expect(testScene.isFrameQueued()).toBe(false);

  return { testScene, rerender, material: testScene.meshes()[0]?.material };
};

describe('LinearGradient at speed 0', () => {
  it.each<[string, LinearGradientProps]>([
    ['stops', { stops: [{ color: '#ff0000' }, { color: '#0000ff', position: 0.5 }] }],
    ['colorSpace', { colorSpace: 'oklch' }],
    ['hueInterpolation', { hueInterpolation: 'longer' }],
  ])('repaints a parked scene with a new material when %s changes', (_prop, change) => {
    const { testScene, rerender, material } = parkGradient();

    rerender(<LinearGradient {...still} {...change} />);

    expect(testScene.meshes()).toHaveLength(1);
    expect(testScene.meshes()[0]?.material).not.toBe(material);
    expect(testScene.isFrameQueued()).toBe(true);
  });

  it('keeps its material when a new stops array holds the same stops', () => {
    const { testScene, rerender, material } = parkGradient();

    rerender(<LinearGradient {...still} stops={still.stops?.map((stop) => ({ ...stop }))} />);

    expect(testScene.meshes()[0]?.material).toBe(material);
  });
});
