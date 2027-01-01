import type { ReactElement } from 'react';

import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createTestScene } from '../react/test-scene.js';
import {
  Aurora,
  Blobs,
  ConicGradient,
  DotField,
  FractalNoise,
  GodRays,
  LinearGradient,
  LiquidGradient,
  PaletteMap,
  RadialGradient,
  SimplexNoise,
  Voronoi,
  WaveLines,
} from './index.js';

const RED = '#ff0000';
const GREEN = '#00ff00';
const BLUE = '#0000ff';

const stops = (...colors: string[]) => colors.map((color) => ({ color }));

const withColors: Array<[string, (...colors: string[]) => ReactElement]> = [
  ['Aurora', (...colors) => <Aurora speed={0} stops={stops(...colors)} />],
  ['Blobs', (...colors) => <Blobs speed={0} stops={stops(...colors)} />],
  ['ConicGradient', (...colors) => <ConicGradient speed={0} stops={stops(...colors)} />],
  ['FractalNoise', (...colors) => <FractalNoise speed={0} stops={stops(...colors)} />],
  ['GodRays', (...colors) => <GodRays colors={colors} speed={0} />],
  ['LinearGradient', (...colors) => <LinearGradient speed={0} stops={stops(...colors)} />],
  ['LiquidGradient', (...colors) => <LiquidGradient speed={0} stops={stops(...colors)} />],
  ['RadialGradient', (...colors) => <RadialGradient speed={0} stops={stops(...colors)} />],
  ['SimplexNoise', (...colors) => <SimplexNoise speed={0} stops={stops(...colors)} />],
  ['Voronoi', (...colors) => <Voronoi speed={0} stops={stops(...colors)} />],
  ['WaveLines', (...colors) => <WaveLines lines={[{ color: colors }]} speed={0} />],
];

describe.each(withColors)('%s', (_name, element) => {
  const mount = () => {
    const testScene = createTestScene();
    const { rerender } = render(element(RED, BLUE), { wrapper: testScene.Wrapper });

    testScene.stepFrame();

    return { testScene, rerender, material: testScene.meshes()[0]?.material };
  };

  it('keeps its material when a color changes', () => {
    const { testScene, rerender, material } = mount();

    rerender(element(GREEN, BLUE));

    expect(material).toBeDefined();
    expect(testScene.meshes()).toHaveLength(1);
    expect(testScene.meshes()[0]?.material).toBe(material);
    expect(testScene.isFrameQueued()).toBe(true);
  });

  it('builds a new material when a color is added', () => {
    const { testScene, rerender, material } = mount();

    rerender(element(RED, GREEN, BLUE));

    expect(testScene.meshes()).toHaveLength(1);
    expect(testScene.meshes()[0]?.material).not.toBe(material);
  });
});

describe('DotField', () => {
  it('keeps its material when its color changes', () => {
    const testScene = createTestScene();
    const { rerender } = render(<DotField color={RED} speed={0} />, {
      wrapper: testScene.Wrapper,
    });
    const material = testScene.meshes()[0]?.material;

    testScene.stepFrame();
    rerender(<DotField color={GREEN} speed={0} />);

    expect(material).toBeDefined();
    expect(testScene.meshes()[0]?.material).toBe(material);
    expect(testScene.isFrameQueued()).toBe(true);
  });
});

describe('PaletteMap', () => {
  it('registers its pass again when a color is added, not when one changes', () => {
    const testScene = createTestScene();
    const registerResample = vi.spyOn(testScene.shaderContext, 'registerResample');
    const { rerender } = render(<PaletteMap colors={[RED, BLUE]} />, {
      wrapper: testScene.Wrapper,
    });
    const registrations = registerResample.mock.calls.length;

    rerender(<PaletteMap colors={[GREEN, BLUE]} />);
    expect(registerResample).toHaveBeenCalledTimes(registrations);

    rerender(<PaletteMap colors={[GREEN, BLUE, RED]} />);
    expect(registerResample).toHaveBeenCalledTimes(registrations + 1);
  });
});

describe.each([
  ['ConicGradient', ConicGradient],
  ['RadialGradient', RadialGradient],
])('%s in a still scene', (_name, Gradient) => {
  it.each([
    ['a stop moves', { stops: [{ color: RED }, { color: BLUE, position: 0.5 }] }],
    ['colorSpace changes', { colorSpace: 'oklch' as const }],
    ['hueInterpolation changes', { hueInterpolation: 'longer' as const }],
  ])('repaints when %s', (_change, props) => {
    const testScene = createTestScene();
    const still = { speed: 0, stops: stops(RED, BLUE) };
    const { rerender } = render(<Gradient {...still} />, { wrapper: testScene.Wrapper });

    testScene.stepFrame();
    expect(testScene.isFrameQueued()).toBe(false);
    rerender(<Gradient {...still} {...props} />);

    expect(testScene.isFrameQueued()).toBe(true);
  });
});
