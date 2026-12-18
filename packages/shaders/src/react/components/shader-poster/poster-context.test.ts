import { afterEach, describe, expect, it, vi } from 'vitest';

describe('PosterContext', () => {
  afterEach(() => {
    vi.resetModules();
  });

  it('returns the same context object across module re-evaluations', async () => {
    const firstEvaluation = await import('./poster-context.js');

    vi.resetModules();
    const secondEvaluation = await import('./poster-context.js');

    expect(secondEvaluation.PosterContext).toBe(firstEvaluation.PosterContext);
  });
});
