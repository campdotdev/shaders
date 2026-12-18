import type { NextConfig } from 'next';

import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);

const threeMain = require.resolve('three');
const threeDir = resolve(threeMain, '..', '..');

const shadersSrc = resolve(import.meta.dirname, '..', '..', 'packages', 'shaders', 'src');

interface WebpackConfig {
  resolve?: {
    alias?: Record<string, string>;
  };
  module?: {
    rules?: Array<{
      include?: string;
      resolve?: { extensionAlias?: Record<string, string[]> };
    }>;
  };
}

const devRouteExtensions = process.env.INCLUDE_DEV_ROUTES === '1' ? ['dev.tsx', 'dev.ts'] : [];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'export',
  images: { unoptimized: true },
  pageExtensions: [...devRouteExtensions, 'tsx', 'ts', 'jsx', 'js'],
  eslint: { ignoreDuringBuilds: true },
  transpilePackages: ['@camp-dev/shaders'],
  webpack(config: WebpackConfig): WebpackConfig {
    config.resolve = config.resolve ?? {};
    const webgpuBundle = resolve(threeDir, 'build/three.webgpu.js');

    config.resolve.alias = {
      ...config.resolve.alias,
      three$: webgpuBundle,
      'three/webgpu$': webgpuBundle,
      'three/tsl$': webgpuBundle,
      '@camp-dev/shaders$': resolve(shadersSrc, 'index.ts'),
      '@camp-dev/shaders/color$': resolve(shadersSrc, 'color.ts'),
      '@camp-dev/shaders/defaults$': resolve(shadersSrc, 'defaults.ts'),
      '@camp-dev/shaders/gamut$': resolve(shadersSrc, 'gamut.ts'),
      '@camp-dev/shaders/poster$': resolve(shadersSrc, 'poster.ts'),
    };

    config.module = config.module ?? {};
    config.module.rules = config.module.rules ?? [];
    config.module.rules.push({
      include: shadersSrc,
      resolve: { extensionAlias: { '.js': ['.ts', '.tsx', '.js'] } },
    });

    return config;
  },
};

export default nextConfig;
