import { describe, expect, it } from 'vitest';

import { resolvePlaywright } from './playwright.js';

describe('resolvePlaywright', () => {
  it('returns the playwright module if installed in the project', async () => {
    const cliRoot = new URL('../../', import.meta.url).pathname;
    const pw = await resolvePlaywright(cliRoot);

    expect(pw).toBeDefined();
    expect(typeof pw.chromium.launch).toBe('function');
  });

  it('throws a helpful error when playwright is missing', async () => {
    const { mkdtemp } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = await mkdtemp(join(tmpdir(), 'shaders-no-pw-'));

    await expect(resolvePlaywright(dir)).rejects.toThrow(/Install playwright to use this command/);
  });
});
