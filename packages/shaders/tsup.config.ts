import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/color.ts', 'src/defaults.ts', 'src/gamut.ts', 'src/poster.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  external: ['react', 'react-dom', /^three/],
});
