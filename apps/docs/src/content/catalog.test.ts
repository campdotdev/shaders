import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { getComponentsCatalog, slugForComponentName } from './catalog';

const POSTERS_DIR = fileURLToPath(new URL('../../public/posters', import.meta.url));

describe('getComponentsCatalog', () => {
  it('prints the label override where one exists and the prettified slug elsewhere', async () => {
    const catalog = await getComponentsCatalog();
    const ledWall = catalog.find((record) => record.url === '/components/led-wall');
    const dotField = catalog.find((record) => record.url === '/components/dot-field');

    expect(ledWall?.label).toBe('LED Wall');
    expect(ledWall?.componentName).toBe('LedWall');
    expect(dotField?.label).toBe('Dot Field');
  });

  it('has a poster file for every component', async () => {
    const catalog = await getComponentsCatalog();
    const missing = catalog
      .map((record) => record.url.replace('/components/', ''))
      .filter(
        (slug) =>
          !existsSync(`${POSTERS_DIR}/${slug}.jpg`) && !existsSync(`${POSTERS_DIR}/${slug}.png`),
      );

    expect(missing).toEqual([]);
  });
});

describe('slugForComponentName', () => {
  it('runs the PascalCase rule backwards', () => {
    expect(slugForComponentName('LedWall')).toBe('led-wall');
    expect(slugForComponentName('Grain')).toBe('grain');
    expect(slugForComponentName('LEDWall')).toBeUndefined();
  });
});
