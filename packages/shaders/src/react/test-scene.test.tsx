import { describe, expect, it, vi } from 'vitest';

import { createTestScene } from './test-scene.js';

describe('createTestScene', () => {
  it('runs every scene in a test on one frame queue, as a browser page does', () => {
    const first = createTestScene();
    const second = createTestScene();
    const drawFirst = vi.fn();
    const drawSecond = vi.fn();

    first.scheduler.add(drawFirst);
    second.scheduler.add(drawSecond);
    first.stepFrame();
    second.stepFrame();

    expect(drawFirst).toHaveBeenCalledTimes(2);
    expect(drawSecond).toHaveBeenCalledTimes(2);
    expect(first.isFrameQueued()).toBe(true);
  });

  it("keeps one scene's frame when another scene stops", () => {
    const first = createTestScene();
    const second = createTestScene();
    const drawSecond = vi.fn();

    second.scheduler.add(drawSecond);
    first.scheduler.stop();
    second.stepFrame();

    expect(drawSecond).toHaveBeenCalledOnce();
  });
});
