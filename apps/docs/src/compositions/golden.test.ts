import { describe, expect, it } from 'vitest';

import { generateFromStore, kebabCase } from './generate';
import { COMPOSITIONS } from './index';
import { readCompositionDefaults } from './read-defaults';
import { seedFields } from './seed-fields';
import { createCompositionStore, presetNames } from './store';

describe.each(COMPOSITIONS.map((composition) => [composition.slug, composition] as const))(
  '%s',
  (slug, composition) => {
    it.each(presetNames(composition))('matches the golden file for %s', async (preset) => {
      const fileName = preset === composition.defaultPresetName ? 'default' : kebabCase(preset);
      const defaults = await readCompositionDefaults(composition);
      const store = createCompositionStore(composition, defaults, seedFields);

      store.loadPreset(preset);

      await expect(generateFromStore(composition, defaults, store)).toMatchFileSnapshot(
        `./${slug}/generated/${fileName}.tsx`,
      );
    });
  },
);
