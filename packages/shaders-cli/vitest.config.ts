import { defineConfig } from 'vitest/config';

const config = {
  oxc: { tsconfig: { compilerOptions: { verbatimModuleSyntax: true } } },
  test: {
    name: '@camp-dev/shaders-cli',
    environment: 'node',
    include: ['src/**/*.test.ts'],
    passWithNoTests: true,
  },
};

export default defineConfig(config);
