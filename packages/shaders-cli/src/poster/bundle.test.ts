import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ancestorDirs, bundlePoster, resolveHarnessDir } from './bundle.js';

const FIXTURE_DIR = new URL('../test-fixtures/posters/', import.meta.url).pathname;

describe('bundlePoster', () => {
  it('produces an ESM bundle that references the resolved user module', async () => {
    const result = await bundlePoster({
      from: `${FIXTURE_DIR}trivial.tsx`,
      exportName: 'default',
      projectRoot: new URL('../../', import.meta.url).pathname, // shaders-cli's own root, has react installed
    });

    expect(result.js).toContain('hello');
    expect(result.js.length).toBeGreaterThan(1000);
  });

  it('surfaces esbuild errors as Error', async () => {
    await expect(
      bundlePoster({
        from: `${FIXTURE_DIR}__does_not_exist__.tsx`,
        exportName: 'default',
        projectRoot: new URL('../../', import.meta.url).pathname,
      }),
    ).rejects.toThrow();
  });
});

// A docs scene can draw a photo, such as FlutedGlass's demo, and the poster
// server has no route for image files. The bundle carries each imported
// image inline as a data URL instead.
describe('bundlePoster — image imports', () => {
  // Binary, as an image is: a PNG's signature. esbuild writes text-like
  // bytes percent-encoded rather than as base64.
  const imageBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]);
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'shaders-bundle-image-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it.each(['png', 'jpg', 'jpeg', 'webp'])(
    'inlines an imported .%s as a data URL',
    async (extension) => {
      await writeFile(join(dir, `photo.${extension}`), imageBytes);
      const scene = join(dir, 'scene.tsx');

      await writeFile(
        scene,
        `import photo from './photo.${extension}';\nexport default function Scene() { return <img src={photo} />; }`,
      );

      const result = await bundlePoster({
        from: scene,
        exportName: 'default',
        projectRoot: new URL('../../', import.meta.url).pathname,
      });

      expect(result.js).toContain(`data:image/`);
      expect(result.js).toContain(imageBytes.toString('base64'));
    },
  );
});

// A docs scene imports `@camp-dev/shaders` through its tsconfig's path
// mapping, so it gets the package's source. The harness has to land on that
// same copy of the engine, or its paused policy pauses a copy the scene never
// reads.
describe('bundlePoster — one engine', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'shaders-bundle-engine-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("resolves the harness's @camp-dev/shaders import the way the scene resolves it", async () => {
    await writeFile(
      join(dir, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: { baseUrl: '.', paths: { '@camp-dev/shaders': ['./engine.ts'] } },
      }),
    );
    await writeFile(
      join(dir, 'engine.ts'),
      `export function setReducedMotionPolicy(policy: string): void { void policy; }\nexport const engineName = 'mapped';`,
    );
    const scene = join(dir, 'scene.tsx');

    await writeFile(
      scene,
      `import { engineName } from '@camp-dev/shaders';\nexport default function Scene() { return <p>{engineName}</p>; }`,
    );

    const projectRoot = new URL('../../', import.meta.url).pathname;
    const result = await bundlePoster({ from: scene, exportName: 'default', projectRoot });
    const sources = bundledSources(result.js).map((source) => resolve(projectRoot, source));

    expect(sources).toContain(join(await realpath(dir), 'engine.ts'));
    expect(sources.filter((source) => source.startsWith(SHADERS_PACKAGE_DIR))).toEqual([]);
  });
});

// The workspace's @camp-dev/shaders. esbuild follows the source maps in its
// dist, so a bundled copy of the package shows up as files under src/ here.
const SHADERS_PACKAGE_DIR = new URL('../../../shaders/', import.meta.url).pathname;

// The modules in a bundle, read from the inline source map bundlePoster
// writes. Each path is relative to the project root.
function bundledSources(js: string): string[] {
  const prefix = '//# sourceMappingURL=data:application/json;base64,';
  const line = js.split('\n').find((candidate) => candidate.startsWith(prefix));

  if (line === undefined) throw new Error('bundle has no inline source map');
  const map = JSON.parse(Buffer.from(line.slice(prefix.length), 'base64').toString('utf-8')) as {
    sources: string[];
  };

  return map.sources;
}

describe('bundlePoster — error messages', () => {
  it('surfaces a TS/JSX syntax error with the user file path', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'shaders-bundle-err-'));

    await writeFile(join(dir, 'package.json'), '{}');
    const bad = join(dir, 'bad.tsx');

    await writeFile(bad, 'export default function Bad() { return <div></span> }');

    await expect(
      bundlePoster({ from: bad, exportName: 'default', projectRoot: dir }),
    ).rejects.toThrow(/bad\.tsx/);
  });
});

describe('ancestorDirs', () => {
  it('yields the start directory, then each parent up to the filesystem root', () => {
    expect([...ancestorDirs('/a/b/c')]).toEqual(['/a/b/c', '/a/b', '/a', '/']);
  });

  it('yields the root once when starting at the root', () => {
    expect([...ancestorDirs('/')]).toEqual(['/']);
  });
});

async function writeCliPackage(root: string): Promise<void> {
  await writeFile(join(root, 'package.json'), '{"name":"@camp-dev/shaders-cli"}');
}

async function writeHarness(root: string, candidate: string): Promise<void> {
  await mkdir(join(root, candidate), { recursive: true });
  await writeFile(join(root, candidate, 'index.html'), '<html></html>');
}

describe('resolveHarnessDir', () => {
  let dir: string;
  let moduleFile: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'shaders-harness-dir-'));
    await mkdir(join(dir, 'dist'));
    moduleFile = join(dir, 'dist', 'chunk-ABC123.js');
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('prefers dist/harness over src/harness', async () => {
    await writeCliPackage(dir);
    await writeHarness(dir, 'dist/harness');
    await writeHarness(dir, 'src/harness');

    expect(await resolveHarnessDir(moduleFile)).toBe(join(dir, 'dist/harness'));
  });

  it('falls back to src/harness when dist/harness has no index.html', async () => {
    await writeCliPackage(dir);
    await mkdir(join(dir, 'dist', 'harness'));
    await writeHarness(dir, 'src/harness');

    expect(await resolveHarnessDir(moduleFile)).toBe(join(dir, 'src/harness'));
  });

  it('walks past package.json files that are unreadable or name another package', async () => {
    await writeCliPackage(dir);
    await writeHarness(dir, 'src/harness');
    await mkdir(join(dir, 'nested', 'deeper'), { recursive: true });
    await writeFile(join(dir, 'nested', 'package.json'), '{"name":"some-other-package"}');
    await writeFile(join(dir, 'nested', 'deeper', 'package.json'), 'not json');

    expect(await resolveHarnessDir(join(dir, 'nested', 'deeper', 'chunk.js'))).toBe(
      join(dir, 'src/harness'),
    );
  });

  it('throws without walking further when the package has no harness', async () => {
    await writeCliPackage(dir);

    await expect(resolveHarnessDir(moduleFile)).rejects.toThrow(
      `Found @camp-dev/shaders-cli at ${dir} but neither dist/harness nor src/harness contains index.html`,
    );
  });

  it('throws naming the start file when no ancestor is the CLI package', async () => {
    await expect(resolveHarnessDir(moduleFile)).rejects.toThrow(
      `Could not locate @camp-dev/shaders-cli package root from ${moduleFile}`,
    );
  });
});
