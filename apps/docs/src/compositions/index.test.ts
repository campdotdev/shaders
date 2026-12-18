import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { kebabCase, pascalCase } from './generate';
import { COMPOSITIONS } from './index';
import { compositionPoster } from './posters';
import { presetNames } from './store';

const PUBLIC_DIR = fileURLToPath(new URL('../../public', import.meta.url));

describe('COMPOSITIONS', () => {
  it('gives every composition its own slug', () => {
    const slugs = COMPOSITIONS.map(({ slug }) => slug);

    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('gives every stack entry an id of its own within its composition', () => {
    for (const composition of COMPOSITIONS) {
      const ids = composition.stack.map(({ id }) => id);

      expect(new Set(ids).size, composition.slug).toBe(ids.length);
    }
  });

  it('gives every composition a title that makes a component name', () => {
    for (const composition of COMPOSITIONS) {
      expect(pascalCase(composition.title), composition.slug).toMatch(/^[A-Z][A-Za-z0-9]*$/);
    }
  });

  it('gives every preset its own file name, the default included', () => {
    for (const composition of COMPOSITIONS) {
      const [, ...others] = presetNames(composition).map(kebabCase);
      const names = [kebabCase(composition.defaultPresetName), ...others];

      expect(new Set(names).size, composition.slug).toBe(names.length);
      expect(others, composition.slug).not.toContain('default');
    }
  });

  it('has a poster for every composition', () => {
    const missing = COMPOSITIONS.map(({ slug }) => compositionPoster(slug)).filter(
      (url) => !existsSync(`${PUBLIC_DIR}${url}`),
    );

    expect(missing).toEqual([]);
  });
});
