import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const config = {
  oxc: { tsconfig: { compilerOptions: { verbatimModuleSyntax: true } } },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    name: '@shaders/docs',
    include: ['src/**/*.test.{ts,tsx}'],
    passWithNoTests: true,
  },
};

export default defineConfig(config);
