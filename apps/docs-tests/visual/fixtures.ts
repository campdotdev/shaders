import { test as base } from '@playwright/test';

export const test = base.extend({
  context: async ({ context }, use) => {
    await context.addInitScript(() => {
      if (new URLSearchParams(window.location.search).get('visualTest') === '1') {
        new MutationObserver((_mutations, observer) => {
          if (!document.documentElement) return;
          document.documentElement.dataset.visualTest = '1';
          observer.disconnect();
        }).observe(document, { childList: true });
      }

      const nativeMatchMedia = window.matchMedia.bind(window);

      window.matchMedia = (query: string): MediaQueryList => {
        const result = nativeMatchMedia(query);

        if (query.includes('color-gamut') && query.includes('p3')) {
          return new Proxy(result, {
            get(target, property, receiver) {
              if (property === 'matches') return false;
              const value = Reflect.get(target, property, receiver);

              return typeof value === 'function' ? value.bind(target) : value;
            },
          });
        }

        return result;
      };
    });

    // eslint-disable-next-line react-hooks/rules-of-hooks
    await use(context);
  },
});

export { expect } from '@playwright/test';
