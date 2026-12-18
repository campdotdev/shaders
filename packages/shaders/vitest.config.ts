import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const config = {
  plugins: [react()],
  oxc: { tsconfig: { compilerOptions: { verbatimModuleSyntax: true } } },
  test: {
    name: '@camp-dev/shaders',
    environment: 'happy-dom',
    globals: false,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    passWithNoTests: true,
    setupFiles: ['./src/react/test-setup.ts'],
  },
};

export default defineConfig(config);
