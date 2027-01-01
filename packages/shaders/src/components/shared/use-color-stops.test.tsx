import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTestScene } from '../../react/test-scene.js';
import type { ColorStop } from './color.js';
import { useColorStops } from './use-color-stops.js';

const RED_TO_BLUE: ColorStop[] = [{ color: '#ff0000' }, { color: '#0000ff' }];

describe('useColorStops', () => {
  it('writes a new color into the uniform the shader already reads', () => {
    const { Wrapper } = createTestScene();
    const { result, rerender } = renderHook((stops: ColorStop[]) => useColorStops(stops), {
      initialProps: RED_TO_BLUE,
      wrapper: Wrapper,
    });
    const [first] = result.current.rampStops();
    const { stopsKey } = result.current;

    rerender([{ color: '#00ff00' }, { color: '#0000ff' }]);

    expect(result.current.stopsKey).toBe(stopsKey);
    expect(result.current.rampStops()[0]?.color).toBe(first?.color);
    expect(first?.color).toHaveProperty('value.x', 0);
    expect(first?.color).toHaveProperty('value.y', 1);
  });

  it('changes its key when a stop moves', () => {
    const { Wrapper } = createTestScene();
    const { result, rerender } = renderHook((stops: ColorStop[]) => useColorStops(stops), {
      initialProps: RED_TO_BLUE,
      wrapper: Wrapper,
    });
    const { stopsKey } = result.current;

    rerender([{ color: '#ff0000', position: 0.5 }, { color: '#0000ff' }]);

    expect(result.current.stopsKey).not.toBe(stopsKey);
  });
});
