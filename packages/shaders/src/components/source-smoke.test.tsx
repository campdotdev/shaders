import type { ComponentType } from 'react';

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTestScene } from '../react/test-scene.js';
import { LinearGradient } from './index.js';

const sources: Array<{ name: string; Source: ComponentType; still: boolean }> = [
  { name: 'LinearGradient', Source: LinearGradient, still: true },
];

describe.each(sources)('$name with default props', ({ Source, still }) => {
  it('mounts one mesh and casts its vote', () => {
    const testScene = createTestScene();

    if (!still) testScene.scheduler.setIdle(true);
    render(<Source />, { wrapper: testScene.Wrapper });

    expect(testScene.scene.children).toHaveLength(1);
    expect(testScene.meshes()).toHaveLength(1);
    expect(testScene.scheduler.idle).toBe(still);
  });
});
